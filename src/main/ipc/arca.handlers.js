const { ipcMain } = require('electron');
const Afip = require('@afipsdk/afip.js');
const QRCode = require('qrcode');
const { query } = require('../database');
const cluster = require('../lan-cluster');

function registerArcaHandlers() {
  ipcMain.handle('arca:emitir-factura', async (_event, { ventaId, cbteTipoForzado }) => {
    try {
      const [yaFacturada] = await query(
        'SELECT * FROM facturas_arca WHERE venta_id = ? LIMIT 1',
        [ventaId]
      );
      if (yaFacturada.length > 0) {
        return { ok: true, factura: yaFacturada[0], yaExistia: true };
      }

      const [[venta]] = await query('SELECT * FROM ventas WHERE id = ? LIMIT 1', [ventaId]);
      if (!venta) return { ok: false, error: 'Venta inexistente.' };

      const [detalles] = await query('SELECT * FROM ventas_detalle WHERE venta_id = ?', [ventaId]);

      const [cfgRows] = await query(
        "SELECT clave, valor FROM configuracion WHERE clave IN ('negocio_cuit','arca_entorno','arca_condicion_iva','arca_access_token','arca_cert_pem','arca_key_pem')"
      );
      const cfg = Object.fromEntries(cfgRows.map((r) => [r.clave, r.valor]));

      const cuit = Number(String(cfg.negocio_cuit || '').replace(/\D/g, ''));
      const esProd = cfg.arca_entorno === 'produccion';
      const accessToken = String(cfg.arca_access_token || '').trim();
      const certPem = String(cfg.arca_cert_pem || '').trim();
      const keyPem = String(cfg.arca_key_pem || '').trim();

      if (!cuit) {
        return {
          ok: false,
          error: 'Falta configurar el CUIT del emisor en Configuración -> ARCA.',
        };
      }

      const esCuitPruebaAfipSdk = !esProd && cuit === 20409378472;

      if (esCuitPruebaAfipSdk && !accessToken && (!certPem || !keyPem)) {
        return {
          ok: false,
          error: 'Para usar el CUIT de prueba 20409378472 pegá tu Access Token de AfipSDK en Configuración -> ARCA.',
        };
      }

      if (!esCuitPruebaAfipSdk && (!certPem || !keyPem)) {
        return {
          ok: false,
          error: 'Falta cargar el Certificado (.crt) o la Clave Privada (.key) en Configuración -> ARCA.',
        };
      }

      const ptoVta = cluster.nodeIdentity.ptoVtaArca || 1;
      const esMonotributo = cfg.arca_condicion_iva !== 'responsable_inscripto';

      const docTipo = Number(venta.cliente_doc_tipo) || 99;
      const docNro = Number(String(venta.cliente_doc_nro || '0').replace(/\D/g, '')) || 0;

      // 11 = Factura C | 1 = Factura A | 6 = Factura B
      const cbteTipo =
        Number(cbteTipoForzado) || (esMonotributo ? 11 : docTipo === 80 ? 1 : 6);

      // Condición frente al IVA del receptor (RG 5616 WSFEv1):
      // 1 = Responsable Inscripto | 4 = Sujeto Exento | 5 = Consumidor Final | 6 = Monotributo | 13 = Monotributista Social
      const condGuardada = Number(venta.cliente_condicion_iva);
      const condicionIvaReceptor =
        Number.isFinite(condGuardada) && condGuardada > 0
          ? condGuardada
          : cbteTipo === 1
            ? 1
            : docTipo === 80
              ? 6
              : 5;

      const afipOptions = {
        CUIT: cuit,
        production: esProd,
      };
      if (certPem) afipOptions.cert = certPem;
      if (keyPem) afipOptions.key = keyPem;
      if (accessToken) afipOptions.access_token = accessToken;

      const afip = new Afip(afipOptions);

      const lastVoucher = await afip.ElectronicBilling.getLastVoucher(ptoVta, cbteTipo);
      const cbteNro = Number(lastVoucher) + 1;

      const hoy = new Date();
      const fechaAfip = Number(
        `${hoy.getFullYear()}${String(hoy.getMonth() + 1).padStart(2, '0')}${String(hoy.getDate()).padStart(2, '0')}`
      );

      const impTotal = Number(Number(venta.total).toFixed(2));
      let impNeto = impTotal;
      let impIVA = 0;
      const ivaArray = [];

      if (!esMonotributo && cbteTipo !== 11) {
        const gruposIva = new Map();
        const factorAjuste = Number(venta.subtotal) > 0 ? impTotal / Number(venta.subtotal) : 1;

        for (const item of detalles) {
          const brutoAjustado = Number(item.subtotal) * factorAjuste;
          const alicRaw = Number(item.alicuota_iva);
          const alic = Number.isFinite(alicRaw) ? alicRaw : 21;
          const idAfip = alic === 10.5 ? 4 : alic === 27 ? 6 : alic === 0 ? 3 : 5;
          const neto = Number((brutoAjustado / (1 + alic / 100)).toFixed(2));
          const iva = Number((brutoAjustado - neto).toFixed(2));

          const prev = gruposIva.get(idAfip) || { Id: idAfip, BaseImp: 0, Importe: 0 };
          prev.BaseImp = Number((prev.BaseImp + neto).toFixed(2));
          prev.Importe = Number((prev.Importe + iva).toFixed(2));
          gruposIva.set(idAfip, prev);
        }

        impNeto = 0;
        impIVA = 0;
        for (const g of gruposIva.values()) {
          impNeto = Number((impNeto + g.BaseImp).toFixed(2));
          impIVA = Number((impIVA + g.Importe).toFixed(2));
          ivaArray.push(g);
        }

        // Garantizar cuadre exacto al centavo para evitar rechazo 10048 de ARCA
        const diff = Number((impTotal - (impNeto + impIVA)).toFixed(2));
        if (diff !== 0 && ivaArray.length > 0) {
          impNeto = Number((impNeto + diff).toFixed(2));
          ivaArray[0].BaseImp = Number((ivaArray[0].BaseImp + diff).toFixed(2));
        }
      }

      const voucherData = {
        CantReg: 1,
        PtoVta: ptoVta,
        CbteTipo: cbteTipo,
        Concepto: 1,
        DocTipo: docTipo,
        DocNro: docNro,
        CondicionIVAReceptorId: condicionIvaReceptor,
        CbteDesde: cbteNro,
        CbteHasta: cbteNro,
        CbteFch: fechaAfip,
        ImpTotal: impTotal,
        ImpTotConc: 0,
        ImpNeto: impNeto,
        ImpOpEx: 0,
        ImpIVA: impIVA,
        ImpTrib: 0,
        MonId: 'PES',
        MonCotiz: 1,
        ...(ivaArray.length > 0 ? { Iva: ivaArray } : {}),
      };

      const resAfip = await afip.ElectronicBilling.createVoucher(voucherData);

      const qrPayload = {
        ver: 1,
        fecha: `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`,
        cuit,
        ptoVta,
        tipoCmp: cbteTipo,
        nroCmp: cbteNro,
        importe: impTotal,
        moneda: 'PES',
        ctz: 1,
        tipoDocRec: docTipo,
        nroDocRec: docNro,
        tipoCodAut: 'E',
        codAut: Number(resAfip.CAE),
      };

      const base64Qr = Buffer.from(JSON.stringify(qrPayload)).toString('base64');
      const qrAfipUrl = `https://www.arca.gob.ar/fe/qr/?p=${base64Qr}`;
      const qrDataUrl = await QRCode.toDataURL(qrAfipUrl, { width: 180, margin: 1 });

      await query(
        `INSERT INTO facturas_arca
          (venta_id, terminal_id, pto_vta, cbte_tipo, cbte_nro, cae, cae_vto, qr_url, resultado)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'A')`,
        [
          ventaId,
          cluster.nodeIdentity.terminalName,
          ptoVta,
          cbteTipo,
          cbteNro,
          resAfip.CAE,
          resAfip.CAEFchVto,
          qrDataUrl,
        ]
      );

      cluster.notifyDataMutated('facturas_arca');

      return {
        ok: true,
        factura: {
          venta_id: ventaId,
          pto_vta: ptoVta,
          cbte_tipo: cbteTipo,
          cbte_nro: cbteNro,
          cae: resAfip.CAE,
          cae_vto: resAfip.CAEFchVto,
          qr_url: qrDataUrl,
        },
      };
    } catch (err) {
      const detalle = err?.data ? ` (${JSON.stringify(err.data)})` : '';
      return { ok: false, error: `Error ARCA: ${err.message}${detalle}` };
    }
  });
}

module.exports = { registerArcaHandlers };