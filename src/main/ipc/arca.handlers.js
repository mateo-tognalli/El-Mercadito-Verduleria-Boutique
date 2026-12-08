const { app, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const Afip = require('@afipsdk/afip.js');
const QRCode = require('qrcode');
const { query } = require('../database');
const cluster = require('../lan-cluster');
const { decryptSecret } = require('../utils/secrets');

const ventasEnProcesoArca = new Set();
const colasPorPuntoVenta = new Map();

const CONDICIONES_IVA_VALIDAS = new Set([1, 4, 5, 6, 7, 8, 9, 10, 13, 15, 16]);
const CONDICIONES_FACTURA_A = new Set([1, 6, 13, 16]);

function redondearMoneda(valor) {
  const num = Number(valor) || 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function obtenerFechaArgentina() {
  const ahora = new Date();
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(ahora);

  const year = partes.find((p) => p.type === 'year')?.value || String(ahora.getFullYear());
  const month = partes.find((p) => p.type === 'month')?.value || String(ahora.getMonth() + 1).padStart(2, '0');
  const day = partes.find((p) => p.type === 'day')?.value || String(ahora.getDate()).padStart(2, '0');

  return {
    fechaAfip: Number(`${year}${month}${day}`),
    fechaIso: `${year}-${month}-${day}`,
  };
}

function formatearVtoCae(vtoRaw) {
  const limpio = String(vtoRaw || '').replace(/\D/g, '');
  if (limpio.length === 8) {
    return `${limpio.slice(0, 4)}-${limpio.slice(4, 6)}-${limpio.slice(6, 8)}`;
  }
  return String(vtoRaw || '');
}

function mapearIdAlicuotaAfip(alicuota) {
  if (alicuota === 0) return { id: 3, tasa: 0 };
  if (alicuota === 10.5) return { id: 4, tasa: 10.5 };
  if (alicuota === 27) return { id: 6, tasa: 27 };
  if (alicuota === 5) return { id: 8, tasa: 5 };
  if (alicuota === 2.5) return { id: 9, tasa: 2.5 };
  return { id: 5, tasa: 21 };
}

function ejecutarEnColaPtoVta(claveCola, tareaFn) {
  const previa = colasPorPuntoVenta.get(claveCola) || Promise.resolve();
  const actual = previa
    .catch(() => { })
    .then(() => tareaFn());

  colasPorPuntoVenta.set(claveCola, actual);
  actual.finally(() => {
    if (colasPorPuntoVenta.get(claveCola) === actual) {
      colasPorPuntoVenta.delete(claveCola);
    }
  });

  return actual;
}

function formatearErrorArca(err) {
  const msg = String(err?.message || 'Error desconocido en ARCA');
  const dataStr = err?.data ? JSON.stringify(err.data) : '';
  const combinado = `${msg} ${dataStr}`;

  if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|ECONNREFUSED|socket hang up/i.test(combinado)) {
    return 'No se pudo conectar con los servidores de ARCA/AfipSDK. Verificá la conexión a internet e intentá nuevamente desde el comprobante.';
  }
  if (/401|Unauthorized|access_token/i.test(combinado)) {
    return 'ARCA/AfipSDK rechazó la autenticación (Access Token inválido o faltante en Configuración -> ARCA).';
  }
  if (/10016|CbteFch/i.test(combinado)) {
    return `Fecha de comprobante rechazada por ARCA (verificá que la hora y fecha de Windows estén sincronizadas). Detalle: ${msg}`;
  }
  if (/10048/i.test(combinado)) {
    return `ARCA informó diferencia de redondeo en importes gravados/IVA. Detalle: ${msg}`;
  }
  if (/10242|10243|CondicionIVAReceptor/i.test(combinado)) {
    return `La condición frente al IVA del receptor no coincide con el tipo de comprobante o documento ingresado. Detalle: ${msg}`;
  }

  return dataStr ? `Error ARCA: ${msg} (${dataStr})` : `Error ARCA: ${msg}`;
}

function obtenerCarpetaTrabajoArca() {
  const dir = path.join(app.getPath('userData'), 'arca-cache');
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch { }
  return dir;
}

function resolverDatosFiscalesReceptor({ venta, esMonotributo, cbteTipoForzado }) {
  const docNroStr = String(venta.cliente_doc_nro || '0').replace(/\D/g, '');
  const docTipoGuardado = Number(venta.cliente_doc_tipo) || 99;
  const docNro = Number(docNroStr) || 0;

  let docTipo = 99;
  if (docNro === 0) {
    docTipo = 99;
  } else if (docNroStr.length === 11) {
    docTipo = docTipoGuardado === 86 ? 86 : 80;
  } else if (docNroStr.length === 7 || docNroStr.length === 8) {
    docTipo = 96;
  } else {
    return {
      error: 'El documento del receptor es inválido: debe ser DNI (7 u 8 dígitos) o CUIT/CUIL (11 dígitos).',
    };
  }

  const condGuardada = Number(venta.cliente_condicion_iva);
  let condicionIvaReceptor;

  if (docTipo === 99 || docNro === 0) {
    if (CONDICIONES_FACTURA_A.has(condGuardada)) {
      return {
        error: 'Para facturar a Responsable Inscripto o Monotributo debés ingresar el CUIT (11 dígitos) del cliente.',
      };
    }
    condicionIvaReceptor = 5;
  } else if (docTipo === 96) {
    if (CONDICIONES_FACTURA_A.has(condGuardada)) {
      return {
        error: 'Los clientes Responsables Inscriptos o Monotributistas deben identificarse con CUIT (11 dígitos), no con DNI.',
      };
    }
    condicionIvaReceptor = CONDICIONES_IVA_VALIDAS.has(condGuardada) ? condGuardada : 5;
  } else {
    condicionIvaReceptor = CONDICIONES_IVA_VALIDAS.has(condGuardada) ? condGuardada : 6;
  }

  const forzado = Number(cbteTipoForzado) || 0;
  let cbteTipo;

  if (esMonotributo) {
    if (forzado && forzado !== 11) {
      return { error: 'Un emisor Monotributista solo puede emitir Factura C (Código 11).' };
    }
    cbteTipo = 11;
  } else {
    if (forzado) {
      if (forzado !== 1 && forzado !== 6) {
        return { error: 'Tipo de comprobante no soportado para Responsable Inscripto (solo Factura A o B).' };
      }
      cbteTipo = forzado;
    } else {
      cbteTipo = CONDICIONES_FACTURA_A.has(condicionIvaReceptor) ? 1 : 6;
    }

    if (cbteTipo === 1) {
      if (docTipo !== 80 || docNroStr.length !== 11) {
        return { error: 'Para emitir Factura A el receptor debe tener un CUIT válido de 11 dígitos.' };
      }
      if (!CONDICIONES_FACTURA_A.has(condicionIvaReceptor)) {
        return { error: 'La Factura A solo aplica a receptores Responsables Inscriptos o Monotributistas.' };
      }
    }

    if (cbteTipo === 6 && CONDICIONES_FACTURA_A.has(condicionIvaReceptor)) {
      return { error: 'Para un receptor Responsable Inscripto o Monotributista corresponde emitir Factura A, no Factura B.' };
    }
  }

  return {
    docTipo,
    docNro,
    condicionIvaReceptor,
    cbteTipo,
  };
}

function registerArcaHandlers() {
  ipcMain.handle('arca:emitir-factura', async (_event, { ventaId, cbteTipoForzado } = {}) => {
    const idVentaNum = Number(ventaId);
    if (!idVentaNum) {
      return { ok: false, error: 'ID de venta inválido.' };
    }

    if (ventasEnProcesoArca.has(idVentaNum)) {
      return { ok: false, error: 'Ya se está emitiendo la factura ARCA para esta venta. Aguardá un instante.' };
    }

    ventasEnProcesoArca.add(idVentaNum);

    try {
      const [yaFacturada] = await query(
        'SELECT * FROM facturas_arca WHERE venta_id = ? LIMIT 1',
        [idVentaNum]
      );
      if (yaFacturada.length > 0) {
        return { ok: true, factura: yaFacturada[0], yaExistia: true };
      }

      const [[venta]] = await query('SELECT * FROM ventas WHERE id = ? LIMIT 1', [idVentaNum]);
      if (!venta) return { ok: false, error: 'Venta inexistente.' };

      const [detalles] = await query('SELECT * FROM ventas_detalle WHERE venta_id = ?', [idVentaNum]);
      if (!detalles || detalles.length === 0) {
        return { ok: false, error: 'La venta no tiene ítems registrados para facturar.' };
      }

      const [cfgRows] = await query(
        "SELECT clave, valor FROM configuracion WHERE clave IN ('negocio_cuit','arca_entorno','arca_condicion_iva','arca_access_token','arca_cert_pem','arca_key_pem')"
      );
      const cfg = Object.fromEntries(cfgRows.map((r) => [r.clave, r.valor]));

      const cuit = Number(String(cfg.negocio_cuit || '').replace(/\D/g, ''));
      const esProd = cfg.arca_entorno === 'produccion';
      const accessToken = decryptSecret(cfg.arca_access_token || '').trim();
      const certPem = String(cfg.arca_cert_pem || '').replace(/\r\n/g, '\n').trim();
      const keyPem = decryptSecret(cfg.arca_key_pem || '').replace(/\r\n/g, '\n').trim();

      if (!cuit || String(cuit).length !== 11) {
        return {
          ok: false,
          error: 'Falta configurar un CUIT válido (11 dígitos) del emisor en Configuración -> ARCA.',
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

      const ptoVta = Number(cluster.nodeIdentity.ptoVtaArca) || 1;
      if (!Number.isInteger(ptoVta) || ptoVta < 1 || ptoVta > 99999) {
        return {
          ok: false,
          error: 'El Punto de Venta ARCA de esta terminal es inválido. Revisalo en Configuración.',
        };
      }

      const esMonotributo = cfg.arca_condicion_iva !== 'responsable_inscripto';
      const fiscal = resolverDatosFiscalesReceptor({
        venta,
        esMonotributo,
        cbteTipoForzado,
      });

      if (fiscal.error) {
        return { ok: false, error: fiscal.error };
      }

      const { docTipo, docNro, condicionIvaReceptor, cbteTipo } = fiscal;

      const impTotal = redondearMoneda(venta.total);
      if (impTotal <= 0) {
        return {
          ok: false,
          error: 'El importe total de la venta debe ser mayor a $ 0,00 para facturar en ARCA.',
        };
      }

      let impNeto = impTotal;
      let impIVA = 0;
      const ivaArray = [];

      if (!esMonotributo && cbteTipo !== 11) {
        // 1) Agrupar importes brutos ajustados por alícuota para evitar deriva de redondeo por ítem
        const subtotalVenta = redondearMoneda(venta.subtotal);
        const factorAjuste = subtotalVenta > 0 ? impTotal / subtotalVenta : 1;
        const brutosPorAlicuota = new Map();

        for (const item of detalles) {
          const alicRaw = Number(item.alicuota_iva);
          const alic = Number.isFinite(alicRaw) ? alicRaw : 21;
          const { id: idAfip, tasa } = mapearIdAlicuotaAfip(alic);
          const brutoItem = redondearMoneda(Number(item.subtotal) * factorAjuste);

          const prev = brutosPorAlicuota.get(idAfip) || { id: idAfip, tasa, bruto: 0 };
          prev.bruto = redondearMoneda(prev.bruto + brutoItem);
          brutosPorAlicuota.set(idAfip, prev);
        }

        // Reconciliar diferencia de centavos entre suma de grupos brutos e impTotal
        const gruposLista = Array.from(brutosPorAlicuota.values());
        const sumaBrutos = redondearMoneda(gruposLista.reduce((acc, g) => acc + g.bruto, 0));
        const diffBruto = redondearMoneda(impTotal - sumaBrutos);
        if (diffBruto !== 0 && gruposLista.length > 0) {
          gruposLista[0].bruto = redondearMoneda(gruposLista[0].bruto + diffBruto);
        }

        // 2) Calcular Neto e IVA una sola vez por cada alícuota
        impNeto = 0;
        impIVA = 0;
        for (const g of gruposLista) {
          if (g.bruto <= 0) continue;
          const netoGrupo = g.tasa === 0
            ? g.bruto
            : redondearMoneda(g.bruto / (1 + g.tasa / 100));
          const ivaGrupo = g.tasa === 0
            ? 0
            : redondearMoneda(g.bruto - netoGrupo);

          impNeto = redondearMoneda(impNeto + netoGrupo);
          impIVA = redondearMoneda(impIVA + ivaGrupo);

          ivaArray.push({
            Id: g.id,
            BaseImp: netoGrupo,
            Importe: ivaGrupo,
          });
        }

        // Garantía final de cuadre exacto ImpTotal = ImpNeto + ImpIVA (evita Error 10048)
        const diffFinal = redondearMoneda(impTotal - redondearMoneda(impNeto + impIVA));
        if (diffFinal !== 0 && ivaArray.length > 0) {
          impNeto = redondearMoneda(impNeto + diffFinal);
          ivaArray[0].BaseImp = redondearMoneda(ivaArray[0].BaseImp + diffFinal);
        }
      }

      const arcaWorkDir = obtenerCarpetaTrabajoArca();
      const afipOptions = {
        CUIT: cuit,
        production: esProd,
        res_folder: arcaWorkDir,
        ta_folder: arcaWorkDir,
      };
      if (certPem) afipOptions.cert = certPem;
      if (keyPem) afipOptions.key = keyPem;
      if (accessToken) afipOptions.access_token = accessToken;

      const afip = new Afip(afipOptions);
      const claveCola = `${cuit}:${ptoVta}:${cbteTipo}`;

      const facturaEmitida = await ejecutarEnColaPtoVta(claveCola, async () => {
        const [recheck] = await query(
          'SELECT * FROM facturas_arca WHERE venta_id = ? LIMIT 1',
          [idVentaNum]
        );
        if (recheck.length > 0) {
          return { factura: recheck[0], yaExistia: true };
        }

        const lastVoucher = await afip.ElectronicBilling.getLastVoucher(ptoVta, cbteTipo);
        const cbteNro = Number(lastVoucher) + 1;
        const { fechaAfip, fechaIso } = obtenerFechaArgentina();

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
        const caeVtoFormateado = formatearVtoCae(resAfip.CAEFchVto);

        const qrPayload = {
          ver: 1,
          fecha: fechaIso,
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

        try {
          await query(
            `INSERT INTO facturas_arca
              (venta_id, terminal_id, pto_vta, cbte_tipo, cbte_nro, cae, cae_vto, qr_url, resultado)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'A')`,
            [
              idVentaNum,
              cluster.nodeIdentity.terminalName,
              ptoVta,
              cbteTipo,
              cbteNro,
              resAfip.CAE,
              caeVtoFormateado,
              qrDataUrl,
            ]
          );
        } catch (dbErr) {
          if (dbErr?.code === 'ER_DUP_ENTRY') {
            const [dup] = await query('SELECT * FROM facturas_arca WHERE venta_id = ? LIMIT 1', [idVentaNum]);
            if (dup.length > 0) return { factura: dup[0], yaExistia: true };
          }
          throw dbErr;
        }

        cluster.notifyDataMutated('facturas_arca');

        return {
          factura: {
            venta_id: idVentaNum,
            pto_vta: ptoVta,
            cbte_tipo: cbteTipo,
            cbte_nro: cbteNro,
            cae: resAfip.CAE,
            cae_vto: caeVtoFormateado,
            qr_url: qrDataUrl,
          },
          yaExistia: false,
        };
      });

      return {
        ok: true,
        factura: facturaEmitida.factura,
        ...(facturaEmitida.yaExistia ? { yaExistia: true } : {}),
      };
    } catch (err) {
      return { ok: false, error: formatearErrorArca(err) };
    } finally {
      ventasEnProcesoArca.delete(idVentaNum);
    }
  });
}

module.exports = { registerArcaHandlers };