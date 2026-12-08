const { ipcMain } = require('electron');
const crypto = require('crypto');
const { query, withTransaction, calcularPaginacion, queryPaginada } = require('../database');
const cluster = require('../lan-cluster');

function redondearMoneda(valor) {
  const num = Number(valor) || 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function normalizarPorcentaje(valor) {
  const num = Number(valor);
  if (!Number.isFinite(num) || num < 0) return 0;
  if (num > 100) return 100;
  return redondearMoneda(num);
}

function normalizarDocumentoReceptor(docTipoRaw, docNroRaw) {
  const digitos = String(docNroRaw || '').replace(/\D/g, '');
  let docTipo = Number(docTipoRaw) || 99;

  if (!digitos || digitos === '0') {
    return { docTipo: 99, docNro: '0' };
  }

  if (digitos.length === 11) {
    docTipo = docTipo === 86 ? 86 : 80;
  } else if (digitos.length === 7 || digitos.length === 8) {
    docTipo = 96;
  } else {
    throw new Error('El DNI debe tener 7 u 8 dígitos, o el CUIT/CUIL 11 dígitos.');
  }

  return { docTipo, docNro: digitos };
}

function registerVentasHandlers() {
  ipcMain.handle('ventas:listar', async (_event, filtros = {}) => {
    const params = [];
    const conditions = [];

    if (filtros.fecha_desde) {
      conditions.push('fecha >= ?');
      params.push(`${filtros.fecha_desde} 00:00:00`);
    }
    if (filtros.fecha_hasta) {
      conditions.push('fecha <= ?');
      params.push(`${filtros.fecha_hasta} 23:59:59`);
    }
    if (filtros.numero) {
      conditions.push('id = ?');
      params.push(Number(filtros.numero));
    }
    if (filtros.metodo_pago) {
      conditions.push('metodo_pago = ?');
      params.push(filtros.metodo_pago);
    }
    if (filtros.terminal_id) {
      conditions.push('terminal_id = ?');
      params.push(filtros.terminal_id);
    }

    const whereClause = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
    const orderByClause = 'ORDER BY fecha DESC, id DESC';
    const paginacion = calcularPaginacion(filtros);

    if (paginacion) {
      return await queryPaginada(
        `SELECT * FROM v_ventas${whereClause} ${orderByClause}`,
        `SELECT COUNT(*) AS total FROM v_ventas${whereClause}`,
        params,
        paginacion
      );
    }

    const [rows] = await query(`SELECT * FROM v_ventas${whereClause} ${orderByClause}`, params);
    return { items: rows, total: rows.length, pagina: 1, limite: rows.length, totalPaginas: 1 };
  });

  ipcMain.handle('ventas:obtener', async (_event, id) => {
    const [cabecera] = await query('SELECT * FROM v_ventas WHERE id = ?', [id]);
    if (cabecera.length === 0) throw new Error('Venta no encontrada.');

    const [items] = await query(
      `SELECT vd.*, p.nombre AS producto_nombre, p.codigo_barras
       FROM ventas_detalle vd
       INNER JOIN productos p ON vd.producto_id = p.id
       WHERE vd.venta_id = ?
       ORDER BY vd.id ASC`,
      [id]
    );

    return { ...cabecera[0], items };
  });

  ipcMain.handle('ventas:crear', async (_event, payload) => {
    const {
      uuid_operacion,
      cliente_id = null,
      cliente_doc_tipo = 99,
      cliente_doc_nro = '0',
      cliente_condicion_iva = null,
      metodo_pago = 'Efectivo',
      interes_pct = 0,
      descuento_pct = 0,
      items = [],
    } = payload;

    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('El carrito de venta está vacío.');
    }

    const opUuid = uuid_operacion || crypto.randomUUID();
    const terminalId = cluster.nodeIdentity.terminalName;
    const { docTipo: docTipoNum, docNro: docNroLimpio } = normalizarDocumentoReceptor(
      cliente_doc_tipo,
      cliente_doc_nro
    );

    const condIvaNum = Number(cliente_condicion_iva);
    let condicionIvaFinal =
      Number.isFinite(condIvaNum) && condIvaNum > 0
        ? condIvaNum
        : docTipoNum === 80 || docTipoNum === 86
          ? 6
          : 5;

    if (docTipoNum === 99 || docNroLimpio === '0') {
      condicionIvaFinal = 5;
    }

    const metodoPagoFinal =
      metodo_pago === 'Transferencia' ? 'Transferencia' : 'Efectivo';

    // Ordenar items por producto_id para evitar deadlocks en bloqueos FOR UPDATE concurrentes
    const sortedItems = [...items].sort((a, b) => Number(a.producto_id) - Number(b.producto_id));

    let resultado;
    try {
      resultado = await withTransaction(async (conn) => {
        // Idempotencia ante reintentos de failover
        const [existing] = await conn.query(
          'SELECT id, total, subtotal FROM ventas WHERE uuid_operacion = ? LIMIT 1',
          [opUuid]
        );
        if (existing.length > 0) {
          return {
            id: existing[0].id,
            subtotal: redondearMoneda(existing[0].subtotal),
            total: redondearMoneda(existing[0].total),
            terminalId,
            duplicadoEvitado: true,
          };
        }

        let subtotalCalculado = 0;
        const detallesValidados = [];

        for (const item of sortedItems) {
          const cantidad = Number(item.cantidad);
          if (!Number.isFinite(cantidad) || cantidad <= 0) {
            throw new Error('La cantidad debe ser mayor a 0.');
          }

          const [prodRows] = await conn.query(
            'SELECT id, nombre, costo, precio_venta, alicuota_iva, stock, deleted_at FROM productos WHERE id = ? FOR UPDATE',
            [item.producto_id]
          );

          const prod = prodRows[0];
          if (!prod || prod.deleted_at) {
            throw new Error(`El producto #${item.producto_id} no existe o fue eliminado.`);
          }

          if (Number(prod.stock) < cantidad) {
            throw new Error(
              `Stock insuficiente para "${prod.nombre}". Disponible: ${Number(prod.stock)}, solicitado: ${cantidad}.`
            );
          }

          const precioUnit = redondearMoneda(item.precio_unitario ?? prod.precio_venta);
          if (precioUnit < 0) {
            throw new Error(`Precio inválido para "${prod.nombre}".`);
          }

          const subItem = redondearMoneda(precioUnit * cantidad);
          subtotalCalculado = redondearMoneda(subtotalCalculado + subItem);

          const alicProd = Number(prod.alicuota_iva);
          const alicuotaIvaFinal = Number.isFinite(alicProd) ? alicProd : 21;

          detallesValidados.push({
            producto_id: prod.id,
            cantidad,
            costo_unitario: redondearMoneda(prod.costo),
            precio_unitario: precioUnit,
            alicuota_iva: alicuotaIvaFinal,
            subtotal: subItem,
          });
        }

        // Cálculo directo de interés y descuento sobre el SubTotal
        const intPct = normalizarPorcentaje(interes_pct);
        const descPct = normalizarPorcentaje(descuento_pct);
        const interesAmount = redondearMoneda(subtotalCalculado * (intPct / 100));
        const descuentoAmount = redondearMoneda(subtotalCalculado * (descPct / 100));
        const totalFinal = redondearMoneda(Math.max(0, subtotalCalculado + interesAmount - descuentoAmount));

        const [ventaRes] = await conn.query(
          `INSERT INTO ventas
            (uuid_operacion, terminal_id, cliente_id, cliente_doc_tipo, cliente_doc_nro, cliente_condicion_iva,
             metodo_pago, subtotal, interes_pct, descuento_pct, total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            opUuid,
            terminalId,
            cliente_id || null,
            docTipoNum,
            docNroLimpio,
            condicionIvaFinal,
            metodoPagoFinal,
            subtotalCalculado,
            intPct,
            descPct,
            totalFinal,
          ]
        );

        const ventaId = ventaRes.insertId;

        for (const det of detallesValidados) {
          await conn.query(
            `INSERT INTO ventas_detalle
              (venta_id, producto_id, cantidad, costo_unitario, precio_unitario, alicuota_iva, subtotal)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              ventaId,
              det.producto_id,
              det.cantidad,
              det.costo_unitario,
              det.precio_unitario,
              det.alicuota_iva,
              det.subtotal,
            ]
          );

          await conn.query('UPDATE productos SET stock = stock - ? WHERE id = ?', [
            det.cantidad,
            det.producto_id,
          ]);
        }

        return {
          id: ventaId,
          subtotal: subtotalCalculado,
          total: totalFinal,
          terminalId,
        };
      });
    } catch (err) {
      if (err?.code === 'ER_DUP_ENTRY') {
        const [existing] = await query(
          'SELECT id, total, subtotal, terminal_id FROM ventas WHERE uuid_operacion = ? LIMIT 1',
          [opUuid]
        );
        if (existing.length > 0) {
          return {
            id: existing[0].id,
            subtotal: redondearMoneda(existing[0].subtotal),
            total: redondearMoneda(existing[0].total),
            terminalId: existing[0].terminal_id,
            duplicadoEvitado: true,
          };
        }
      }
      throw err;
    }

    cluster.notifyDataMutated('ventas');
    cluster.notifyDataMutated('productos');
    return resultado;
  });

  ipcMain.handle('ventas:comprobante', async (_event, id) => {
    const [cabecera] = await query('SELECT * FROM v_ventas WHERE id = ?', [id]);
    if (cabecera.length === 0) throw new Error('Venta no encontrada.');

    const venta = cabecera[0];
    const [items] = await query(
      `SELECT vd.*, p.nombre AS producto_nombre, p.codigo_barras
       FROM ventas_detalle vd
       INNER JOIN productos p ON vd.producto_id = p.id
       WHERE vd.venta_id = ?
       ORDER BY vd.id ASC`,
      [id]
    );

    const [cfgRows] = await query(
      "SELECT clave, valor FROM configuracion WHERE clave IN ('nombre_negocio', 'negocio_cuit', 'arca_condicion_iva')"
    );
    const cfgMap = Object.fromEntries(cfgRows.map((r) => [r.clave, r.valor]));
    const nombreNegocio = cfgMap.nombre_negocio || 'El Mercadito';
    const negocioCuit = String(cfgMap.negocio_cuit || '').replace(/\D/g, '');
    const negocioCondicionIva =
      cfgMap.arca_condicion_iva === 'responsable_inscripto'
        ? 'IVA Responsable Inscripto'
        : 'Responsable Monotributo';

    const subtotal = redondearMoneda(venta.subtotal ?? venta.total);
    const interesPct = normalizarPorcentaje(venta.interes_pct);
    const descuentoPct = normalizarPorcentaje(venta.descuento_pct);
    const interesAmount = redondearMoneda(subtotal * (interesPct / 100));
    const descuentoAmount = redondearMoneda(subtotal * (descuentoPct / 100));
    const totalConInteres = redondearMoneda(subtotal + interesAmount);
    const totalFinal = redondearMoneda(venta.total);

    const fechaObj = new Date(venta.fecha);
    const fechaStr = fechaObj.toLocaleString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const facturaArca = venta.cae
      ? {
        cae: venta.cae,
        cae_vto: venta.cae_vto,
        pto_vta: venta.pto_vta,
        cbte_tipo: venta.cbte_tipo,
        cbte_nro: venta.cbte_nro,
        qr_url: venta.qr_url,
      }
      : null;

    return {
      venta,
      items,
      nombreNegocio,
      negocioCuit,
      negocioCondicionIva,
      fechaStr,
      facturaArca,
      totales: {
        subtotal,
        interesPct,
        interesAmount,
        totalConInteres,
        descuentoPct,
        descuentoAmount,
        totalFinal,
      },
    };
  });
}

module.exports = { registerVentasHandlers };