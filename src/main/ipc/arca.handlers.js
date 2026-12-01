const { ipcMain } = require('electron');
const Afip = require('@afipsdk/afip.js');
const QRCode = require('qrcode');
const { query } = require('../database');
const cluster = require('../lan-cluster');

const IVA_ALICUOTA_ID_MAP = {
  0: 3,
  10.5: 4,
  21: 5,
  27: 6,
  5: 8,
  2.5: 9,
};

const arcaLocks = new Map();

function withArcaLock(key, task) {
  const previous = arcaLocks.get(key) || Promise.resolve();
  const next = previous.then(task, task);
  const cleanup = next.finally(() => {
    if (arcaLocks.get(key) === cleanup) {
      arcaLocks.delete(key);
    }
  });
  arcaLocks.set(key, cleanup);
  return next;
}

function round2(n) {
  return Number((Number(n) || 0).toFixed(2));
}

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
        "SELECT clave, valor FROM configuracion WHERE clave IN ('negocio_cuit','arca_entorno','arca_condicion_iva','arca_cert_pem','arca_key_pem','arca_access_token')"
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
      const docTipo = Number(venta.cliente_doc_tipo) || 99;
      const docNro = Number(String(venta.cliente_doc_nro || '0').replace(/\D/g, '')) || 0;

      // 11 = Factura C | 1 = Factura A | 6 = Factura B
      const cbteTipo =
        Number(cbteTipoForzado) || (esMonotributo ? 11 : docTipo === 80 ? 1 : 6);

      const lockKey = `${ptoVta}:${cbteTipo}`;

      return await withArcaLock(lockKey, async () => {
        // Re-verificar dentro del lock por si otro llamado simultáneo ya facturó esta venta
        const [recheck] = await query(
          'SELECT * FROM facturas_arca WHERE venta_id = ? LIMIT 1',
          [ventaId]
        );
        if (recheck.length > 0) {
          return { ok: true, factura: recheck[0], yaExistia: true };
        }

        const afip = new Afip({
          CUIT: cuit,
          cert: cfg.arca_cert_pem,
          key: cfg.arca_key_pem,
          production: esProd,
          ...(cfg.arca_access_token ? { access_token: cfg.arca_access_token.trim() } : {}),
        });

        const lastVoucher = await afip.ElectronicBilling.getLastVoucher(ptoVta, cbteTipo);
        const cbteNro = Number(lastVoucher) + 1;

        const hoy = new Date();
        const fechaAfip = Number(
          `${hoy.getFullYear()}${String(hoy.getMonth() + 1).padStart(2, '0')}${String(hoy.getDate()).padStart(2, '0')}`
        );

        const impTotal = round2(venta.total);
        let impNeto = impTotal;
        let impIVA = 0;
        const ivaArray = [];

        if (!esMonotributo && cbteTipo !== 11) {
          const brutoPorAlicuota = new Map();
          const factorAjuste = Number(venta.subtotal) > 0 ? impTotal / Number(venta.subtotal) : 1;

          for (const item of detalles) {
            const brutoAjustado = Number(item.subtotal) * factorAjuste;
            const alic = Number(item.alicuota_iva ?? 21);
            brutoPorAlicuota.set(alic, (brutoPorAlicuota.get(alic) || 0) + brutoAjustado);
          }

          impNeto = 0;
          impIVA = 0;
          let maxGrupo = null;

          for (const [alic, brutoTotal] of brutoPorAlicuota.entries()) {
            const idAfip = IVA_ALICUOTA_ID_MAP[alic] ?? 5;
            const neto = round2(brutoTotal / (1 + alic / 100));
            const iva = round2(brutoTotal - neto);
            const grupo = { Id: idAfip, BaseImp: neto, Importe: iva };
            ivaArray.push(grupo);
            impNeto = round2(impNeto + neto);
            impIVA = round2(impIVA + iva);
            if (!maxGrupo || grupo.BaseImp > maxGrupo.BaseImp) {
              maxGrupo = grupo;
            }
          }

          // Reconciliar diferencia de centavos por redondeo para cumplir ImpTotal === ImpNeto + ImpIVA (Error AFIP 10048)
          const diff = round2(impTotal - (impNeto + impIVA));
          if (diff !== 0 && maxGrupo) {
            maxGrupo.BaseImp = round2(maxGrupo.BaseImp + diff);
            impNeto = round2(impNeto + diff);
          }
        }

        const condicionIvaReceptorId =
          cbteTipo === 1 ? 1 : (docTipo === 99 || docTipo === 96 ? 5 : undefined);

        const voucherData = {
          CantReg: 1,
          PtoVta: ptoVta,
          CbteTipo: cbteTipo,
          Concepto: 1,
          DocTipo: docTipo,
          DocNro: docNro,
          ...(condicionIvaReceptorId ? { CondicionIVAReceptorId: condicionIvaReceptorId } : {}),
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
      });
    } catch (err) {
      const detalle = err?.data?.message || err?.data?.error || err.message;
      return { ok: false, error: `Error ARCA: ${detalle}` };
    }
  });
}

module.exports = { registerArcaHandlers };