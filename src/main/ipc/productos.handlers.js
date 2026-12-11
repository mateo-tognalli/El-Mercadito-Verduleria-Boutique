const fs = require('fs');
const path = require('path');
const { ipcMain, dialog, BrowserWindow } = require('electron');
const ExcelJS = require('exceljs');
const { query, calcularPaginacion, queryPaginada } = require('../database');
const cluster = require('../lan-cluster');
const { requireAdmin } = require('./auth.handlers');

const ALICUOTAS_PERMITIDAS = new Set([0, 2.5, 5, 10.5, 21, 27]);

function normalizarNombreProducto(valor) {
  const limpio = String(valor || '').replace(/\s+/g, ' ').trim();
  if (!limpio) return '';
  return limpio.charAt(0).toLocaleUpperCase('es-AR') + limpio.slice(1);
}

function normalizarAlicuotaIva(valor) {
  if (valor === null || valor === undefined || valor === '') return 21;
  let num = Number(valor);
  if (Number.isFinite(num) && num > 0 && num < 1) {
    num = Math.round(num * 10000) / 100;
  }
  if (!Number.isFinite(num) || !ALICUOTAS_PERMITIDAS.has(num)) {
    throw new Error('La alícuota de IVA seleccionada no es válida.');
  }
  return num;
}

function normalizarNumeroNoNegativo(valor, defecto = 0, max = 999999999.99, campo = 'valor') {
  if (valor === null || valor === undefined || valor === '') return defecto;
  const num = Number(valor);
  if (!Number.isFinite(num) || num < 0 || num > max) {
    throw new Error(`El campo "${campo}" debe ser un número válido mayor o igual a 0.`);
  }
  return num;
}

function validarYNormalizarProducto(data) {
  const codigoLimpio = data.codigo_barras
    ? String(data.codigo_barras).replace(/\s+/g, '').trim()
    : '';
  if (codigoLimpio.length > 50) {
    throw new Error('El código de barras no puede superar los 50 caracteres.');
  }

  const nombreNormalizado = normalizarNombreProducto(data.nombre);
  if (!nombreNormalizado) {
    throw new Error('El nombre del producto es requerido.');
  }
  if (nombreNormalizado.length < 2) {
    throw new Error('El nombre del producto debe tener al menos 2 caracteres.');
  }
  if (nombreNormalizado.length > 150) {
    throw new Error('El nombre del producto no puede superar los 150 caracteres.');
  }
  if (!/\p{L}/u.test(nombreNormalizado)) {
    throw new Error('El nombre del producto debe contener al menos una letra.');
  }

  const costo = normalizarNumeroNoNegativo(data.costo, 0, 999999999.99, 'Costo');
  const precio_venta = normalizarNumeroNoNegativo(data.precio_venta, 0, 999999999.99, 'Precio de venta');
  const alicuota_iva = normalizarAlicuotaIva(data.alicuota_iva);
  const stock = normalizarNumeroNoNegativo(data.stock, 0, 9999999.999, 'Stock actual');
  const stock_minimo = normalizarNumeroNoNegativo(data.stock_minimo, 5, 9999999.999, 'Stock mínimo');

  let proveedor_id = null;
  if (data.proveedor_id !== null && data.proveedor_id !== undefined && data.proveedor_id !== '') {
    const provNum = Number(data.proveedor_id);
    if (!Number.isInteger(provNum) || provNum <= 0) {
      throw new Error('El proveedor seleccionado no es válido.');
    }
    proveedor_id = provNum;
  }

  return {
    codigo_barras: codigoLimpio || null,
    nombre: nombreNormalizado,
    costo: Math.round(costo * 100) / 100,
    precio_venta: Math.round(precio_venta * 100) / 100,
    alicuota_iva,
    stock: Math.round(stock * 1000) / 1000,
    stock_minimo: Math.round(stock_minimo * 1000) / 1000,
    proveedor_id,
  };
}

// --- Helpers para Exportación e Importación Masiva Excel / CSV ---

