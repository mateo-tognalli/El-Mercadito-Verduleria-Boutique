// ============================================================
// src/renderer/js/pages/productos.js
// CRUD de Productos con barcode scanner, generador EAN-13,
// validaciones y paginación avanzada
// ============================================================

window.Pages = window.Pages || {};

window.Pages.productos = {
  proveedoresList: [],
  filtros: {},
  pagina: 1,
  limite: 10,
  _requestSeq: 0,
  _searchTimeout: null,
  _unsubscribeCluster: null,

  normalizarNombreProducto(valor) {
    const limpio = String(valor || '').replace(/\s+/g, ' ').trim();
    if (!limpio) return '';
    return limpio.charAt(0).toLocaleUpperCase('es-AR') + limpio.slice(1);
  },

  formatearProductoEnVivo(valor) {
    return String(valor || '')
      .replace(/^\s+/, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/^(\p{L})/u, (primeraLetra) => primeraLetra.toLocaleUpperCase('es-AR'));
  },

  bindNombreProductoInput(inputId) {
    const input = document.getElementById(inputId);
    if (!input) return;

    input.addEventListener('input', () => {
      const valorOriginal = input.value;
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const formateado = this.formatearProductoEnVivo(valorOriginal);

      if (valorOriginal !== formateado) {
        const diff = valorOriginal.length - formateado.length;
        input.value = formateado;
        if (start !== null && end !== null) {
          const newPos = Math.max(0, start - diff);
          input.setSelectionRange(newPos, newPos);
        }
      }
    });

    input.addEventListener('blur', () => {
      input.value = this.normalizarNombreProducto(input.value);
    });
  },

  bindNumeroDecimalNoNegativo(inputId, maxDecimals = 2) {
    const input = document.getElementById(inputId);
    if (!input) return;

    input.addEventListener('keydown', (e) => {
      if (['-', '+', 'e', 'E'].includes(e.key)) {
        e.preventDefault();
      }
    });

    input.addEventListener('paste', (e) => {
      e.preventDefault();
      const pegado = (e.clipboardData || window.clipboardData)?.getData('text') || '';
      const limpio = pegado
        .replace(',', '.')
        .replace(/[^0-9.]/g, '')
        .replace(/(\..*)\./g, '$1');
      if (!limpio) return;
      const num = parseFloat(limpio);
      if (Number.isFinite(num) && num >= 0) {
        const factor = Math.pow(10, maxDecimals);
        input.value = String(Math.round(num * factor) / factor);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
  },

  parseStockDecimal(val, fallback = 0) {
    if (val === '' || val === null || val === undefined) return fallback;
    const num = Number(String(val).replace(',', '.'));
    return Number.isFinite(num) ? Math.max(0, Math.round(num * 1000) / 1000) : fallback;
  },

  generarCodigoEAN13Interno() {
    let base12 = '200';
    for (let i = 0; i < 9; i++) {
      base12 += Math.floor(Math.random() * 10);
    }
    let suma = 0;
    for (let i = 0; i < 12; i++) {
      const digito = parseInt(base12[i], 10);
      suma += i % 2 === 0 ? digito : digito * 3;
    }
    const digitoVerificador = (10 - (suma % 10)) % 10;
    return base12 + String(digitoVerificador);
  },

  async generarCodigoUnico() {
    for (let intento = 0; intento < 8; intento++) {
      const candidato = this.generarCodigoEAN13Interno();
      try {
        const res = await window.api.productos.listar({ busqueda: candidato, limite: 10 });
        const lista = res?.items || res || [];
        const existe = lista.some((p) => (p.codigo_barras || '').trim() === candidato);
        if (!existe) return candidato;
      } catch {
        return candidato;
      }
    }
    return this.generarCodigoEAN13Interno();
  },

  render() {
    const isAdmin = App.isAdmin();

    return `
      <style>
        #productos-page {
          padding-bottom: 14px;
        }
        #productos-page .table-toolbar {
          padding: 11px 16px;
        }
        #productos-table th {
          padding: 9px 14px;
          font-size: 12px;
          vertical-align: middle;
        }
        #productos-table tbody td {
          padding: 8px 14px;
          font-size: 14px;
          vertical-align: middle;
        }
        #productos-table .table-actions .btn {
          padding: 3px 7px;
          min-height: 26px;
        }
        #productos-table .table-actions .btn svg {
          width: 17px;
          height: 17px;
        }
      </style>
      <div class="page-container" id="productos-page">
        <div class="page-header">
          <div class="page-header-left">
            <div class="page-header-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                <polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>
              </svg>
            </div>
            <div>
              <h1 class="page-title">Productos</h1>
              <p class="page-subtitle">Catálogo y stock</p>
            </div>
          </div>
          <div class="page-header-actions">
            <button class="btn btn-secondary" id="btn-filter-stock">
              ${App.icons.alertTriangle} Stock Crítico
            </button>
            ${isAdmin ? `
              <button class="btn btn-primary" id="btn-nuevo-producto">
                ${App.icons.plus} Nuevo Producto
              </button>
            ` : ''}
          </div>
        </div>

        <div class="table-container">
          <div class="table-toolbar">
            <div class="search-bar">
              <span class="search-icon">${App.icons.search}</span>
              <input type="text" id="search-productos" class="form-input barcode-target"
                     placeholder="Buscar por nombre o escanear código de barras...">
            </div>
          </div>
          <table id="productos-table" style="width:100%; table-layout:fixed; border-collapse:collapse;">
            <colgroup>
              <col style="width:${isAdmin ? '14%' : '15%'};">
              <col style="width:${isAdmin ? '26%' : '39%'};">
              <col style="width:${isAdmin ? '17%' : '23%'};">
              ${isAdmin ? '<col style="width:11%;">' : ''}
              <col style="width:${isAdmin ? '12%' : '13%'};">
              <col style="width:10%;">
              ${isAdmin ? '<col style="width:10%;">' : ''}
            </colgroup>
            <thead>
              <tr>
                <th style="text-align:left; vertical-align:middle;">Código</th>
                <th style="text-align:left; vertical-align:middle;">Producto</th>
                <th style="text-align:left; vertical-align:middle;">Proveedor</th>
                ${isAdmin ? '<th style="text-align:left; vertical-align:middle;">Costo</th>' : ''}
                <th style="text-align:left; vertical-align:middle;">Precio</th>
                <th style="text-align:left; vertical-align:middle;">Stock</th>
                ${isAdmin ? '<th style="text-align:left; vertical-align:middle;">Acciones</th>' : ''}
              </tr>
            </thead>
            <tbody id="productos-tbody">
              <tr><td colspan="${isAdmin ? 7 : 5}" class="table-empty"><p>Cargando...</p></td></tr>
            </tbody>
          </table>
          <div id="productos-pagination"></div>
        </div>
      </div>
    `;
  },

  async loadProveedores() {
    try {
      const provRes = await window.api.proveedores.listar({});
      this.proveedoresList = provRes.items || provRes || [];
    } catch {
      this.proveedoresList = [];
    }
  },

  async init() {
    const isAdmin = App.isAdmin();
    this.filtros = {};
    this.pagina = 1;
    this.limite = 10;

    await this.loadProveedores();
    await this.loadData();

    if (this._unsubscribeCluster) {
      this._unsubscribeCluster();
      this._unsubscribeCluster = null;
    }
    if (window.api?.cluster?.onDatosActualizados) {
      this._unsubscribeCluster = window.api.cluster.onDatosActualizados((entity) => {
        if (entity === 'proveedores' || entity === 'all') {
          this.loadProveedores();
        }
        if (['productos', 'compras', 'ventas', 'all'].includes(entity)) {
          this.loadData(null, false);
        }
      });
    }

    const searchInput = document.getElementById('search-productos');
    searchInput.addEventListener('input', (e) => {
      clearTimeout(this._searchTimeout);
      this._searchTimeout = setTimeout(() => {
        this.loadData({ ...this.filtros, busqueda: e.target.value }, true);
      }, 300);
    });

    if (typeof BarcodeScanner !== 'undefined') {
      BarcodeScanner.start((code) => {
        if (document.querySelector('.modal-overlay.visible')) return;
        searchInput.value = code;
        this.loadData({ ...this.filtros, busqueda: code }, true);
      });
    }

    if (isAdmin) {
      document.getElementById('btn-nuevo-producto')?.addEventListener('click', () => {
        this.openForm();
      });
    }

    this._filterStockCritico = false;
    document.getElementById('btn-filter-stock').addEventListener('click', (e) => {
      this._filterStockCritico = !this._filterStockCritico;
      e.currentTarget.classList.toggle('btn-primary', this._filterStockCritico);
      e.currentTarget.classList.toggle('btn-secondary', !this._filterStockCritico);
      this.loadData({ ...this.filtros, stock_critico: this._filterStockCritico }, true);
    });

    if (isAdmin) {
      document.getElementById('productos-tbody').addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const id = Number(btn.dataset.id);
        if (btn.dataset.action === 'edit') {
          this.openForm(id);
        } else if (btn.dataset.action === 'delete') {
          this.deleteProducto(id, btn.dataset.nombre || '');
        }
      });
    }
  },

  destroy() {
    clearTimeout(this._searchTimeout);
    this._requestSeq += 1;
    if (this._unsubscribeCluster) {
      this._unsubscribeCluster();
      this._unsubscribeCluster = null;
    }
    if (typeof BarcodeScanner !== 'undefined') {
      BarcodeScanner.stop();
    }
  },

  renderPagination(resultado) {
    const container = document.getElementById('productos-pagination');
    if (!container) return;

    const totalRegistros = Math.max(0, Number(resultado.total) || 0);
    const totalPaginas = Math.max(1, Number(resultado.totalPaginas) || 1);
    const paginaActual = Math.min(Math.max(1, Number(resultado.pagina) || this.pagina), totalPaginas);

    const esPrimera = paginaActual <= 1;
    const esUltima = paginaActual >= totalPaginas;

    container.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:8px; padding:8px 14px; border-top:1px solid #cbd5e1;">
        <label for="productos-page-size" style="font-size:13px; font-weight:600; color:var(--text-secondary); white-space:nowrap;">
          N° de páginas
        </label>
        <select id="productos-page-size" class="form-select"
                style="width:auto; min-width:66px; height:32px; padding:0 8px; font-size:13px;">
          ${[10, 15, 20, 25, 30, 50]
        .map((n) => `<option value="${n}" ${n === this.limite ? 'selected' : ''}>${n}</option>`)
        .join('')}
        </select>

        <button type="button" class="btn btn-secondary btn-sm" id="prod-pag-btn-primera" ${esPrimera ? 'disabled' : ''}
                style="height:32px; padding:0 10px; white-space:nowrap;">
          « Primera
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="prod-pag-btn-anterior" ${esPrimera ? 'disabled' : ''}
                style="height:32px; padding:0 12px; white-space:nowrap;">
          Anterior
        </button>

        <span style="font-size:13px; padding:0 6px; white-space:nowrap;">
          Página <strong>${paginaActual}</strong> de <strong>${totalPaginas}</strong>
          <span class="text-muted" style="font-size:12px;">(${totalRegistros} productos)</span>
        </span>

        <input type="number" id="prod-pag-ir-input" class="form-input no-spin" min="1" max="${totalPaginas}"
               placeholder="Pág." ${totalPaginas <= 1 ? 'disabled' : ''}
               style="width:68px; height:32px; padding:0 8px; font-size:13px; text-align:center;">

        <button type="button" class="btn btn-secondary btn-sm" id="prod-pag-btn-siguiente" ${esUltima ? 'disabled' : ''}
                style="height:32px; padding:0 12px; white-space:nowrap;">
          Siguiente
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="prod-pag-btn-ultima" ${esUltima ? 'disabled' : ''}
                style="height:32px; padding:0 10px; white-space:nowrap;">
          Última »
        </button>
      </div>
    `;

    document.getElementById('productos-page-size')?.addEventListener('change', (e) => {
      this.limite = Number(e.target.value) || 10;
      this.loadData(null, true);
    });

    document.getElementById('prod-pag-btn-primera')?.addEventListener('click', () => {
      if (this.pagina > 1) {
        this.pagina = 1;
        this.loadData();
      }
    });

    document.getElementById('prod-pag-btn-anterior')?.addEventListener('click', () => {
      if (this.pagina > 1) {
        this.pagina -= 1;
        this.loadData();
      }
    });

    document.getElementById('prod-pag-btn-siguiente')?.addEventListener('click', () => {
      if (this.pagina < totalPaginas) {
        this.pagina += 1;
        this.loadData();
      }
    });

    document.getElementById('prod-pag-btn-ultima')?.addEventListener('click', () => {
      if (this.pagina < totalPaginas) {
        this.pagina = totalPaginas;
        this.loadData();
      }
    });

    const pageInput = document.getElementById('prod-pag-ir-input');
    let ultimoInvalido = null;
    const irAPagina = () => {
      if (!pageInput || !pageInput.value.trim()) return;
      const num = parseInt(pageInput.value, 10);
      if (!Number.isFinite(num) || num < 1 || num > totalPaginas) {
        if (ultimoInvalido !== pageInput.value) {
          ultimoInvalido = pageInput.value;
          Toast.warning(`Ingresá un número de página entre 1 y ${totalPaginas}.`);
        }
        return;
      }
      ultimoInvalido = null;
      if (num !== this.pagina) {
        this.pagina = num;
        this.loadData();
      }
    };

    pageInput?.addEventListener('input', () => {
      ultimoInvalido = null;
    });
    pageInput?.addEventListener('keydown', (e) => {
      if (['-', '+', '.', ',', 'e', 'E'].includes(e.key)) {
        e.preventDefault();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        irAPagina();
      }
    });
    pageInput?.addEventListener('change', irAPagina);
  },

  async loadData(filtros = null, resetPagina = false) {
    if (filtros !== null) this.filtros = filtros;
    if (resetPagina) this.pagina = 1;

    const reqId = ++this._requestSeq;
    const isAdmin = App.isAdmin();
    const colCount = isAdmin ? 7 : 5;

    try {
      const resultado = await window.api.productos.listar({
        ...this.filtros,
        pagina: this.pagina,
        limite: this.limite,
      });
      if (reqId !== this._requestSeq) return;

      const totalPaginas = Math.max(1, Number(resultado.totalPaginas) || 1);
      if (this.pagina > totalPaginas) {
        this.pagina = totalPaginas;
        return this.loadData(null, false);
      }

      const productos = resultado.items || [];
      const tbody = document.getElementById('productos-tbody');
      if (!tbody) return;

      this.renderPagination(resultado);

      if (productos.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${colCount}" class="table-empty"><p>No se encontraron productos</p></td></tr>`;
        return;
      }

      tbody.innerHTML = productos.map((p) => {
        const stock = parseFloat(p.stock) || 0;
        const stockMin = parseFloat(p.stock_minimo) || 0;
        const nombreFormateado = this.normalizarNombreProducto(p.nombre);

        let stockBadgeStyle =
          'display:inline-flex; align-items:center; justify-content:center; padding:2px 10px; border-radius:8px; font-size:13px; font-weight:700; line-height:1.35; white-space:nowrap; ';
        if (stock <= 0) {
          stockBadgeStyle += 'background:rgba(220, 38, 38, 0.1); color:#dc2626; border:1px solid rgba(220, 38, 38, 0.28);';
        } else if (stock <= stockMin) {
          stockBadgeStyle += 'background:rgba(217, 119, 6, 0.11); color:#b45309; border:1px solid rgba(217, 119, 6, 0.3);';
        } else {
          stockBadgeStyle += 'background:rgba(22, 163, 74, 0.1); color:#15803d; border:1px solid rgba(22, 163, 74, 0.26);';
        }

        const codigoHtml = p.codigo_barras
          ? `<span class="font-bold" style="font-family:inherit; font-weight:700;">${App.escapeHtml(p.codigo_barras)}</span>`
          : '<span class="text-muted">—</span>';

        return `
          <tr>
            <td style="text-align:left; vertical-align:middle; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${codigoHtml}</td>
            <td class="font-bold" style="text-align:left; vertical-align:middle; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${App.escapeHtml(nombreFormateado)}">${App.escapeHtml(nombreFormateado)}</td>
            <td style="text-align:left; vertical-align:middle; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${p.proveedor_nombre ? App.escapeHtml(p.proveedor_nombre) : '<span class="text-muted">—</span>'}</td>
            ${isAdmin ? `<td style="text-align:left; vertical-align:middle; white-space:nowrap;">${App.formatCurrency(p.costo)}</td>` : ''}
            <td class="font-bold" style="text-align:left; vertical-align:middle; white-space:nowrap;">${App.formatCurrency(p.precio_venta)}</td>
            <td style="text-align:left; vertical-align:middle; white-space:nowrap;">
              <span style="${stockBadgeStyle}">${App.formatQty(stock)}</span>
            </td>
            ${isAdmin ? `
              <td style="text-align:left; vertical-align:middle; white-space:nowrap;">
                <div class="table-actions" style="display:inline-flex; align-items:center; justify-content:flex-start; gap:4px; margin:0;">
                  <button class="btn btn-ghost btn-sm" data-action="edit" data-id="${p.id}" title="Editar">
                    ${App.icons.edit}
                  </button>
                  <button class="btn btn-ghost btn-sm" data-action="delete" data-id="${p.id}" data-nombre="${App.escapeHtml(nombreFormateado)}" title="Eliminar">
                    ${App.icons.trash}
                  </button>
                </div>
              </td>
            ` : ''}
          </tr>
        `;
      }).join('');
    } catch (error) {
      if (reqId === this._requestSeq) {
        Toast.error('Error al cargar productos: ' + Toast.cleanMessage(error));
      }
    }
  },

  async openForm(id = null) {
    if (!App.isAdmin()) {
      Toast.warning('Solo los administradores pueden crear o editar productos.');
      return;
    }

    let data = {
      codigo_barras: '', nombre: '', costo: '', precio_venta: '',
      alicuota_iva: '21.00', stock: '', stock_minimo: '5', proveedor_id: '',
    };

    if (id) {
      try {
        data = await window.api.productos.obtener(id);
      } catch (error) {
        Toast.error('Error al cargar producto: ' + Toast.cleanMessage(error));
        return;
      }
    }

    const nombreInicial = this.normalizarNombreProducto(data.nombre || '');
    const proveedorOptions = this.proveedoresList.map((p) =>
      `<option value="${p.id}" ${p.id == data.proveedor_id ? 'selected' : ''}>${App.escapeHtml(p.razon_social)}</option>`
    ).join('');

    const currentIva = parseFloat(data.alicuota_iva ?? 21);
    const stockDecimal =
      data.stock !== '' && data.stock !== null && data.stock !== undefined
        ? this.parseStockDecimal(data.stock, 0)
        : '';
    const stockMinDecimal =
      data.stock_minimo !== '' && data.stock_minimo !== null && data.stock_minimo !== undefined
        ? this.parseStockDecimal(data.stock_minimo, 5)
        : 5;

    Modal.open({
      title: id ? 'Editar Producto' : 'Nuevo Producto',
      body: `
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Código de Barras / SKU</label>
            <div style="display:flex; gap:6px; align-items:center;">
              <input type="text" id="form-codigo" class="form-input" maxlength="50" value="${App.escapeHtml(data.codigo_barras || '')}" placeholder="Escanear o generar">
              <button type="button" id="btn-generar-codigo" class="btn btn-secondary btn-sm"
                      title="Generar código interno EAN-13 aleatorio (13 dígitos)"
                      style="flex-shrink:0; height:38px; padding:0 10px; display:inline-flex; align-items:center; justify-content:center;">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="23 4 23 10 17 10"/>
                  <polyline points="1 20 1 14 7 14"/>
                  <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
                </svg>
              </button>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Proveedor</label>
            <select id="form-proveedor" class="form-select">
              <option value="">Sin proveedor</option>
              ${proveedorOptions}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Nombre del Producto *</label>
          <input type="text" id="form-nombre" class="form-input" maxlength="150" value="${App.escapeHtml(nombreInicial)}" placeholder="Ej: Tomate redondo">
        </div>
        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label">Costo</label>
            <input type="number" id="form-costo" class="form-input no-spin" value="${data.costo ?? ''}" placeholder="0.00" step="0.01" min="0" max="999999999.99" inputmode="decimal">
          </div>
          <div class="form-group">
            <label class="form-label">Precio Venta (Final)</label>
            <input type="number" id="form-precio" class="form-input no-spin" value="${data.precio_venta ?? ''}" placeholder="0.00" step="0.01" min="0" max="999999999.99" inputmode="decimal">
          </div>
          <div class="form-group">
            <label class="form-label">Alícuota IVA</label>
            <select id="form-iva" class="form-select">
              <option value="21" ${currentIva === 21 ? 'selected' : ''}>21% (General)</option>
              <option value="10.5" ${currentIva === 10.5 ? 'selected' : ''}>10.5% (Canasta Básica)</option>
              <option value="0" ${currentIva === 0 ? 'selected' : ''}>0% (Exento)</option>
              <option value="27" ${currentIva === 27 ? 'selected' : ''}>27% (Servicios)</option>
            </select>
          </div>
        </div>
        <div id="form-margen-alerta" style="display:none; margin-bottom:12px; padding:8px 12px; border-radius:8px; font-size:12.5px; font-weight:600; background:rgba(217, 119, 6, 0.12); color:#b45309; border:1px solid rgba(217, 119, 6, 0.3);">
          ⚠️ Atención: El precio de venta es menor al costo del producto.
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Stock Actual (unidades o kg)</label>
            <input type="number" id="form-stock" class="form-input no-spin" value="${stockDecimal}" placeholder="0" step="any" min="0" max="9999999.999" inputmode="decimal">
          </div>
          <div class="form-group">
            <label class="form-label">Stock Mínimo (alerta)</label>
            <input type="number" id="form-stock-min" class="form-input no-spin" value="${stockMinDecimal}" placeholder="5" step="any" min="0" max="9999999.999" inputmode="decimal">
          </div>
        </div>
      `,
      saveText: id ? 'Actualizar' : 'Crear Producto',
      onSave: async () => {
        const rawCodigo = document.getElementById('form-codigo').value.replace(/\s+/g, '').trim();
        const rawNombreInput = document.getElementById('form-nombre').value;
        const nombreNormalizado = this.normalizarNombreProducto(rawNombreInput);
        const rawCosto = document.getElementById('form-costo').value.trim();
        const rawPrecio = document.getElementById('form-precio').value.trim();
        const rawStock = document.getElementById('form-stock').value.trim();
        const rawStockMin = document.getElementById('form-stock-min').value.trim();

        if (rawCodigo.length > 50) {
          Toast.warning('El código de barras no puede superar los 50 caracteres.');
          return;
        }

        if (!nombreNormalizado) {
          Toast.warning('El nombre del producto es obligatorio.');
          document.getElementById('form-nombre')?.focus();
          return;
        }

        if (nombreNormalizado.length < 2) {
          Toast.warning('El nombre del producto debe tener al menos 2 caracteres.');
          document.getElementById('form-nombre')?.focus();
          return;
        }

        if (nombreNormalizado.length > 150) {
          Toast.warning('El nombre del producto no puede superar los 150 caracteres.');
          document.getElementById('form-nombre')?.focus();
          return;
        }

        if (!/\p{L}/u.test(nombreNormalizado)) {
          Toast.warning('El nombre del producto debe contener al menos una letra.');
          document.getElementById('form-nombre')?.focus();
          return;
        }

        const costoNum = rawCosto === '' ? 0 : Number(rawCosto.replace(',', '.'));
        const precioNum = rawPrecio === '' ? 0 : Number(rawPrecio.replace(',', '.'));

        if (!Number.isFinite(costoNum) || costoNum < 0 || costoNum > 999999999.99) {
          Toast.warning('El costo debe ser un número válido mayor o igual a 0.');
          document.getElementById('form-costo')?.focus();
          return;
        }

        if (!Number.isFinite(precioNum) || precioNum < 0 || precioNum > 999999999.99) {
          Toast.warning('El precio de venta debe ser un número válido mayor o igual a 0.');
          document.getElementById('form-precio')?.focus();
          return;
        }

        const stockNum = rawStock === '' ? 0 : Number(rawStock.replace(',', '.'));
        const stockMinNum = rawStockMin === '' ? 0 : Number(rawStockMin.replace(',', '.'));

        if (!Number.isFinite(stockNum) || stockNum < 0 || stockNum > 9999999.999) {
          Toast.warning('El stock actual debe ser un número válido mayor o igual a 0.');
          document.getElementById('form-stock')?.focus();
          return;
        }

        if (!Number.isFinite(stockMinNum) || stockMinNum < 0 || stockMinNum > 9999999.999) {
          Toast.warning('El stock mínimo debe ser un número válido mayor o igual a 0.');
          document.getElementById('form-stock-min')?.focus();
          return;
        }

        const alicuotaVal = Number(document.getElementById('form-iva').value);
        if (![0, 2.5, 5, 10.5, 21, 27].includes(alicuotaVal)) {
          Toast.warning('Seleccioná una alícuota de IVA válida.');
          return;
        }

        const formData = {
          codigo_barras: rawCodigo,
          nombre: nombreNormalizado,
          costo: String(Math.round(costoNum * 100) / 100),
          precio_venta: String(Math.round(precioNum * 100) / 100),
          alicuota_iva: String(alicuotaVal),
          stock: String(this.parseStockDecimal(stockNum, 0)),
          stock_minimo: String(this.parseStockDecimal(stockMinNum, 0)),
          proveedor_id: document.getElementById('form-proveedor').value || null,
        };

        Modal.setLoading(true);
        try {
          if (id) {
            await window.api.productos.actualizar({ id, ...formData });
            Toast.success('Producto actualizado correctamente.');
          } else {
            await window.api.productos.crear(formData);
            Toast.success('Producto creado correctamente.');
          }
          Modal.close();
          this.loadData();
        } catch (error) {
          Toast.error(Toast.cleanMessage(error));
          Modal.setLoading(false);
        }
      },
      onOpen: () => {
        this.bindNombreProductoInput('form-nombre');
        this.bindNumeroDecimalNoNegativo('form-costo', 2);
        this.bindNumeroDecimalNoNegativo('form-precio', 2);
        this.bindNumeroDecimalNoNegativo('form-stock', 3);
        this.bindNumeroDecimalNoNegativo('form-stock-min', 3);

        const costoInput = document.getElementById('form-costo');
        const precioInput = document.getElementById('form-precio');
        const alertaEl = document.getElementById('form-margen-alerta');

        const checkMargen = () => {
          const c = parseFloat(costoInput?.value) || 0;
          const p = parseFloat(precioInput?.value) || 0;
          if (alertaEl) {
            alertaEl.style.display = (c > 0 && p > 0 && p < c) ? 'block' : 'none';
          }
        };

        costoInput?.addEventListener('input', checkMargen);
        precioInput?.addEventListener('input', checkMargen);
        checkMargen();

        const codeInput = document.getElementById('form-codigo');
        const genBtn = document.getElementById('btn-generar-codigo');

        genBtn?.addEventListener('click', async () => {
          genBtn.disabled = true;
          try {
            const nuevoCodigo = await this.generarCodigoUnico();
            if (codeInput) {
              codeInput.value = nuevoCodigo;
            }
            const nombreInput = document.getElementById('form-nombre');
            if (nombreInput && !nombreInput.value.trim()) {
              nombreInput.focus();
            }
          } finally {
            genBtn.disabled = false;
          }
        });

        codeInput?.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            document.getElementById('form-nombre')?.focus();
          }
        });

        codeInput?.focus();
      },
    });
  },

  deleteProducto(id, nombre) {
    if (!App.isAdmin()) return;
    Modal.confirm(
      'Eliminar Producto',
      `¿Estás seguro de eliminar <strong>${App.escapeHtml(nombre)}</strong>?`,
      async () => {
        try {
          await window.api.productos.eliminar(id);
          Toast.success('Producto eliminado.');
          this.loadData();
        } catch (error) {
          Toast.error(Toast.cleanMessage(error));
        }
      },
      'Eliminar'
    );
  },
};