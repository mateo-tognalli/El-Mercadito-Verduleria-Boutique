// ============================================================
// src/main/ipc/ventas.handlers.js
// Handlers IPC para el módulo de Ventas (salida de mercadería).
// Las ventas se registran dentro de una transacción MySQL
// para garantizar que el stock se descuente atómicamente.
// ============================================================

const { ipcMain } = require('electron');
const { query, getConnection, calcularPaginacion, queryPaginada } = require('../database');

function registerVentasHandlers() {

  // ── Listar ventas (historial con filtros) ──────────────────
  ipcMain.handle('ventas:listar', async (_event, filtros = {}) => {
    try {
      const params = [];
      const conditions = [];

      // Filtro por rango de fechas
      if (filtros.fecha_desde) {
        conditions.push('fecha >= ?');
        params.push(filtros.fecha_desde);
      }
      if (filtros.fecha_hasta) {
        conditions.push('fecha <= ?');
        params.push(filtros.fecha_hasta + ' 23:59:59');
      }

      // Filtro por número de comprobante (ID de venta)
      if (filtros.numero) {
        conditions.push('id = ?');
        params.push(filtros.numero);
      }

      // Filtro por método de pago
      if (filtros.metodo_pago) {
        conditions.push('metodo_pago = ?');
        params.push(filtros.metodo_pago);
      }

      // Filtro por cliente
      if (filtros.cliente_id) {
        conditions.push('cliente_id = ?');
        params.push(filtros.cliente_id);
      }

      const whereClause = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
      const paginacion = calcularPaginacion(filtros);

      if (paginacion) {
        return await queryPaginada(
          `SELECT * FROM v_ventas${whereClause} ORDER BY fecha DESC`,
          `SELECT COUNT(*) AS total FROM v_ventas${whereClause}`,
          params,
          paginacion
        );
      }

      const [rows] = await query(`SELECT * FROM v_ventas${whereClause} ORDER BY fecha DESC`, params);
      return rows;
    } catch (error) {
      console.error('[ventas:listar]', error.message);
      throw new Error(`Error al listar ventas: ${error.message}`);
    }
  });

  // ── Obtener venta con detalle ──────────────────────────────
  ipcMain.handle('ventas:obtener', async (_event, id) => {
    try {
      // Cabecera
      const [cabecera] = await query(
        'SELECT * FROM v_ventas WHERE id = ?',
        [id]
      );

      if (cabecera.length === 0) {
        throw new Error('Venta no encontrada.');
      }

      // Detalle con nombre de producto
      const [detalle] = await query(
        `SELECT vd.*, p.nombre AS producto_nombre, p.codigo_barras
         FROM ventas_detalle vd
         INNER JOIN productos p ON vd.producto_id = p.id
         WHERE vd.venta_id = ?`,
        [id]
      );

      return {
        ...cabecera[0],
        items: detalle,
      };
    } catch (error) {
      console.error('[ventas:obtener]', error.message);
      throw new Error(error.message);
    }
  });

  // ── Crear venta (con transacción) ──────────────────────────
  // data = {
  //   cliente_id: number | null,
  //   metodo_pago: 'Efectivo' | 'Transferencia',
  //   observaciones: string | null,
  //   subtotal: number,
  //   interes_pct: number,
  //   descuento_pct: number,
  //   items: [{ producto_id, cantidad, precio_unitario }]
  // }
  ipcMain.handle('ventas:crear', async (_event, data) => {
    const connection = await getConnection();

    try {
      const { cliente_id, metodo_pago, observaciones, items,
              subtotal: rawSubtotal, interes_pct = 0, descuento_pct = 0 } = data;

      // Validaciones
      if (!metodo_pago || !['Efectivo', 'Transferencia'].includes(metodo_pago)) {
        throw new Error('Método de pago inválido. Debe ser "Efectivo" o "Transferencia".');
      }
      if (!items || items.length === 0) {
        throw new Error('Debe agregar al menos un ítem.');
      }

      // Calcular el subtotal (suma de items)
      let subtotal = 0;
      for (const item of items) {
        if (!item.producto_id) throw new Error('Cada ítem debe tener un producto.');
        if (!item.cantidad || item.cantidad <= 0) throw new Error('La cantidad debe ser mayor a 0.');
        if (item.precio_unitario === undefined || item.precio_unitario < 0) {
          throw new Error('El precio unitario debe ser mayor o igual a 0.');
        }
        subtotal += item.cantidad * item.precio_unitario;
      }

      // Calcular total final con interés y descuento
      const interesAmount = subtotal * (parseFloat(interes_pct) / 100);
      const totalConInteres = subtotal + interesAmount;
      const descuentoAmount = totalConInteres * (parseFloat(descuento_pct) / 100);
      const total = Math.round((totalConInteres - descuentoAmount) * 100) / 100;

      // ── TRANSACCIÓN ──────────────────────────────────────
      await connection.beginTransaction();

      // 1. Verificar stock disponible ANTES de insertar
      for (const item of items) {
        const [stockRows] = await connection.execute(
          'SELECT id, nombre, stock FROM productos WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
          [item.producto_id]
        );

        if (stockRows.length === 0) {
          throw new Error(`Producto ID ${item.producto_id} no encontrado.`);
        }

        const producto = stockRows[0];
        if (producto.stock < item.cantidad) {
          throw new Error(
            `Stock insuficiente para "${producto.nombre}". ` +
            `Disponible: ${producto.stock}, Solicitado: ${item.cantidad}.`
          );
        }
      }

      // 2. Insertar la cabecera (con subtotal, interes, descuento)
      const [cabeceraResult] = await connection.execute(
        `INSERT INTO ventas (cliente_id, metodo_pago, subtotal, interes_pct, descuento_pct, total, observaciones)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [cliente_id || null, metodo_pago, subtotal, interes_pct, descuento_pct, total, observaciones || null]
      );

      const ventaId = cabeceraResult.insertId;

      // 3. Insertar los ítems y descontar stock
      for (const item of items) {
        // Insertar detalle
        await connection.execute(
          `INSERT INTO ventas_detalle (venta_id, producto_id, cantidad, precio_unitario)
           VALUES (?, ?, ?, ?)`,
          [ventaId, item.producto_id, item.cantidad, item.precio_unitario]
        );

        // Descontar stock del producto
        await connection.execute(
          'UPDATE productos SET stock = stock - ? WHERE id = ?',
          [item.cantidad, item.producto_id]
        );
      }

      await connection.commit();
      // ── FIN TRANSACCIÓN ──────────────────────────────────

      return { id: ventaId, total, subtotal, interes_pct, descuento_pct, success: true };
    } catch (error) {
      await connection.rollback();
      console.error('[ventas:crear]', error.message);
      throw new Error(`Error al registrar la venta: ${error.message}`);
    } finally {
      connection.release();
    }
  });

  // ── Generar comprobante HTML para una venta ────────────────
  ipcMain.handle('ventas:comprobante', async (_event, ventaId) => {
    try {
      // Obtener cabecera
      const [cabecera] = await query('SELECT * FROM v_ventas WHERE id = ?', [ventaId]);
      if (cabecera.length === 0) throw new Error('Venta no encontrada.');
      const venta = cabecera[0];

      // Obtener detalle
      const [detalle] = await query(
        `SELECT vd.*, p.nombre AS producto_nombre, p.codigo_barras
         FROM ventas_detalle vd
         INNER JOIN productos p ON vd.producto_id = p.id
         WHERE vd.venta_id = ?`,
        [ventaId]
      );

      // Obtener nombre del negocio
      const [configRows] = await query(
        "SELECT valor FROM configuracion WHERE clave = 'nombre_negocio'"
      );
      const nombreNegocio = configRows.length > 0 ? configRows[0].valor : 'El Mercadito';

      // Formatear fecha
      const fecha = new Date(venta.fecha);
      const fechaStr = fecha.toLocaleDateString('es-AR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      });

      // Calcular montos de interés y descuento
      const subtotal = parseFloat(venta.subtotal) || 0;
      const interesPct = parseFloat(venta.interes_pct) || 0;
      const descuentoPct = parseFloat(venta.descuento_pct) || 0;
      const interesAmount = subtotal * (interesPct / 100);
      const totalConInteres = subtotal + interesAmount;
      const descuentoAmount = totalConInteres * (descuentoPct / 100);
      const totalFinal = parseFloat(venta.total) || 0;

      return {
        venta,
        items: detalle,
        nombreNegocio,
        fechaStr,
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
    } catch (error) {
      console.error('[ventas:comprobante]', error.message);
      throw new Error(error.message);
    }
  });

}

module.exports = { registerVentasHandlers };