function normalizarClaveColumna(header) {
  return String(header || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function extraerValorCeldaExcel(cellValue) {
  if (cellValue === null || cellValue === undefined) return '';
  if (typeof cellValue === 'object') {
    if (cellValue.result !== undefined && cellValue.result !== null) {
      return cellValue.result;
    }
    if (Array.isArray(cellValue.richText)) {
      return cellValue.richText.map((t) => t.text || '').join('');
    }
    if (cellValue.text !== undefined) {
      return cellValue.text;
    }
  }
  return cellValue;
}

function normalizarCodigoImportado(rawCodigo) {
  if (rawCodigo === null || rawCodigo === undefined || rawCodigo === '') return '';
  if (typeof rawCodigo === 'number') {
    if (!Number.isFinite(rawCodigo)) return '';
    return Math.trunc(rawCodigo).toString();
  }
  let s = String(rawCodigo).replace(/\s+/g, '').trim();
  if (/^\d+[.,]0+$/.test(s)) {
    s = s.replace(/[.,]0+$/, '');
  }
  return s;
}

function parseNumeroPlanilla(rawVal, defecto = 0) {
  if (rawVal === null || rawVal === undefined || rawVal === '') return defecto;
  if (typeof rawVal === 'number') {
    return Number.isFinite(rawVal) ? rawVal : defecto;
  }

  let s = String(rawVal)
    .trim()
    .replace(/\$/g, '')
    .replace(/%/g, '')
    .replace(/\s+/g, '');

  if (!s) return defecto;

  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }

  const num = Number(s);
  return Number.isFinite(num) ? num : NaN;
}

function decodificarBufferTexto(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return buffer.subarray(3).toString('utf8');
  }
  const utf8Text = buffer.toString('utf8');
  if (utf8Text.includes('\uFFFD')) {
    return buffer.toString('latin1');
  }
  return utf8Text;
}

function parseLineaCSV(line, delimiter) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function leerFilasCSV(filePath) {
  const buffer = fs.readFileSync(filePath);
  const texto = decodificarBufferTexto(buffer);
  const lineas = texto
    .split(/\r\n|\n|\r/)
    .filter((l) => l.trim().length > 0);

  if (lineas.length < 2) return [];

  const primeraLinea = lineas[0];
  const cantPuntoYComa = (primeraLinea.match(/;/g) || []).length;
  const cantComa = (primeraLinea.match(/,/g) || []).length;
  const delimiter = cantPuntoYComa >= cantComa ? ';' : ',';

  const headers = parseLineaCSV(primeraLinea, delimiter).map(normalizarClaveColumna);
  const filas = [];

  for (let i = 1; i < lineas.length; i++) {
    const celdas = parseLineaCSV(lineas[i], delimiter);
    const obj = {};
    let tieneAlgo = false;
    headers.forEach((h, idx) => {
      if (!h) return;
      const val = (celdas[idx] ?? '').trim();
      if (val !== '') tieneAlgo = true;
      obj[h] = val;
    });
    if (tieneAlgo) {
      filas.push({ filaNumero: i + 1, datos: obj });
    }
  }

  return filas;
}

async function leerFilasExcel(filePath) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error('El archivo Excel no contiene hojas válidas.');
  }

  const headers = [];
  const filas = [];

  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) {
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        headers[colNumber] = normalizarClaveColumna(extraerValorCeldaExcel(cell.value));
      });
      return;
    }

    const obj = {};
    let tieneAlgo = false;
    for (let col = 1; col < headers.length; col++) {
      const key = headers[col];
      if (!key) continue;
      const rawVal = extraerValorCeldaExcel(row.getCell(col).value);
      const valStr = rawVal === null || rawVal === undefined ? '' : String(rawVal).trim();
      if (valStr !== '') tieneAlgo = true;
      obj[key] = rawVal;
    }

    if (tieneAlgo) {
      filas.push({ filaNumero: rowNumber, datos: obj });
    }
  });

  return filas;
}

function escaparCeldaCSV(valor) {
  if (valor === null || valor === undefined) return '';
  const str = String(valor);
  if (str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function crearWorkbookProductos(filas = []) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Productos');
  const leftAlign = { horizontal: 'left', vertical: 'middle' };

  sheet.columns = [
    { header: 'codigo_barras', key: 'codigo_barras', width: 20, style: { alignment: leftAlign } },
    { header: 'nombre', key: 'nombre', width: 36, style: { alignment: leftAlign } },
    { header: 'costo', key: 'costo', width: 15, style: { alignment: leftAlign } },
    { header: 'precio_venta', key: 'precio_venta', width: 16, style: { alignment: leftAlign } },
    { header: 'alicuota_iva', key: 'alicuota_iva', width: 15, style: { alignment: leftAlign } },
    { header: 'stock', key: 'stock', width: 14, style: { alignment: leftAlign } },
    { header: 'proveedor', key: 'proveedor', width: 28, style: { alignment: leftAlign } },
  ];

  sheet.getColumn('codigo_barras').numFmt = '@';

  for (const item of filas) {
    sheet.addRow({
      codigo_barras: item.codigo_barras ? String(item.codigo_barras) : '',
      nombre: item.nombre || '',
      costo: Number(item.costo) || 0,
      precio_venta: Number(item.precio_venta) || 0,
      alicuota_iva: Number(item.alicuota_iva ?? 21),
      stock: Number(item.stock) || 0,
      proveedor: item.proveedor_nombre || item.proveedor || '',
    });
  }

  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    row.alignment = leftAlign;
    if (rowNumber === 1) {
      row.font = { bold: true };
    }
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.alignment = leftAlign;
    });
  });

  return workbook;
}

