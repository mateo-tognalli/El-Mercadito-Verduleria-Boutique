// ============================================================
// database/import-csv.js
// Importa productos desde "lista productos.csv" a la base de
// datos MySQL (tablas proveedores y productos).
//
// Ejecutar: node database/import-csv.js
// ============================================================

const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

function parseArgNumber(str) {
  if (!str || str.trim() === '') return 0;
  const cleaned = str.trim().replace(/\./g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function parseCSVLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];

    if (ch === '"') {
      if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);

  return fields;
}

async function importCSV() {
  let connection;

  try {
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || '127.0.0.1',
      port: parseInt(process.env.DB_PORT, 10) || 3307,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'el_mercadito',
    });

    console.log('✔ Conectado a MySQL.');

    const csvPath = path.resolve(__dirname, '..', 'lista productos.csv');
    const raw = fs.readFileSync(csvPath, 'utf-8');
    const lines = raw.split(/\r?\n/).filter(l => l.trim() !== '');

    console.log(`📄 Archivo CSV leído: ${lines.length} líneas.`);

    const HEADERS = [
      'Articulo', 'Descripcion', 'Proveedor', 'Marca',
      'Cotizacion', 'Rubro', 'Stock', 'Stock_Min',
      'Costo', 'Desc', 'Int', '%Lista1', '%Lista2', '%Lista3'
    ];

    const productos = [];

    for (let i = 0; i < lines.length; i++) {
      const fields = parseCSVLine(lines[i]);

      if (fields.length < 28) {
        console.warn(`  ⚠ Línea ${i + 1}: solo tiene ${fields.length} campos, se ignora.`);
        continue;
      }

      const row = {};
      for (let j = 0; j < HEADERS.length; j++) {
        row[HEADERS[j]] = fields[14 + j];
      }

      productos.push(row);
    }

    console.log(`📦 Productos parseados: ${productos.length}`);

    const proveedoresUnicos = [...new Set(
      productos.map(p => p.Proveedor.trim()).filter(p => p !== '')
    )];

    console.log(`🏭 Proveedores únicos encontrados: ${proveedoresUnicos.length}`);

    const proveedorMap = new Map();

    for (const nombre of proveedoresUnicos) {
      const [existing] = await connection.execute(
        'SELECT id FROM proveedores WHERE razon_social = ? AND deleted_at IS NULL',
        [nombre]
      );

      if (existing.length > 0) {
        proveedorMap.set(nombre, existing[0].id);
        console.log(`  → Proveedor "${nombre}" ya existe (id: ${existing[0].id}).`);
      } else {
        const [result] = await connection.execute(
          'INSERT INTO proveedores (razon_social) VALUES (?)',
          [nombre]
        );
        proveedorMap.set(nombre, result.insertId);
        console.log(`  ✔ Proveedor "${nombre}" creado (id: ${result.insertId}).`);
      }
    }

    let insertados = 0;
    let duplicados = 0;
    let errores = 0;

    for (const prod of productos) {
      try {
        const codigoBarras = prod.Articulo.trim();
        const nombre = prod.Descripcion.trim();
        const costo = parseArgNumber(prod.Costo);
        const stock = parseArgNumber(prod.Stock);
        const stockMin = !prod.Stock_Min || prod.Stock_Min.trim() === ''
          ? 5
          : parseArgNumber(prod.Stock_Min);
        const margen = parseArgNumber(prod['%Lista1']);
        const proveedorNombre = prod.Proveedor.trim();
        const proveedorId = proveedorNombre ? (proveedorMap.get(proveedorNombre) || null) : null;

        const precioVenta = costo > 0 && margen > 0
          ? Math.round(costo * (1 + margen / 100) * 100) / 100
          : costo;

        if (!nombre) {
          console.warn(`  ⚠ Producto sin nombre (código: ${codigoBarras}), se ignora.`);
          errores++;
          continue;
        }

        if (codigoBarras) {
          const [existing] = await connection.execute(
            'SELECT id FROM productos WHERE codigo_barras = ? AND deleted_at IS NULL',
            [codigoBarras]
          );

          if (existing.length > 0) {
            duplicados++;
            continue;
          }
        }

        await connection.execute(
          `INSERT INTO productos (codigo_barras, nombre, costo, precio_venta, stock, stock_minimo, proveedor_id)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            codigoBarras || null,
            nombre,
            costo,
            precioVenta,
            stock,
            stockMin,
            proveedorId,
          ]
        );

        insertados++;
      } catch (err) {
        console.error(`  ✖ Error insertando "${prod.Descripcion}": ${err.message}`);
        errores++;
      }
    }

    console.log('');
    console.log('═══════════════════════════════════════════════');
    console.log('  IMPORTACIÓN COMPLETADA');
    console.log('═══════════════════════════════════════════════');
    console.log(`  ✔ Productos insertados:  ${insertados}`);
    console.log(`  ⚠ Duplicados ignorados:  ${duplicados}`);
    console.log(`  ✖ Errores:               ${errores}`);
    console.log(`  📦 Total procesados:      ${productos.length}`);
    console.log('═══════════════════════════════════════════════');

  } catch (error) {
    console.error('✖ Error fatal:', error.message);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
      console.log('✔ Conexión cerrada.');
    }
  }
}

importCSV();