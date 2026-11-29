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

// Cargar variables de entorno
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

/**
 * Parsea un número con formato argentino (punto como separador de miles,
 * coma como separador decimal). Ej: "1.333,00" → 1333.00
 */
function parseArgNumber(str) {
  if (!str || str.trim() === '') return 0;
  // Quitar puntos de miles, reemplazar coma decimal por punto
  const cleaned = str.trim().replace(/\./g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

/**
 * Parsea una línea CSV respetando comillas.
 * Cada fila del CSV tiene el formato:
 *   "Header1","Header2",...,"Valor1","Valor2",...
 * donde los primeros 14 campos son los nombres de columna
 * y los siguientes 14 son los valores correspondientes.
 */
function parseCSVLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];

    if (ch === '"') {
      if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
        current += '"';
        i++; // saltar comilla escapada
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
  fields.push(current); // último campo

  return fields;
}

async function importCSV() {
  let connection;

  try {
    // ── Conectar a MySQL ──────────────────────────────────────
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT, 10) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'el_mercadito',
    });

    console.log('✔ Conectado a MySQL.');

    // ── Leer el CSV ───────────────────────────────────────────
    const csvPath = path.resolve(__dirname, '..', 'lista productos.csv');
    const raw = fs.readFileSync(csvPath, 'utf-8');
    const lines = raw.split(/\r?\n/).filter(l => l.trim() !== '');

    console.log(`📄 Archivo CSV leído: ${lines.length} líneas.`);

    // ── Parsear todas las filas ───────────────────────────────
    // Cada línea tiene 28 campos: 14 headers + 14 valores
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

      // Los valores están en las posiciones 14..27
      const row = {};
      for (let j = 0; j < HEADERS.length; j++) {
        row[HEADERS[j]] = fields[14 + j];
      }

      productos.push(row);
    }

    console.log(`📦 Productos parseados: ${productos.length}`);

    // ── Crear proveedores únicos ──────────────────────────────
    const proveedoresUnicos = [...new Set(
      productos.map(p => p.Proveedor.trim()).filter(p => p !== '')
    )];

    console.log(`🏭 Proveedores únicos encontrados: ${proveedoresUnicos.length}`);

    // Map: nombre proveedor → id en la base de datos
    const proveedorMap = new Map();

    for (const nombre of proveedoresUnicos) {
      // Verificar si ya existe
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

    // ── Insertar productos ────────────────────────────────────
    let insertados = 0;
    let duplicados = 0;
    let errores = 0;

    for (const prod of productos) {
      try {
        const codigoBarras = prod.Articulo.trim();
        const nombre = prod.Descripcion.trim();
        const costo = parseArgNumber(prod.Costo);
        const stock = parseArgNumber(prod.Stock);
        const stockMin = parseArgNumber(prod.Stock_Min);
        const margen = parseArgNumber(prod['%Lista1']);
        const proveedorNombre = prod.Proveedor.trim();
        const proveedorId = proveedorNombre ? (proveedorMap.get(proveedorNombre) || null) : null;

        // Calcular precio de venta: costo + margen%
        const precioVenta = costo > 0 && margen > 0
          ? Math.round(costo * (1 + margen / 100) * 100) / 100
          : costo;

        if (!nombre) {
          console.warn(`  ⚠ Producto sin nombre (código: ${codigoBarras}), se ignora.`);
          errores++;
          continue;
        }

        // Verificar si ya existe un producto con ese código de barras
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
            stockMin || 5,
            proveedorId,
          ]
        );

        insertados++;
      } catch (err) {
        console.error(`  ✖ Error insertando "${prod.Descripcion}": ${err.message}`);
        errores++;
      }
    }

    // ── Resumen ───────────────────────────────────────────────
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
