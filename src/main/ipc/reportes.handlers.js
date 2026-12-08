const { ipcMain, dialog, BrowserWindow } = require('electron');
const ExcelJS = require('exceljs');
const { query } = require('../database');
const { requireAdmin } = require('./auth.handlers');

function buildVentasWhere({ fechaDesde, fechaHasta, terminalId, metodoPago }) {
  const conditions = ['1 = 1'];
  const params = [];

  if (fechaDesde) {
    conditions.push('v.fecha >= ?');
    params.push(`${fechaDesde} 00:00:00`);
  }
  if (fechaHasta) {
    conditions.push('v.fecha < DATE_ADD(?, INTERVAL 1 DAY)');
    params.push(fechaHasta);
  }
  if (terminalId && terminalId !== 'TODAS') {
    if (terminalId === 'SIN ASIGNAR') {
      conditions.push("(v.terminal_id IS NULL OR v.terminal_id = '')");
    } else {
      conditions.push('v.terminal_id = ?');
      params.push(terminalId);
    }
  }
  if (metodoPago && metodoPago !== 'TODOS') {
    conditions.push('LOWER(v.metodo_pago) = LOWER(?)');
    params.push(metodoPago);
  }

  return { whereSql: conditions.join(' AND '), params };
}

function isRangoAnual(fechaDesde, fechaHasta) {
  if (!fechaDesde || !fechaHasta) return false;
  const d1 = new Date(`${fechaDesde}T00:00:00`);
  const d2 = new Date(`${fechaHasta}T00:00:00`);
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return false;
  const diffDias = Math.abs(d2 - d1) / (1000 * 60 * 60 * 24);
  return diffDias > 62;
}

