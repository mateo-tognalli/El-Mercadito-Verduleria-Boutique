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
        "SELECT clave, valor FROM configuracion WHERE clave IN ('negocio_cuit','arca_entorno','arca_condicion_iva','arca_cert_pem','arca_key_pem')"
      );
      const cfg = Object.fromEntries(cfgRows.map((r) => [r.clave, r.valor]));

      const cuit = Number(String(cfg.negocio_cuit || '').replace(/\D/g, ''));
      if (!cuit || !cfg.arca_cert_pem || !cfg.arca_key_pem) {
        return {
          ok: false,
          error: 'Falta configurar CUIT, Certificado (.crt) o Clave Privada (.key) en Configuración -> ARCA.',
        };
      }

      const ptoVta = cluster.nodeIdentity.ptoVtaArca || 1;
      const esProd = cfg.arca_entorno === 'produccion';
      const esMonotributo = cfg.arca_condicion_iva !== 'responsable_inscripto';

      // 11 = Factura C | 1 = Factura A | 6 = Factura B
      const cbteTipo =
        Number(cbteTipoForzado) || (esMonotributo ? 11 : Number(venta.cliente_doc_tipo) === 80 ? 1 : 6);

      const afip = new Afip({
        CUIT: cuit,
        cert: cfg.arca_cert_pem,
        key: cfg.arca_key_pem,
        production: esProd,
      });

      const lastVoucher = await afip.ElectronicBilling.getLastVoucher(ptoVta, cbteTipo);
      const cbteNro = Number(lastVoucher) + 1;

      const hoy = new Date();
      const fechaAfip = Number(
        `${hoy.getFullYear()}${String(hoy.getMonth() + 1).padStart(2, '0')}${String(hoy.getDate()).padStart(2, '0')}`
      );

      const impTotal = Number(venta.total);
      let impNeto = impTotal;
      let impIVA = 0;
      const ivaArray = [];

      if (!esMonotributo && cbteTipo !== 11) {
        const gruposIva = new Map();
        const factorAjuste = Number(venta.subtotal) > 0 ? impTotal / Number(venta.subtotal) : 1;

        for (const item of detalles) {
          const brutoAjustado = Number(item.subtotal) * factorAjuste;
          const alic = Number(item.alicuota_iva || 21);
          const idAfip = alic === 10.5 ? 4 : 5;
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
      }

      const voucherData = {
        CantReg: 1,
        PtoVta: ptoVta,
        CbteTipo: cbteTipo,
        Concepto: 1,
        DocTipo: Number(venta.cliente_doc_tipo) || 99,
        DocNro: Number(String(venta.cliente_doc_nro || '0').replace(/\D/g, '')) || 0,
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
        tipoDocRec: Number(venta.cliente_doc_tipo) || 99,
        nroDocRec: Number(String(venta.cliente_doc_nro || '0').replace(/\D/g, '')) || 0,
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
      return { ok: false, error: `Error ARCA: ${err.message}` };
    }
  });
}

module.exports = { registerArcaHandlers };