function registerProductosHandlers() {
  ipcMain.handle('productos:listar', async (_event, filtros = {}) => {
    const params = [];
    const conditions = [];

    if (filtros.busqueda) {
      conditions.push('(nombre LIKE ? OR codigo_barras LIKE ?)');
      const like = `%${filtros.busqueda}%`;
      params.push(like, like);
    }

    if (filtros.proveedor_id) {
      conditions.push('proveedor_id = ?');
      params.push(filtros.proveedor_id);
    }

    if (filtros.stock_critico) {
      conditions.push('stock <= stock_minimo');
    }

    const whereClause = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
    const paginacion = calcularPaginacion(filtros);

    if (paginacion) {
      return await queryPaginada(
        `SELECT * FROM v_productos${whereClause} ORDER BY nombre ASC`,
        `SELECT COUNT(*) AS total FROM v_productos${whereClause}`,
        params,
        paginacion
      );
    }

    const [rows] = await query(`SELECT * FROM v_productos${whereClause} ORDER BY nombre ASC`, params);
    return { items: rows, total: rows.length, pagina: 1, limite: rows.length, totalPaginas: 1 };
  });

  ipcMain.handle('productos:obtener', async (_event, id) => {
    const [rows] = await query('SELECT * FROM v_productos WHERE id = ?', [id]);
    if (rows.length === 0) throw new Error('Producto no encontrado.');
    return rows[0];
  });

  ipcMain.handle('productos:crear', async (_event, data) => {
    requireAdmin();
    const limpio = validarYNormalizarProducto(data);

    if (limpio.codigo_barras) {
      const [existing] = await query(
        'SELECT id FROM productos WHERE codigo_barras = ? AND deleted_at IS NULL',
        [limpio.codigo_barras]
      );
      if (existing.length > 0) {
        throw new Error(`Ya existe un producto activo con el código "${limpio.codigo_barras}".`);
      }
    }

    const [result] = await query(
      `INSERT INTO productos (codigo_barras, nombre, costo, precio_venta, alicuota_iva, stock, stock_minimo, proveedor_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        limpio.codigo_barras,
        limpio.nombre,
        limpio.costo,
        limpio.precio_venta,
        limpio.alicuota_iva,
        limpio.stock,
        limpio.stock_minimo,
        limpio.proveedor_id,
      ]
    );

    cluster.notifyDataMutated('productos');
    return { id: result.insertId, success: true };
  });

  ipcMain.handle('productos:actualizar', async (_event, data) => {
    requireAdmin();
    const id = Number(data?.id);
    if (!Number.isInteger(id) || id <= 0) throw new Error('El ID del producto es requerido.');

    const limpio = validarYNormalizarProducto(data);

    if (limpio.codigo_barras) {
      const [existing] = await query(
        'SELECT id FROM productos WHERE codigo_barras = ? AND id != ? AND deleted_at IS NULL',
        [limpio.codigo_barras, id]
      );
      if (existing.length > 0) {
        throw new Error(`Ya existe otro producto activo con el código "${limpio.codigo_barras}".`);
      }
    }

    const [result] = await query(
      `UPDATE productos
       SET codigo_barras = ?, nombre = ?, costo = ?, precio_venta = ?, alicuota_iva = ?,
           stock = ?, stock_minimo = ?, proveedor_id = ?
       WHERE id = ? AND deleted_at IS NULL`,
      [
        limpio.codigo_barras,
        limpio.nombre,
        limpio.costo,
        limpio.precio_venta,
        limpio.alicuota_iva,
        limpio.stock,
        limpio.stock_minimo,
        limpio.proveedor_id,
        id,
      ]
    );

    if (result.affectedRows === 0) throw new Error('Producto no encontrado o ya eliminado.');

    cluster.notifyDataMutated('productos');
    return { success: true };
  });

  ipcMain.handle('productos:eliminar', async (_event, id) => {
    requireAdmin();
    if (!id) throw new Error('El ID del producto es requerido.');

    const [result] = await query(
      'UPDATE productos SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL',
      [id]
    );
    if (result.affectedRows === 0) throw new Error('Producto no encontrado o ya eliminado.');

    cluster.notifyDataMutated('productos');
    return { success: true };
  });

  // Exportar todos los productos reales de MySQL a Excel (.xlsx) o CSV (.csv)
  ipcMain.handle('productos:exportar-catalogo', async (event) => {
    requireAdmin();
    const [rows] = await query(
      `SELECT codigo_barras, nombre, costo, precio_venta, alicuota_iva, stock, proveedor_nombre
       FROM v_productos
       ORDER BY nombre ASC`
    );

    const listaProductos = Array.isArray(rows) ? rows : [];
    const hoy = new Date().toISOString().slice(0, 10);
    const win = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: 'Exportar catálogo actual de la base de datos',
      defaultPath: `Catalogo_Productos_${hoy}.xlsx`,
      filters: [
        { name: 'Planilla Excel (.xlsx)', extensions: ['xlsx'] },
        { name: 'Archivo CSV (.csv)', extensions: ['csv'] },
      ],
    });

    if (canceled || !filePath) {
      return { ok: false, canceled: true };
    }

    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.csv') {
      const headers = [
        'codigo_barras',
        'nombre',
        'costo',
        'precio_venta',
        'alicuota_iva',
        'stock',
        'proveedor',
      ];
      const lines = [headers.join(';')];
      for (const r of listaProductos) {
        lines.push(
          [
            escaparCeldaCSV(r.codigo_barras || ''),
            escaparCeldaCSV(r.nombre || ''),
            escaparCeldaCSV(Number(r.costo) || 0),
            escaparCeldaCSV(Number(r.precio_venta) || 0),
            escaparCeldaCSV(Number(r.alicuota_iva ?? 21)),
            escaparCeldaCSV(Number(r.stock) || 0),
            escaparCeldaCSV(r.proveedor_nombre || ''),
          ].join(';')
        );
      }
      fs.writeFileSync(filePath, '\uFEFF' + lines.join('\r\n'), 'utf8');
    } else {
      const workbook = crearWorkbookProductos(listaProductos);
      await workbook.xlsx.writeFile(filePath);
    }

    return { ok: true, filePath, total: listaProductos.length };
  });

  ipcMain.handle('productos:importar-archivo', async (event, opciones = {}) => {
    requireAdmin();
    const modo = opciones?.modo === 'solo_nuevos' ? 'solo_nuevos' : 'upsert';

    const win = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: 'Seleccionar planilla de productos (Excel o CSV)',
      properties: ['openFile'],
      filters: [
        { name: 'Planillas Excel y CSV', extensions: ['xlsx', 'csv'] },
      ],
    });

    if (canceled || !filePaths || filePaths.length === 0) {
      return { canceled: true };
    }

    const filePath = filePaths[0];
    const ext = path.extname(filePath).toLowerCase();

    let filas = [];
    if (ext === '.csv') {
      filas = leerFilasCSV(filePath);
    } else if (ext === '.xlsx') {
      filas = await leerFilasExcel(filePath);
    } else {
      throw new Error('Formato no soportado. Usá un archivo .xlsx o .csv.');
    }

    if (filas.length === 0) {
      throw new Error('La planilla está vacía o no tiene filas debajo del encabezado.');
    }

    const [provRows] = await query(
      'SELECT id, razon_social, deleted_at FROM proveedores ORDER BY deleted_at IS NOT NULL ASC, id ASC'
    );
    const proveedoresMap = new Map();
    for (const p of provRows) {
      const key = String(p.razon_social || '').trim().toLowerCase();
      if (key && !proveedoresMap.has(key)) {
        proveedoresMap.set(key, p);
      }
    }

    let creados = 0;
    let actualizados = 0;
    let omitidos = 0;
    let huboCambiosProveedores = false;
    const errores = [];

    for (const { filaNumero, datos } of filas) {
      try {
        const codigoRaw = normalizarCodigoImportado(
          datos.codigo_barras ?? datos.codigo ?? datos.sku ?? datos.ean ?? ''
        );
        const nombreRaw = datos.nombre ?? datos.producto ?? datos.descripcion ?? '';

        const costoRaw = parseNumeroPlanilla(datos.costo ?? datos.precio_costo, 0);
        const precioRaw = parseNumeroPlanilla(datos.precio_venta ?? datos.precio ?? datos.venta, 0);
        const stockRaw = parseNumeroPlanilla(datos.stock ?? datos.stock_actual ?? datos.cantidad, 0);

        const rawStockMinCol = datos.stock_minimo ?? datos.minimo;
        const vieneStockMin =
          rawStockMinCol !== undefined &&
          rawStockMinCol !== null &&
          String(rawStockMinCol).trim() !== '';
        const stockMinRaw = vieneStockMin ? parseNumeroPlanilla(rawStockMinCol, 5) : 5;

        let ivaParsed = parseNumeroPlanilla(datos.alicuota_iva ?? datos.iva, 21);
        if (Number.isFinite(ivaParsed) && ivaParsed > 0 && ivaParsed < 1) {
          ivaParsed = Math.round(ivaParsed * 10000) / 100;
        }
        const alicuotaIva = ALICUOTAS_PERMITIDAS.has(ivaParsed) ? ivaParsed : 21;

        let proveedorId = null;
        const provNombre = String(datos.proveedor ?? datos.proveedor_nombre ?? '').replace(/\s+/g, ' ').trim();
        if (provNombre) {
          const provKey = provNombre.toLowerCase();
          if (proveedoresMap.has(provKey)) {
            const provExistente = proveedoresMap.get(provKey);
            proveedorId = provExistente.id;
            if (provExistente.deleted_at) {
              await query('UPDATE proveedores SET deleted_at = NULL WHERE id = ?', [proveedorId]);
              provExistente.deleted_at = null;
              huboCambiosProveedores = true;
            }
          } else {
            const [insProv] = await query(
              'INSERT INTO proveedores (razon_social) VALUES (?)',
              [provNombre.slice(0, 150)]
            );
            proveedorId = insProv.insertId;
            proveedoresMap.set(provKey, { id: proveedorId, razon_social: provNombre, deleted_at: null });
            huboCambiosProveedores = true;
          }
        }

        const limpio = validarYNormalizarProducto({
          codigo_barras: codigoRaw,
          nombre: nombreRaw,
          costo: costoRaw,
          precio_venta: precioRaw,
          alicuota_iva: alicuotaIva,
          stock: stockRaw,
          stock_minimo: stockMinRaw,
          proveedor_id: proveedorId,
        });

        let existente = null;
        if (limpio.codigo_barras) {
          const [byCode] = await query(
            'SELECT id FROM productos WHERE codigo_barras = ? AND deleted_at IS NULL LIMIT 1',
            [limpio.codigo_barras]
          );
          if (byCode.length > 0) existente = byCode[0];
        }
        if (!existente) {
          const [byName] = await query(
            'SELECT id FROM productos WHERE LOWER(nombre) = LOWER(?) AND deleted_at IS NULL LIMIT 1',
            [limpio.nombre]
          );
          if (byName.length > 0) existente = byName[0];
        }

        if (existente) {
          if (modo === 'solo_nuevos') {
            omitidos++;
            continue;
          }

          await query(
            `UPDATE productos
             SET codigo_barras = COALESCE(?, codigo_barras),
                 nombre = ?,
                 costo = ?,
                 precio_venta = ?,
                 alicuota_iva = ?,
                 stock = ?,
                 stock_minimo = COALESCE(?, stock_minimo),
                 proveedor_id = COALESCE(?, proveedor_id)
             WHERE id = ? AND deleted_at IS NULL`,
            [
              limpio.codigo_barras,
              limpio.nombre,
              limpio.costo,
              limpio.precio_venta,
              limpio.alicuota_iva,
              limpio.stock,
              vieneStockMin ? limpio.stock_minimo : null,
              limpio.proveedor_id,
              existente.id,
            ]
          );
          actualizados++;
        } else {
          await query(
            `INSERT INTO productos (codigo_barras, nombre, costo, precio_venta, alicuota_iva, stock, stock_minimo, proveedor_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              limpio.codigo_barras,
              limpio.nombre,
              limpio.costo,
              limpio.precio_venta,
              limpio.alicuota_iva,
              limpio.stock,
              limpio.stock_minimo,
              limpio.proveedor_id,
            ]
          );
          creados++;
        }
      } catch (rowErr) {
        omitidos++;
        errores.push(`Fila ${filaNumero}: ${rowErr.message}`);
      }
    }

    if (creados > 0 || actualizados > 0) {
      cluster.notifyDataMutated('productos');
    }
    if (huboCambiosProveedores) {
      cluster.notifyDataMutated('proveedores');
    }

    return {
      ok: true,
      archivo: path.basename(filePath),
      creados,
      actualizados,
      omitidos,
      errores,
    };
  });
}

module.exports = { registerProductosHandlers };