function registerReportesHandlers() {
  // ── Handlers usados por el Dashboard ──────────────────────────
  ipcMain.handle('reportes:ingresos-dia', async () => {
    const [rows] = await query(`
      SELECT
        CASE WHEN LOWER(metodo_pago) = 'efectivo' THEN 'Efectivo' ELSE 'Transferencia' END AS grupo,
        COUNT(*) AS cantidad_ventas,
        COALESCE(SUM(total), 0) AS total
      FROM ventas
      WHERE fecha >= CURDATE() AND fecha < CURDATE() + INTERVAL 1 DAY
      GROUP BY grupo
    `);

    const res = {
      Efectivo: { total: 0, cantidad_ventas: 0 },
      Transferencia: { total: 0, cantidad_ventas: 0 },
      total_general: 0,
    };

    for (const r of rows) {
      res[r.grupo] = {
        total: Number(r.total) || 0,
        cantidad_ventas: Number(r.cantidad_ventas) || 0,
      };
      res.total_general += Number(r.total) || 0;
    }

    return res;
  });

  ipcMain.handle('reportes:ingresos-mes', async () => {
    const [rows] = await query(`
      SELECT
        CASE WHEN LOWER(metodo_pago) = 'efectivo' THEN 'Efectivo' ELSE 'Transferencia' END AS grupo,
        COUNT(*) AS cantidad_ventas,
        COALESCE(SUM(total), 0) AS total
      FROM ventas
      WHERE fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
        AND fecha < DATE_FORMAT(CURDATE() + INTERVAL 1 MONTH, '%Y-%m-01')
      GROUP BY grupo
    `);

    const res = {
      Efectivo: { total: 0, cantidad_ventas: 0 },
      Transferencia: { total: 0, cantidad_ventas: 0 },
      total_general: 0,
    };

    for (const r of rows) {
      res[r.grupo] = {
        total: Number(r.total) || 0,
        cantidad_ventas: Number(r.cantidad_ventas) || 0,
      };
      res.total_general += Number(r.total) || 0;
    }

    return res;
  });

  ipcMain.handle('reportes:top-productos', async () => {
    const [rows] = await query(`
      SELECT
        p.nombre,
        p.codigo_barras,
        COALESCE(SUM(vd.cantidad), 0) AS total_vendido,
        COALESCE(SUM(vd.subtotal), 0) AS total_facturado
      FROM ventas_detalle vd
      INNER JOIN ventas v ON v.id = vd.venta_id
      INNER JOIN productos p ON p.id = vd.producto_id
      WHERE v.fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
        AND v.fecha < DATE_FORMAT(CURDATE() + INTERVAL 1 MONTH, '%Y-%m-01')
      GROUP BY p.id, p.nombre, p.codigo_barras
      ORDER BY total_vendido DESC
      LIMIT 5
    `);
    return rows;
  });

  ipcMain.handle('reportes:stock-critico', async () => {
    const [rows] = await query(`
      SELECT id, nombre, codigo_barras, stock, stock_minimo
      FROM v_productos
      WHERE stock <= stock_minimo
      ORDER BY stock ASC, nombre ASC
    `);
    return rows;
  });

  // ── Reporte Analítico Completo (Solo Administrador) ────────────
  ipcMain.handle('reportes:resumen', async (_event, filtros = {}) => {
    requireAdmin();
    const { whereSql, params } = buildVentasWhere(filtros);
    const agruparPorMes = isRangoAnual(filtros.fechaDesde, filtros.fechaHasta);

    const [[kpis]] = await query(
      `SELECT
        COUNT(DISTINCT v.id) AS cantidad_ventas,
        COALESCE(SUM(v.subtotal), 0) AS facturacion_bruta,
        COALESCE(SUM(v.total), 0) AS facturacion_neta,
        COALESCE(AVG(v.total), 0) AS ticket_promedio,
        COALESCE(MIN(v.total), 0) AS venta_minima,
        COALESCE(MAX(v.total), 0) AS venta_maxima
       FROM ventas v
       WHERE ${whereSql}`,
      params
    );

    const [[rentabilidad]] = await query(
      `SELECT
        COALESCE(SUM(vd.costo_unitario * vd.cantidad), 0) AS costo_mercaderia
       FROM ventas_detalle vd
       INNER JOIN ventas v ON v.id = vd.venta_id
       WHERE ${whereSql}`,
      params
    );

    const serieSql = agruparPorMes
      ? `SELECT
          DATE_FORMAT(v.fecha, '%Y-%m') AS clave,
          DATE_FORMAT(v.fecha, '%m/%Y') AS etiqueta,
          COUNT(*) AS operaciones,
          COALESCE(SUM(v.total), 0) AS ingresos
         FROM ventas v
         WHERE ${whereSql}
         GROUP BY DATE_FORMAT(v.fecha, '%Y-%m'), DATE_FORMAT(v.fecha, '%m/%Y')
         ORDER BY clave ASC`
      : `SELECT
          DATE_FORMAT(v.fecha, '%Y-%m-%d') AS clave,
          DATE_FORMAT(v.fecha, '%d/%m') AS etiqueta,
          COUNT(*) AS operaciones,
          COALESCE(SUM(v.total), 0) AS ingresos
         FROM ventas v
         WHERE ${whereSql}
         GROUP BY DATE_FORMAT(v.fecha, '%Y-%m-%d'), DATE_FORMAT(v.fecha, '%d/%m')
         ORDER BY clave ASC`;

    const [serieTemporal] = await query(serieSql, params);

    const [porMetodo] = await query(
      `SELECT
        COALESCE(NULLIF(v.metodo_pago, ''), 'Otro') AS metodo_pago,
        COUNT(*) AS operaciones,
        COALESCE(SUM(v.total), 0) AS total
       FROM ventas v
       WHERE ${whereSql}
       GROUP BY metodo_pago
       ORDER BY total DESC`,
      params
    );

    const [porTerminal] = await query(
      `SELECT
        COALESCE(NULLIF(v.terminal_id, ''), 'SIN ASIGNAR') AS terminal_id,
        COUNT(*) AS operaciones,
        COALESCE(AVG(v.total), 0) AS ticket_promedio,
        COALESCE(SUM(v.total), 0) AS total
       FROM ventas v
       WHERE ${whereSql}
       GROUP BY terminal_id
       ORDER BY total DESC, operaciones DESC
       LIMIT 10`,
      params
    );

    const [topProductos] = await query(
      `SELECT
        p.id,
        p.nombre AS producto_nombre,
        p.codigo_barras,
        COALESCE(SUM(vd.cantidad), 0) AS unidades_vendidas,
        COALESCE(SUM(vd.subtotal), 0) AS ingresos,
        COALESCE(SUM((vd.precio_unitario - vd.costo_unitario) * vd.cantidad), 0) AS ganancia
       FROM ventas_detalle vd
       INNER JOIN ventas v ON v.id = vd.venta_id
       INNER JOIN productos p ON p.id = vd.producto_id
       WHERE ${whereSql}
       GROUP BY p.id, p.nombre, p.codigo_barras
       ORDER BY unidades_vendidas DESC, ingresos DESC
       LIMIT 10`,
      params
    );

    const [[inventario]] = await query(
      `SELECT
        COALESCE(SUM(stock * costo), 0) AS valor_costo,
        COALESCE(SUM(stock * precio_venta), 0) AS valor_venta
       FROM v_productos`
    );

    const [terminalesDisponibles] = await query(
      `SELECT DISTINCT COALESCE(NULLIF(terminal_id, ''), 'SIN ASIGNAR') AS terminal_id
       FROM ventas
       ORDER BY terminal_id ASC`
    );

    const facturacionNeta = Number(kpis.facturacion_neta) || 0;
    const costoMercaderia = Number(rentabilidad.costo_mercaderia) || 0;

    return {
      ok: true,
      agrupacionTemporal: agruparPorMes ? 'mes' : 'dia',
      kpis: {
        cantidad_ventas: Number(kpis.cantidad_ventas) || 0,
        facturacion_bruta: Number(kpis.facturacion_bruta) || 0,
        facturacion_neta: facturacionNeta,
        ticket_promedio: Number(kpis.ticket_promedio) || 0,
        venta_minima: Number(kpis.venta_minima) || 0,
        venta_maxima: Number(kpis.venta_maxima) || 0,
        costo_mercaderia: costoMercaderia,
        ganancia_neta: Number((facturacionNeta - costoMercaderia).toFixed(2)),
      },
      serieTemporal: serieTemporal.map((s) => ({
        etiqueta: s.etiqueta,
        operaciones: Number(s.operaciones) || 0,
        ingresos: Number(s.ingresos) || 0,
      })),
      porMetodo: porMetodo.map((m) => ({
        metodo_pago: m.metodo_pago,
        operaciones: Number(m.operaciones) || 0,
        total: Number(m.total) || 0,
      })),
      porTerminal: porTerminal.map((t) => ({
        terminal_id: t.terminal_id,
        operaciones: Number(t.operaciones) || 0,
        ticket_promedio: Number(t.ticket_promedio) || 0,
        total: Number(t.total) || 0,
      })),
      topProductos: topProductos.map((p) => ({
        producto_nombre: p.producto_nombre,
        codigo_barras: p.codigo_barras || '',
        unidades_vendidas: Number(p.unidades_vendidas) || 0,
        ingresos: Number(p.ingresos) || 0,
        ganancia: Number(p.ganancia) || 0,
      })),
      inventario: {
        valor_costo: Number(inventario?.valor_costo) || 0,
        valor_venta: Number(inventario?.valor_venta) || 0,
      },
      terminales: terminalesDisponibles.map((t) => t.terminal_id),
    };
  });

  // ── Exportación Excel Contable (Solo Administrador) ───────────
  ipcMain.handle('reportes:exportar-excel', async (event, filtros = {}) => {
    requireAdmin();
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    const { fechaDesde, fechaHasta } = filtros;

    const { canceled, filePath } = await dialog.showSaveDialog(parentWindow, {
      title: 'Exportar Reporte de Ventas y Facturación',
      defaultPath: `Reporte_Ventas_${fechaDesde || 'inicio'}_a_${fechaHasta || 'hoy'}.xlsx`,
      filters: [{ name: 'Excel', extensions: ['xlsx'] }],
    });

    if (canceled || !filePath) return { ok: false, canceled: true };

    const { whereSql, params } = buildVentasWhere(filtros);

    const [ventas] = await query(
      `SELECT v.id, v.fecha, v.terminal_id, v.cliente_nombre, v.cliente_doc_nro,
              v.metodo_pago, v.subtotal, v.interes_pct, v.descuento_pct, v.total,
              v.pto_vta, v.cbte_tipo, v.cbte_nro, v.cae,
              COALESCE(costos.costo_total, 0) AS costo_total
       FROM v_ventas v
       LEFT JOIN (
         SELECT vd.venta_id, SUM(vd.costo_unitario * vd.cantidad) AS costo_total
         FROM ventas_detalle vd
         INNER JOIN ventas v ON v.id = vd.venta_id
         WHERE ${whereSql}
         GROUP BY vd.venta_id
       ) costos ON costos.venta_id = v.id
       WHERE ${whereSql}
       ORDER BY v.fecha DESC`,
      [...params, ...params]
    );

    const [topProductos] = await query(
      `SELECT
        p.nombre AS producto_nombre,
        COALESCE(SUM(vd.cantidad), 0) AS unidades_vendidas,
        COALESCE(SUM(vd.subtotal), 0) AS ingresos,
        COALESCE(SUM((vd.precio_unitario - vd.costo_unitario) * vd.cantidad), 0) AS ganancia
       FROM ventas_detalle vd
       INNER JOIN ventas v ON v.id = vd.venta_id
       INNER JOIN productos p ON p.id = vd.producto_id
       WHERE ${whereSql}
       GROUP BY p.id, p.nombre
       ORDER BY unidades_vendidas DESC, ingresos DESC
       LIMIT 10`,
      params
    );

    const [porTerminal] = await query(
      `SELECT
        COALESCE(NULLIF(v.terminal_id, ''), 'SIN ASIGNAR') AS terminal_id,
        COUNT(*) AS operaciones,
        COALESCE(SUM(v.total), 0) AS total
       FROM v_ventas v
       WHERE ${whereSql}
       GROUP BY terminal_id
       ORDER BY total DESC
       LIMIT 10`,
      params
    );

    const workbook = new ExcelJS.Workbook();

    // Hoja 1: Detalle de Ventas
    const sheet = workbook.addWorksheet('Ventas y Facturación');
    sheet.columns = [
      { header: 'ID Venta', key: 'id', width: 10 },
      { header: 'Fecha', key: 'fecha', width: 20 },
      { header: 'Caja', key: 'terminal_id', width: 14 },
      { header: 'Cliente', key: 'cliente_nombre', width: 25 },
      { header: 'CUIT/DNI', key: 'cliente_doc_nro', width: 15 },
      { header: 'Medio Pago', key: 'metodo_pago', width: 15 },
      { header: 'Subtotal', key: 'subtotal', width: 14 },
      { header: 'Total', key: 'total', width: 14 },
      { header: 'Costo (CMV)', key: 'costo', width: 14 },
      { header: 'Ganancia Neta', key: 'ganancia', width: 15 },
      { header: 'Comprobante ARCA', key: 'comprobante', width: 22 },
      { header: 'CAE', key: 'cae', width: 18 },
    ];
    sheet.getRow(1).font = { bold: true };

    for (const v of ventas) {
      const comp = v.cae
        ? `Tipo ${v.cbte_tipo} ${String(v.pto_vta).padStart(4, '0')}-${String(v.cbte_nro).padStart(8, '0')}`
        : 'Ticket Interno';
      const total = Number(v.total) || 0;
      const costo = Number(v.costo_total) || 0;

      const row = sheet.addRow({
        id: v.id,
        fecha: new Date(v.fecha).toLocaleString('es-AR'),
        terminal_id: v.terminal_id || 'SIN ASIGNAR',
        cliente_nombre: v.cliente_nombre || 'Consumidor Final',
        cliente_doc_nro: v.cliente_doc_nro || '0',
        metodo_pago: v.metodo_pago,
        subtotal: Number(v.subtotal) || 0,
        total,
        costo,
        ganancia: Number((total - costo).toFixed(2)),
        comprobante: comp,
        cae: v.cae || '-',
      });

      ['subtotal', 'total', 'costo', 'ganancia'].forEach((col) => {
        row.getCell(col).numFmt = '$#,##0.00';
      });
    }

    // Hoja 2: Rankings Top 10
    const sheetRank = workbook.addWorksheet('Top 10 Productos y Cajas');
    sheetRank.columns = [
      { header: 'Puesto', key: 'puesto', width: 10 },
      { header: 'Producto', key: 'producto', width: 32 },
      { header: 'Unidades Vendidas', key: 'unidades', width: 18 },
      { header: 'Ingresos', key: 'ingresos', width: 16 },
      { header: 'Ganancia', key: 'ganancia', width: 16 },
    ];
    sheetRank.getRow(1).font = { bold: true };

    topProductos.forEach((p, idx) => {
      const r = sheetRank.addRow({
        puesto: idx + 1,
        producto: p.producto_nombre,
        unidades: Number(p.unidades_vendidas) || 0,
        ingresos: Number(p.ingresos) || 0,
        ganancia: Number(p.ganancia) || 0,
      });
      r.getCell('ingresos').numFmt = '$#,##0.00';
      r.getCell('ganancia').numFmt = '$#,##0.00';
    });

    sheetRank.addRow({});
    const headerCajas = sheetRank.addRow({
      puesto: 'Puesto',
      producto: 'Vendedor / Caja',
      unidades: 'Operaciones',
      ingresos: 'Total Recaudado',
    });
    headerCajas.font = { bold: true };

    porTerminal.forEach((t, idx) => {
      const r = sheetRank.addRow({
        puesto: idx + 1,
        producto: t.terminal_id,
        unidades: Number(t.operaciones) || 0,
        ingresos: Number(t.total) || 0,
      });
      r.getCell('ingresos').numFmt = '$#,##0.00';
    });

    await workbook.xlsx.writeFile(filePath);
    return { ok: true, filePath };
  });
}

module.exports = { registerReportesHandlers };