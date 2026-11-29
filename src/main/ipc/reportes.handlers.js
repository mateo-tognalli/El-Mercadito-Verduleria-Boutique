// ============================================================
// src/main/ipc/reportes.handlers.js
// Handlers IPC para el módulo de Reportes (Dashboard).
// ============================================================

const { ipcMain } = require('electron');
const { query } = require('../database');

function registerReportesHandlers() {

  // ── Ingresos del día (desglosados por método de pago) ──────
  ipcMain.handle('reportes:ingresos-dia', async () => {
    try {
      const [rows] = await query(
        `SELECT
           metodo_pago,
           COUNT(*) AS cantidad_ventas,
           COALESCE(SUM(total), 0) AS total
         FROM ventas
         WHERE DATE(fecha) = CURDATE()
           AND deleted_at IS NULL
         GROUP BY metodo_pago`
      );

      // Asegurar que siempre se devuelvan ambos métodos
      const resultado = {
        Efectivo: { cantidad_ventas: 0, total: 0 },
        Transferencia: { cantidad_ventas: 0, total: 0 },
        total_general: 0,
      };

      for (const row of rows) {
        resultado[row.metodo_pago] = {
          cantidad_ventas: row.cantidad_ventas,
          total: parseFloat(row.total),
        };
        resultado.total_general += parseFloat(row.total);
      }

      return resultado;
    } catch (error) {
      console.error('[reportes:ingresos-dia]', error.message);
      throw new Error(`Error al obtener ingresos del día: ${error.message}`);
    }
  });

  // ── Ingresos del mes en curso (desglosados por método) ─────
  ipcMain.handle('reportes:ingresos-mes', async () => {
    try {
      const [rows] = await query(
        `SELECT
           metodo_pago,
           COUNT(*) AS cantidad_ventas,
           COALESCE(SUM(total), 0) AS total
         FROM ventas
         WHERE YEAR(fecha) = YEAR(CURDATE())
           AND MONTH(fecha) = MONTH(CURDATE())
           AND deleted_at IS NULL
         GROUP BY metodo_pago`
      );

      const resultado = {
        Efectivo: { cantidad_ventas: 0, total: 0 },
        Transferencia: { cantidad_ventas: 0, total: 0 },
        total_general: 0,
      };

      for (const row of rows) {
        resultado[row.metodo_pago] = {
          cantidad_ventas: row.cantidad_ventas,
          total: parseFloat(row.total),
        };
        resultado.total_general += parseFloat(row.total);
      }

      return resultado;
    } catch (error) {
      console.error('[reportes:ingresos-mes]', error.message);
      throw new Error(`Error al obtener ingresos del mes: ${error.message}`);
    }
  });

  // ── Top 5 productos más vendidos (mes en curso) ────────────
  ipcMain.handle('reportes:top-productos', async () => {
    try {
      const [rows] = await query(
        `SELECT
           p.id,
           p.nombre,
           p.codigo_barras,
           SUM(vd.cantidad) AS total_vendido,
           SUM(vd.subtotal) AS total_facturado
         FROM ventas_detalle vd
         INNER JOIN ventas v ON vd.venta_id = v.id
         INNER JOIN productos p ON vd.producto_id = p.id
         WHERE YEAR(v.fecha) = YEAR(CURDATE())
           AND MONTH(v.fecha) = MONTH(CURDATE())
           AND v.deleted_at IS NULL
         GROUP BY p.id, p.nombre, p.codigo_barras
         ORDER BY total_vendido DESC
         LIMIT 5`
      );

      return rows.map((row) => ({
        ...row,
        total_vendido: parseFloat(row.total_vendido),
        total_facturado: parseFloat(row.total_facturado),
      }));
    } catch (error) {
      console.error('[reportes:top-productos]', error.message);
      throw new Error(`Error al obtener top productos: ${error.message}`);
    }
  });

  // ── Productos con stock crítico (stock <= stock_minimo) ────
  ipcMain.handle('reportes:stock-critico', async () => {
    try {
      const [rows] = await query(
        `SELECT id, codigo_barras, nombre, stock, stock_minimo,
                proveedor_nombre
         FROM v_productos
         WHERE stock <= stock_minimo
         ORDER BY (stock / NULLIF(stock_minimo, 0)) ASC, nombre ASC`
      );

      return rows;
    } catch (error) {
      console.error('[reportes:stock-critico]', error.message);
      throw new Error(`Error al obtener stock crítico: ${error.message}`);
    }
  });

}

module.exports = { registerReportesHandlers };
