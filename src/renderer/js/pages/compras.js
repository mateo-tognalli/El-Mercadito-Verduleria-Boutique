// ============================================================
// src/renderer/js/pages/compras.js
// Registro e historial de compras (selección múltiple, lector de barras y paginación)
// ============================================================

window.Pages = window.Pages || {};

window.Pages.compras = {
  items: [],
  proveedoresList: [],
  productosList: [],
  selectedProductIds: new Set(),
  soloProveedorSeleccionado: false,
  uuidOperacionActual: null,
  filtrosHistorial: {},
  pagina: 1,
  limite: 5,
  _requestSeq: 0,
  _unsubscribeCluster: null,
  _onDocumentClick: null,

  redondearMoneda(valor) {
    const num = Number(valor) || 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
  },

  normalizarTexto(valor) {
    return String(valor || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  },

  buscarProductoPorCodigo(rawCode) {
    const code = String(rawCode || '').trim().toLowerCase();
    if (!code) return null;

    let prod = this.productosList.find(
      (p) => (p.codigo_barras || '').trim().toLowerCase() === code
    );
    if (prod) return prod;

    if (/^\d{12,13}$/.test(code)) {
      const sinCeroInicial = code.replace(/^0+/, '');
      prod = this.productosList.find((p) => {
        const dbCode = (p.codigo_barras || '').trim();
        return /^\d{12,13}$/.test(dbCode) && dbCode.replace(/^0+/, '') === sinCeroInicial;
      });
    }
    return prod || null;
  },

  render() {
    return `
      <style>
        #compras-card-nueva {
          overflow: visible;
        }
        #compras-page .compras-picker-box {
          position: relative;
          border: 1px solid var(--border-light);
          border-radius: var(--radius-md);
          padding: 16px;
          margin-bottom: 20px;
          background: var(--bg);
        }
        #compras-page .compras-picker-search-wrap {
          position: relative;
          width: 100%;
        }
        #compras-page .compras-picker-search-wrap .search-icon {
          position: absolute;
          left: 14px;
          top: 50%;
          transform: translateY(-50%);
          color: var(--text-muted);
          pointer-events: none;
          display: flex;
        }
        #compras-page .compras-picker-search-wrap .search-icon svg {
          width: 16px;
          height: 16px;
        }
        #compras-page .compras-picker-search-wrap .form-input {
          padding-left: 40px;
          height: 42px;
          width: 100%;
        }
        #compras-page .compras-multiselect-dropdown {
          position: absolute;
          left: 16px;
          right: 16px;
          top: calc(100% - 6px);
          z-index: 80;
          background: var(--surface);
          border: 1.5px solid var(--primary);
          border-radius: var(--radius-md);
          box-shadow: var(--shadow-xl);
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }
        #compras-page .compras-multiselect-dropdown.hidden {
          display: none;
        }
        #compras-page .compras-dropdown-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
          padding: 10px 14px;
          background: var(--bg);
          border-bottom: 1px solid var(--border-light);
          font-size: 12.5px;
          flex-shrink: 0;
        }
        #compras-page .compras-chk-label {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          cursor: pointer;
          font-weight: 600;
          color: var(--text-secondary);
          user-select: none;
          padding: 3px 4px;
        }
        #compras-page .compras-chk-label:hover {
          color: var(--text);
        }
        #compras-page .compras-chk-label.hidden {
          display: none;
        }
        #compras-page .compras-chk-label input[type="checkbox"] {
          width: 15px;
          height: 15px;
          accent-color: var(--primary);
          cursor: pointer;
          margin: 0;
        }
        #compras-page .compras-dropdown-list {
          max-height: 330px;
          overflow-y: auto;
        }
        #compras-page .compras-dropdown-item {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 14px;
          border-bottom: 1px solid var(--border-light);
          cursor: pointer;
          transition: background var(--transition-fast);
          user-select: none;
        }
        #compras-page .compras-dropdown-item:last-child {
          border-bottom: none;
        }
        #compras-page .compras-dropdown-item:hover,
        #compras-page .compras-dropdown-item.is-selected {
          background: var(--primary-50);
        }
        #compras-page .compras-dropdown-checkbox {
          width: 17px;
          height: 17px;
          accent-color: var(--primary);
          pointer-events: none;
          flex-shrink: 0;
        }
        #compras-page .compras-dropdown-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
          padding: 10px 14px;
          background: var(--bg);
          border-top: 1px solid var(--border-light);
          flex-shrink: 0;
        }
        #compras-items-table th,
        #compras-historial-table th {
          padding: 10px 14px;
          vertical-align: middle;
        }
        #compras-items-table tbody td,
        #compras-historial-table tbody td {
          padding: 8px 14px;
          vertical-align: middle;
        }
        #compras-items-table .compra-inline-input {
          width: 115px;
          height: 34px;
          padding: 4px 10px;
          text-align: right;
          font-size: 13.5px;
          font-weight: 600;
          margin-left: auto;
        }
      </style>

      <div class="page-container" id="compras-page">
        <div class="page-header">
          <div class="page-header-left">
            <div class="page-header-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="8 17 12 21 16 17"/><line x1="12" y1="12" x2="12" y2="21"/>
                <path d="M20.88 18.09A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.29"/>
              </svg>
            </div>
            <div>
              <h1 class="page-title">Compras</h1>
              <p class="page-subtitle">Registrar ingreso de mercadería y consultar historial</p>
            </div>
          </div>
        </div>

        <!-- Nueva Compra -->
        <div class="card mb-3" id="compras-card-nueva">
          <div class="card-header">
            <span class="card-title">Nueva Compra</span>
            <button type="button" class="btn btn-ghost btn-sm hidden" id="btn-vaciar-compra" style="color:var(--danger);">
              ${App.icons.trash} Vaciar lista
            </button>
          </div>
          <div class="card-body">
            <div class="form-row">
              <div class="form-group">
                <label class="form-label" for="compra-proveedor">Proveedor *</label>
                <select id="compra-proveedor" class="form-select">
                  <option value="">Seleccionar proveedor</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label" for="compra-obs">Observaciones</label>
                <input type="text" id="compra-obs" class="form-input" placeholder="Nota opcional (ej: Remito #1234)">
              </div>
            </div>

            <!-- Buscador y selector múltiple de productos -->
            <div class="compras-picker-box" id="compras-picker-container">
              <div class="form-label" style="margin-bottom:10px;">
                Agregar Productos (Selección múltiple o escaneo de código de barras)
              </div>
              <div class="compras-picker-search-wrap">
                <span class="search-icon">${App.icons.search}</span>
                <input type="text" id="compra-prod-search" class="form-input barcode-target"
                       placeholder="Hacé clic o buscá por nombre o código para seleccionar varios productos..."
                       autocomplete="off">
              </div>

              <!-- Panel desplegable multiselección -->
              <div class="compras-multiselect-dropdown hidden" id="compra-prod-dropdown">
                <div class="compras-dropdown-header">
                  <div style="display:flex; align-items:center; gap:16px; flex-wrap:wrap;">
                    <label id="wrap-filtro-prov-picker" class="compras-chk-label hidden">
                      <input type="checkbox" id="chk-solo-proveedor">
                      Solo del proveedor elegido
                    </label>
                    <label class="compras-chk-label">
                      <input type="checkbox" id="chk-marcar-todos">
                      Marcar todos
                    </label>
                    <button type="button" class="btn btn-ghost btn-sm" id="btn-prod-select-clear" style="padding:4px 8px;">
                      Limpiar selección
                    </button>
                  </div>
                  <span class="text-muted" id="compra-prod-disponibles-info"></span>
                </div>

                <div class="compras-dropdown-list" id="compra-prod-list"></div>

                <div class="compras-dropdown-footer">
                  <span style="font-size:13px; font-weight:600;" id="compra-prod-selected-count">
                    0 productos seleccionados
                  </span>
                  <div style="display:flex; align-items:center; gap:8px;">
                    <button type="button" class="btn btn-secondary btn-sm" id="btn-prod-dropdown-cerrar" style="height:34px;">
                      Cerrar
                    </button>
                    <button type="button" class="btn btn-primary btn-sm" id="btn-prod-add-selected" style="height:34px;" disabled>
                      ${App.icons.plus} Agregar seleccionados
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Tabla de ítems -->
            <table id="compras-items-table">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th class="text-right" style="width:145px;">Cantidad</th>
                  <th class="text-right" style="width:165px;">Costo Unit.</th>
                  <th class="text-right" style="width:140px;">Subtotal</th>
                  <th class="text-right" style="width:68px;">Quitar</th>
                </tr>
              </thead>
              <tbody id="compra-items-tbody">
                <tr><td colspan="5" class="table-empty"><p>Buscá y seleccioná uno o varios productos para armar la compra</p></td></tr>
              </tbody>
              <tfoot>
                <tr style="background:var(--primary-50);">
                  <td colspan="3" class="text-right font-bold" style="font-size:15px;">TOTAL COMPRA:</td>
                  <td class="text-right font-bold text-primary" style="font-size:18px; white-space:nowrap;" id="compra-total">$ 0,00</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>

            <div style="margin-top:20px; display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
              <span class="text-muted" style="font-size:12.5px;" id="compra-resumen-items">
                Sin productos cargados
              </span>
              <button type="button" class="btn btn-primary btn-lg" id="btn-registrar-compra" disabled>
                Registrar Compra
              </button>
            </div>
          </div>
        </div>

        <!-- Historial de Compras -->
        <div class="table-container">
          <div class="table-toolbar" style="padding:14px 16px; flex-wrap:wrap; gap:12px;">
            <div class="card-title">Historial de Compras</div>
            <div class="filter-bar" style="display:flex; align-items:flex-end; flex-wrap:wrap; gap:10px;">
              <div style="display:flex; flex-direction:column; gap:4px; min-width:190px;">
                <label for="filtro-compra-proveedor" style="font-size:11.5px; font-weight:600; color:var(--text-secondary);">
                  Proveedor
                </label>
                <select id="filtro-compra-proveedor" class="form-select" style="max-width:none; height:36px;">
                  <option value="">Todos los proveedores</option>
                </select>
              </div>
              <div style="display:flex; flex-direction:column; gap:4px; min-width:145px;">
                <label for="filtro-compra-desde" style="font-size:11.5px; font-weight:600; color:var(--text-secondary);">
                  Fecha desde
                </label>
                <input type="date" id="filtro-compra-desde" class="form-input" style="max-width:none; height:36px;">
              </div>
              <div style="display:flex; flex-direction:column; gap:4px; min-width:145px;">
                <label for="filtro-compra-hasta" style="font-size:11.5px; font-weight:600; color:var(--text-secondary);">
                  Fecha hasta
                </label>
                <input type="date" id="filtro-compra-hasta" class="form-input" style="max-width:none; height:36px;">
              </div>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-limpiar-filtros-compras"
                      style="height:36px; padding:0 14px; display:inline-flex; align-items:center; gap:6px;">
                ${App.icons.x} Limpiar
              </button>
            </div>
          </div>

          <table id="compras-historial-table">
            <thead>
              <tr>
                <th style="width:72px;">N°</th>
                <th>Fecha</th>
                <th>Terminal</th>
                <th>Proveedor</th>
                <th>Observaciones</th>
                <th class="text-right">Total</th>
                <th class="text-right" style="width:84px;">Detalle</th>
              </tr>
            </thead>
            <tbody id="compras-historial-tbody">
              <tr><td colspan="7" class="table-empty"><p>Cargando historial...</p></td></tr>
            </tbody>
          </table>

          <div id="compras-pagination"></div>
        </div>
      </div>
    `;
  },

  async init() {
    this.items = [];
    this.selectedProductIds = new Set();
    this.soloProveedorSeleccionado = false;
    this.filtrosHistorial = {};
    this.pagina = 1;
    this.limite = 5;
    this.uuidOperacionActual = crypto.randomUUID();

    await this.loadData();

    if (this._unsubscribeCluster) {
      this._unsubscribeCluster();
      this._unsubscribeCluster = null;
    }
    if (window.api?.cluster?.onDatosActualizados) {
      this._unsubscribeCluster = window.api.cluster.onDatosActualizados((entity) => {
        if (['compras', 'productos', 'proveedores', 'all'].includes(entity)) {
          this.loadData(false);
        }
      });
    }

    if (typeof BarcodeScanner !== 'undefined') {
      BarcodeScanner.start((code) => {
        if (document.querySelector('.modal-overlay.visible')) return;
        const prod = this.buscarProductoPorCodigo(code);
        if (prod) {
          this.addSingleProductFromScanner(prod);
        } else {
          Toast.warning(`Producto con código "${code}" no encontrado.`);
        }
      });
    }

    const searchInput = document.getElementById('compra-prod-search');
    const dropdown = document.getElementById('compra-prod-dropdown');
    const provSelect = document.getElementById('compra-proveedor');

    provSelect?.addEventListener('change', () => {
      const wrapFiltro = document.getElementById('wrap-filtro-prov-picker');
      const chkProv = document.getElementById('chk-solo-proveedor');
      if (provSelect.value) {
        wrapFiltro?.classList.remove('hidden');
      } else {
        wrapFiltro?.classList.add('hidden');
        this.soloProveedorSeleccionado = false;
        if (chkProv) chkProv.checked = false;
      }
      if (!dropdown?.classList.contains('hidden')) {
        this.renderProductDropdownList();
      }
    });

    searchInput?.addEventListener('focus', () => {
      this.openProductDropdown(true);
    });

    searchInput?.addEventListener('click', () => {
      this.openProductDropdown(true);
    });

    searchInput?.addEventListener('input', () => {
      this.openProductDropdown(false);
    });

    searchInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeProductDropdown();
      } else if (e.key === 'Enter' && this.selectedProductIds.size > 0) {
        e.preventDefault();
        this.addSelectedProducts();
      }
    });

    dropdown?.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    document.getElementById('chk-solo-proveedor')?.addEventListener('change', (e) => {
      this.soloProveedorSeleccionado = Boolean(e.target.checked);
      this.renderProductDropdownList();
    });

    document.getElementById('chk-marcar-todos')?.addEventListener('change', (e) => {
      const marcar = Boolean(e.target.checked);
      const filtrados = this.getFilteredProducts();
      if (marcar) {
        filtrados.forEach((p) => this.selectedProductIds.add(Number(p.id)));
      } else {
        filtrados.forEach((p) => this.selectedProductIds.delete(Number(p.id)));
      }
      this.renderProductDropdownList();
    });

    document.getElementById('btn-prod-select-clear')?.addEventListener('click', () => {
      this.selectedProductIds.clear();
      this.renderProductDropdownList();
    });

    document.getElementById('btn-prod-dropdown-cerrar')?.addEventListener('click', () => {
      this.closeProductDropdown();
    });

    document.getElementById('btn-prod-add-selected')?.addEventListener('click', () => {
      this.addSelectedProducts();
    });

    document.getElementById('compra-prod-list')?.addEventListener('click', (e) => {
      const row = e.target.closest('.compras-dropdown-item[data-prod-id]');
      if (!row) return;
      const prodId = Number(row.dataset.prodId);
      this.toggleProductSelection(prodId, row);
    });

    this._onDocumentClick = (e) => {
      const picker = document.getElementById('compras-picker-container');
      const dd = document.getElementById('compra-prod-dropdown');
      if (!picker || !dd || dd.classList.contains('hidden')) return;
      if (!e.target.isConnected) return;
      if (!picker.contains(e.target)) {
        this.closeProductDropdown();
      }
    };
    document.addEventListener('click', this._onDocumentClick);

    const itemsTbody = document.getElementById('compra-items-tbody');

    itemsTbody?.addEventListener('input', (e) => {
      const target = e.target;
      const idx = Number(target.dataset.index);
      if (!Number.isInteger(idx) || !this.items[idx]) return;

      if (target.classList.contains('compra-item-cant')) {
        const val = parseFloat(String(target.value).replace(',', '.'));
        this.items[idx].cantidad = Number.isFinite(val) && val > 0 ? Math.round(val * 1000) / 1000 : 0;
        this.recalcularTotalesEnVivo(idx);
      } else if (target.classList.contains('compra-item-costo')) {
        const val = parseFloat(String(target.value).replace(',', '.'));
        this.items[idx].costo_unitario = Number.isFinite(val) && val >= 0 ? this.redondearMoneda(val) : 0;
        this.recalcularTotalesEnVivo(idx);
      }
    });

    itemsTbody?.addEventListener('keydown', (e) => {
      if (['-', '+', 'e', 'E'].includes(e.key)) {
        e.preventDefault();
      }
    });

    itemsTbody?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-remove-index]');
      if (!btn) return;
      this.removeItem(Number(btn.dataset.removeIndex));
    });

    document.getElementById('btn-vaciar-compra')?.addEventListener('click', () => {
      this.clearItems();
    });

    document.getElementById('btn-registrar-compra')?.addEventListener('click', () => {
      this.registrarCompra();
    });

    const filtroProv = document.getElementById('filtro-compra-proveedor');
    const filtroDesde = document.getElementById('filtro-compra-desde');
    const filtroHasta = document.getElementById('filtro-compra-hasta');

    const aplicarFiltros = () => {
      if (filtroDesde?.value && filtroHasta?.value && filtroDesde.value > filtroHasta.value) {
        filtroHasta.value = filtroDesde.value;
      }
      this.filtrosHistorial = {
        proveedor_id: filtroProv?.value || '',
        fecha_desde: filtroDesde?.value || '',
        fecha_hasta: filtroHasta?.value || '',
      };
      this.pagina = 1;
      this.loadHistorial();
    };

    filtroProv?.addEventListener('change', aplicarFiltros);
    filtroDesde?.addEventListener('change', aplicarFiltros);
    filtroHasta?.addEventListener('change', aplicarFiltros);

    document.getElementById('btn-limpiar-filtros-compras')?.addEventListener('click', () => {
      if (filtroProv) filtroProv.value = '';
      if (filtroDesde) filtroDesde.value = '';
      if (filtroHasta) filtroHasta.value = '';
      aplicarFiltros();
    });

    document.getElementById('compras-historial-tbody')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-detalle-id]');
      if (!btn) return;
      this.verDetalle(Number(btn.dataset.detalleId));
    });
  },

  destroy() {
    this._requestSeq += 1;
    if (this._unsubscribeCluster) {
      this._unsubscribeCluster();
      this._unsubscribeCluster = null;
    }
    if (this._onDocumentClick) {
      document.removeEventListener('click', this._onDocumentClick);
      this._onDocumentClick = null;
    }
    if (typeof BarcodeScanner !== 'undefined') {
      BarcodeScanner.stop();
    }
  },

  async loadData(reloadHistorial = true) {
    try {
      const [provRes, prodRes] = await Promise.all([
        window.api.proveedores.listar({}),
        window.api.productos.listar({}),
      ]);

      this.proveedoresList = provRes.items || provRes || [];
      this.productosList = prodRes.items || prodRes || [];

      const provSelect = document.getElementById('compra-proveedor');
      if (provSelect) {
        const prevProv = provSelect.value;
        provSelect.innerHTML = '<option value="">Seleccionar proveedor</option>' +
          this.proveedoresList
            .map((p) => `<option value="${p.id}" ${String(p.id) === prevProv ? 'selected' : ''}>${App.escapeHtml(p.razon_social)}</option>`)
            .join('');
      }

      const filtroProvSelect = document.getElementById('filtro-compra-proveedor');
      if (filtroProvSelect) {
        const prevFiltroProv = filtroProvSelect.value;
        filtroProvSelect.innerHTML = '<option value="">Todos los proveedores</option>' +
          this.proveedoresList
            .map((p) => `<option value="${p.id}" ${String(p.id) === prevFiltroProv ? 'selected' : ''}>${App.escapeHtml(p.razon_social)}</option>`)
            .join('');
      }

      if (!document.getElementById('compra-prod-dropdown')?.classList.contains('hidden')) {
        this.renderProductDropdownList();
      }

      if (reloadHistorial) {
        await this.loadHistorial();
      }
    } catch (e) {
      Toast.error('Error al cargar datos: ' + Toast.cleanMessage(e));
    }
  },

  getFilteredProducts() {
    const query = this.normalizarTexto(document.getElementById('compra-prod-search')?.value || '');
    const provId = Number(document.getElementById('compra-proveedor')?.value || 0);

    return this.productosList.filter((p) => {
      if (this.soloProveedorSeleccionado && provId > 0 && Number(p.proveedor_id) !== provId) {
        return false;
      }
      if (!query) return true;
      const nombre = this.normalizarTexto(p.nombre);
      const codigo = this.normalizarTexto(p.codigo_barras);
      return nombre.includes(query) || codigo.includes(query);
    });
  },

  scrollDropdownIntoView() {
    const dropdown = document.getElementById('compra-prod-dropdown');
    const mainContent = document.getElementById('main-content');
    if (!dropdown || dropdown.classList.contains('hidden') || !mainContent) return;

    requestAnimationFrame(() => {
      const ddRect = dropdown.getBoundingClientRect();
      const mainRect = mainContent.getBoundingClientRect();
      const margenInferior = 24;
      const overflowBottom = ddRect.bottom - (mainRect.bottom - margenInferior);

      if (overflowBottom > 0) {
        const pickerBox = document.getElementById('compras-picker-container');
        const maxScrollUp = pickerBox
          ? Math.max(0, pickerBox.getBoundingClientRect().top - mainRect.top - 16)
          : overflowBottom;
        const delta = Math.min(overflowBottom, maxScrollUp);
        if (delta > 0) {
          mainContent.scrollBy({ top: delta, behavior: 'smooth' });
        }
      }
    });
  },

  openProductDropdown(shouldScroll = false) {
    const dropdown = document.getElementById('compra-prod-dropdown');
    if (!dropdown) return;
    const wasHidden = dropdown.classList.contains('hidden');
    dropdown.classList.remove('hidden');
    this.renderProductDropdownList();
    if (wasHidden || shouldScroll) {
      this.scrollDropdownIntoView();
    }
  },

  closeProductDropdown() {
    const dropdown = document.getElementById('compra-prod-dropdown');
    if (!dropdown) return;
    dropdown.classList.add('hidden');
  },

  updateDropdownSelectionUI(filtrados = null) {
    const countEl = document.getElementById('compra-prod-selected-count');
    const addBtn = document.getElementById('btn-prod-add-selected');
    const chkTodos = document.getElementById('chk-marcar-todos');
    const totalSel = this.selectedProductIds.size;

    if (countEl) {
      countEl.textContent = totalSel === 1
        ? '1 producto seleccionado'
        : `${totalSel} productos seleccionados`;
    }
    if (addBtn) {
      addBtn.disabled = totalSel === 0;
      addBtn.innerHTML = totalSel > 0
        ? `${App.icons.plus} Agregar seleccionados (${totalSel})`
        : `${App.icons.plus} Agregar seleccionados`;
    }
    if (chkTodos) {
      const visibles = filtrados || this.getFilteredProducts();
      if (visibles.length === 0) {
        chkTodos.checked = false;
        chkTodos.indeterminate = false;
        chkTodos.disabled = true;
      } else {
        chkTodos.disabled = false;
        const marcadosVisibles = visibles.filter((p) => this.selectedProductIds.has(Number(p.id))).length;
        chkTodos.checked = marcadosVisibles === visibles.length;
        chkTodos.indeterminate = marcadosVisibles > 0 && marcadosVisibles < visibles.length;
      }
    }
  },

  renderProductDropdownList() {
    const listEl = document.getElementById('compra-prod-list');
    const infoEl = document.getElementById('compra-prod-disponibles-info');
    if (!listEl) return;

    const filtrados = this.getFilteredProducts();
    if (infoEl) {
      infoEl.textContent = `${filtrados.length} de ${this.productosList.length} productos`;
    }
    this.updateDropdownSelectionUI(filtrados);

    if (filtrados.length === 0) {
      listEl.innerHTML = `
        <div style="padding:28px 16px; text-align:center; color:var(--text-muted); font-size:13px;">
          No se encontraron productos que coincidan con la búsqueda.
        </div>
      `;
      return;
    }

    const enListaMap = new Map(this.items.map((it) => [Number(it.producto_id), it.cantidad]));

    listEl.innerHTML = filtrados.map((p) => {
      const id = Number(p.id);
      const checked = this.selectedProductIds.has(id);
      const cantEnCompra = enListaMap.get(id);
      const stockActual = parseFloat(p.stock) || 0;

      return `
        <div class="compras-dropdown-item ${checked ? 'is-selected' : ''}" data-prod-id="${id}">
          <input type="checkbox" class="compras-dropdown-checkbox" ${checked ? 'checked' : ''} tabindex="-1">
          <div style="flex:1; min-width:0;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span class="font-bold" style="font-size:13.5px;">${App.escapeHtml(p.nombre)}</span>
              ${cantEnCompra ? `<span class="badge badge-primary" style="font-size:10.5px;">En compra: ${App.formatQty(cantEnCompra)}</span>` : ''}
            </div>
            <div class="text-muted" style="font-size:11.5px; margin-top:2px;">
              ${p.codigo_barras ? `Cód: ${App.escapeHtml(p.codigo_barras)} • ` : ''}Stock actual: <strong>${App.formatQty(stockActual)}</strong>
            </div>
          </div>
          <div style="text-align:right; flex-shrink:0;">
            <div style="font-size:11px; color:var(--text-muted);">Últ. costo</div>
            <div class="font-bold" style="font-size:13px; color:var(--primary);">${App.formatCurrency(p.costo || 0)}</div>
          </div>
        </div>
      `;
    }).join('');
  },

  toggleProductSelection(prodId, rowEl = null) {
    const isNowSelected = !this.selectedProductIds.has(prodId);
    if (isNowSelected) {
      this.selectedProductIds.add(prodId);
    } else {
      this.selectedProductIds.delete(prodId);
    }

    if (rowEl) {
      rowEl.classList.toggle('is-selected', isNowSelected);
      const cb = rowEl.querySelector('.compras-dropdown-checkbox');
      if (cb) cb.checked = isNowSelected;
      this.updateDropdownSelectionUI();
    } else {
      this.renderProductDropdownList();
    }
  },

  addSelectedProducts() {
    if (this.selectedProductIds.size === 0) return;

    let agregados = 0;
    let firstNewIndex = -1;

    this.selectedProductIds.forEach((prodId) => {
      const producto = this.productosList.find((p) => Number(p.id) === prodId);
      if (!producto) return;

      const existingIdx = this.items.findIndex((i) => Number(i.producto_id) === prodId);
      if (existingIdx !== -1) {
        this.items[existingIdx].cantidad = Math.round((this.items[existingIdx].cantidad + 1) * 1000) / 1000;
        if (firstNewIndex === -1) firstNewIndex = existingIdx;
      } else {
        const costoBase = this.redondearMoneda(parseFloat(producto.costo) || 0);
        this.items.push({
          producto_id: prodId,
          nombre: producto.nombre,
          codigo_barras: producto.codigo_barras || '',
          stock_actual: parseFloat(producto.stock) || 0,
          costo_anterior: costoBase,
          cantidad: 1,
          costo_unitario: costoBase,
        });
        if (firstNewIndex === -1) firstNewIndex = this.items.length - 1;
      }
      agregados += 1;
    });

    this.selectedProductIds.clear();
    const searchInput = document.getElementById('compra-prod-search');
    if (searchInput) searchInput.value = '';
    this.closeProductDropdown();
    this.renderItems();

    if (agregados > 0) {
      Toast.success(agregados === 1 ? '1 producto agregado a la compra.' : `${agregados} productos agregados a la compra.`);
      if (firstNewIndex >= 0) {
        const firstInput = document.querySelector(`#compra-items-tbody .compra-item-cant[data-index="${firstNewIndex}"]`);
        firstInput?.focus();
        firstInput?.select();
      }
    }
  },

  addSingleProductFromScanner(producto) {
    const prodId = Number(producto.id);
    const existing = this.items.find((i) => Number(i.producto_id) === prodId);
    if (existing) {
      existing.cantidad = Math.round((existing.cantidad + 1) * 1000) / 1000;
    } else {
      const costoBase = this.redondearMoneda(parseFloat(producto.costo) || 0);
      this.items.push({
        producto_id: prodId,
        nombre: producto.nombre,
        codigo_barras: producto.codigo_barras || '',
        stock_actual: parseFloat(producto.stock) || 0,
        costo_anterior: costoBase,
        cantidad: 1,
        costo_unitario: costoBase,
      });
    }
    this.renderItems();
    if (!document.getElementById('compra-prod-dropdown')?.classList.contains('hidden')) {
      this.renderProductDropdownList();
    }
    Toast.info(`+1 ${producto.nombre} agregado`);
  },

  removeItem(index) {
    if (index < 0 || index >= this.items.length) return;
    this.items.splice(index, 1);
    this.renderItems();
    if (!document.getElementById('compra-prod-dropdown')?.classList.contains('hidden')) {
      this.renderProductDropdownList();
    }
  },

  clearItems() {
    if (this.items.length === 0) return;
    this.items = [];
    this.renderItems();
    if (!document.getElementById('compra-prod-dropdown')?.classList.contains('hidden')) {
      this.renderProductDropdownList();
    }
  },

  recalcularTotalesEnVivo(changedIndex = null) {
    let total = 0;
    let hayCantidadInvalida = false;

    this.items.forEach((item, idx) => {
      if (!item.cantidad || item.cantidad <= 0) hayCantidadInvalida = true;
      const subtotal = this.redondearMoneda((item.cantidad || 0) * (item.costo_unitario || 0));
      total = this.redondearMoneda(total + subtotal);

      if (changedIndex === null || idx === changedIndex) {
        const subEl = document.querySelector(`#compra-items-tbody .compra-item-subtotal[data-index="${idx}"]`);
        if (subEl) subEl.textContent = App.formatCurrency(subtotal);
      }
    });

    const totalEl = document.getElementById('compra-total');
    const regBtn = document.getElementById('btn-registrar-compra');
    if (totalEl) totalEl.textContent = App.formatCurrency(total);
    if (regBtn) regBtn.disabled = this.items.length === 0 || hayCantidadInvalida;
  },

  renderItems() {
    const tbody = document.getElementById('compra-items-tbody');
    const totalEl = document.getElementById('compra-total');
    const regBtn = document.getElementById('btn-registrar-compra');
    const vaciarBtn = document.getElementById('btn-vaciar-compra');
    const resumenEl = document.getElementById('compra-resumen-items');

    if (this.items.length === 0) {
      if (tbody) {
        tbody.innerHTML = '<tr><td colspan="5" class="table-empty"><p>Buscá y seleccioná uno o varios productos para armar la compra</p></td></tr>';
      }
      if (totalEl) totalEl.textContent = '$ 0,00';
      if (regBtn) regBtn.disabled = true;
      vaciarBtn?.classList.add('hidden');
      if (resumenEl) resumenEl.textContent = 'Sin productos cargados';
      return;
    }

    vaciarBtn?.classList.remove('hidden');

    let total = 0;
    let hayCantidadInvalida = false;

    if (tbody) {
      tbody.innerHTML = this.items.map((item, i) => {
        if (!item.cantidad || item.cantidad <= 0) hayCantidadInvalida = true;
        const subtotal = this.redondearMoneda((item.cantidad || 0) * (item.costo_unitario || 0));
        total = this.redondearMoneda(total + subtotal);

        const diffCosto = this.redondearMoneda((item.costo_unitario || 0) - (item.costo_anterior || 0));
        let costoHint = `<div class="text-muted" style="font-size:11px; margin-top:2px;">Ant: ${App.formatCurrency(item.costo_anterior)}</div>`;
        if (diffCosto > 0) {
          costoHint = `<div style="font-size:11px; margin-top:2px; color:var(--warning); font-weight:600;">▲ Subió (+${App.formatCurrency(diffCosto)})</div>`;
        } else if (diffCosto < 0) {
          costoHint = `<div style="font-size:11px; margin-top:2px; color:var(--success); font-weight:600;">▼ Bajó (${App.formatCurrency(diffCosto)})</div>`;
        }

        return `
          <tr>
            <td>
              <div class="font-bold" style="font-size:13.5px;">${App.escapeHtml(item.nombre)}</div>
              <div class="text-muted" style="font-size:11.5px;">
                ${item.codigo_barras ? `Cód: ${App.escapeHtml(item.codigo_barras)} • ` : ''}Stock actual: ${App.formatQty(item.stock_actual)}
              </div>
            </td>
            <td class="text-right">
              <input type="number" class="form-input no-spin compra-inline-input compra-item-cant"
                     data-index="${i}" value="${item.cantidad > 0 ? item.cantidad : ''}"
                     min="0.001" step="any" inputmode="decimal" aria-label="Cantidad de ${App.escapeHtml(item.nombre)}">
            </td>
            <td class="text-right">
              <input type="number" class="form-input no-spin compra-inline-input compra-item-costo"
                     data-index="${i}" value="${item.costo_unitario}"
                     min="0" step="0.01" inputmode="decimal" aria-label="Costo unitario de ${App.escapeHtml(item.nombre)}">
              ${costoHint}
            </td>
            <td class="text-right font-bold" style="white-space:nowrap;">
              <span class="compra-item-subtotal" data-index="${i}">${App.formatCurrency(subtotal)}</span>
            </td>
            <td class="text-right">
              <button type="button" class="btn btn-ghost btn-sm" data-remove-index="${i}" title="Quitar producto" style="color:var(--danger);">
                ${App.icons.trash}
              </button>
            </td>
          </tr>
        `;
      }).join('');
    }

    if (totalEl) totalEl.textContent = App.formatCurrency(total);
    if (regBtn) regBtn.disabled = hayCantidadInvalida;
    if (resumenEl) {
      resumenEl.textContent = this.items.length === 1
        ? '1 producto listo para ingresar al stock'
        : `${this.items.length} productos listos para ingresar al stock`;
    }
  },

  renderPagination(resultado) {
    const container = document.getElementById('compras-pagination');
    if (!container) return;

    const totalRegistros = Math.max(0, Number(resultado.total) || 0);
    const totalPaginas = Math.max(1, Number(resultado.totalPaginas) || 1);
    const paginaActual = Math.min(Math.max(1, Number(resultado.pagina) || this.pagina), totalPaginas);

    const esPrimera = paginaActual <= 1;
    const esUltima = paginaActual >= totalPaginas;

    container.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:8px; padding:9px 14px; border-top:1px solid #cbd5e1;">
        <label for="compras-page-size" style="font-size:13px; font-weight:600; color:var(--text-secondary); white-space:nowrap;">
          N° de páginas
        </label>
        <select id="compras-page-size" class="form-select"
                style="width:auto; min-width:66px; height:32px; padding:0 8px; font-size:13px;">
          ${[5, 10, 15, 20, 25, 30]
        .map((n) => `<option value="${n}" ${n === this.limite ? 'selected' : ''}>${n}</option>`)
        .join('')}
        </select>

        <button type="button" class="btn btn-secondary btn-sm" id="comp-pag-btn-primera" ${esPrimera ? 'disabled' : ''}
                style="height:32px; padding:0 10px; white-space:nowrap;">
          « Primera
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="comp-pag-btn-anterior" ${esPrimera ? 'disabled' : ''}
                style="height:32px; padding:0 12px; white-space:nowrap;">
          Anterior
        </button>

        <span style="font-size:13px; padding:0 6px; white-space:nowrap;">
          Página <strong>${paginaActual}</strong> de <strong>${totalPaginas}</strong>
          <span class="text-muted" style="font-size:12px;">(${totalRegistros} compras)</span>
        </span>

        <input type="number" id="comp-pag-ir-input" class="form-input no-spin" min="1" max="${totalPaginas}"
               placeholder="Pág." ${totalPaginas <= 1 ? 'disabled' : ''}
               style="width:68px; height:32px; padding:0 8px; font-size:13px; text-align:center;">

        <button type="button" class="btn btn-secondary btn-sm" id="comp-pag-btn-siguiente" ${esUltima ? 'disabled' : ''}
                style="height:32px; padding:0 12px; white-space:nowrap;">
          Siguiente
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="comp-pag-btn-ultima" ${esUltima ? 'disabled' : ''}
                style="height:32px; padding:0 10px; white-space:nowrap;">
          Última »
        </button>
      </div>
    `;

    document.getElementById('compras-page-size')?.addEventListener('change', (e) => {
      this.limite = Number(e.target.value) || 5;
      this.pagina = 1;
      this.loadHistorial();
    });

    document.getElementById('comp-pag-btn-primera')?.addEventListener('click', () => {
      if (this.pagina > 1) {
        this.pagina = 1;
        this.loadHistorial();
      }
    });

    document.getElementById('comp-pag-btn-anterior')?.addEventListener('click', () => {
      if (this.pagina > 1) {
        this.pagina -= 1;
        this.loadHistorial();
      }
    });

    document.getElementById('comp-pag-btn-siguiente')?.addEventListener('click', () => {
      if (this.pagina < totalPaginas) {
        this.pagina += 1;
        this.loadHistorial();
      }
    });

    document.getElementById('comp-pag-btn-ultima')?.addEventListener('click', () => {
      if (this.pagina < totalPaginas) {
        this.pagina = totalPaginas;
        this.loadHistorial();
      }
    });

    const pageInput = document.getElementById('comp-pag-ir-input');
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
        this.loadHistorial();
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

  async loadHistorial() {
    const tbody = document.getElementById('compras-historial-tbody');
    if (!tbody || !window.api?.compras?.listar) return;

    const reqId = ++this._requestSeq;

    try {
      const params = {
        pagina: this.pagina,
        limite: this.limite,
      };
      if (this.filtrosHistorial.proveedor_id) params.proveedor_id = Number(this.filtrosHistorial.proveedor_id);
      if (this.filtrosHistorial.fecha_desde) params.fecha_desde = this.filtrosHistorial.fecha_desde;
      if (this.filtrosHistorial.fecha_hasta) params.fecha_hasta = this.filtrosHistorial.fecha_hasta;

      const res = await window.api.compras.listar(params);
      if (reqId !== this._requestSeq) return;

      const totalPaginas = Math.max(1, Number(res.totalPaginas) || 1);
      if (this.pagina > totalPaginas) {
        this.pagina = totalPaginas;
        return this.loadHistorial();
      }

      const compras = Array.isArray(res) ? res : (res.items || []);
      this.renderPagination(res);

      if (compras.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="table-empty"><p>No hay compras registradas con esos filtros</p></td></tr>';
        return;
      }

      tbody.innerHTML = compras.map((c) => {
        const fecha = c.fecha || c.created_at;
        const obs = c.observaciones ? App.escapeHtml(c.observaciones) : '<span class="text-muted">—</span>';
        return `
          <tr>
            <td class="font-bold">#${c.id}</td>
            <td style="white-space:nowrap;">${App.formatDateTime(fecha)}</td>
            <td><span class="badge badge-neutral">${App.escapeHtml(c.terminal_id || 'CAJA-01')}</span></td>
            <td class="font-bold">${App.escapeHtml(c.proveedor_nombre || 'Sin proveedor')}</td>
            <td class="truncate" style="max-width:260px;" title="${App.escapeHtml(c.observaciones || '')}">${obs}</td>
            <td class="text-right font-bold text-primary" style="white-space:nowrap;">${App.formatCurrency(c.total)}</td>
            <td class="text-right">
              <button type="button" class="btn btn-ghost btn-sm" data-detalle-id="${c.id}" title="Ver detalle de compra">
                ${App.icons.eye}
              </button>
            </td>
          </tr>
        `;
      }).join('');
    } catch (error) {
      if (reqId === this._requestSeq) {
        tbody.innerHTML = '<tr><td colspan="7" class="table-empty"><p>Error al cargar historial</p></td></tr>';
        Toast.error('Error al cargar historial de compras: ' + Toast.cleanMessage(error));
      }
    }
  },

  async verDetalle(id) {
    if (!window.api?.compras?.obtener) return;
    try {
      const compra = await window.api.compras.obtener(id);
      const items = compra.items || [];
      const fecha = compra.fecha || compra.created_at;

      const rowsHtml = items.length > 0
        ? items.map((it) => {
          const subtotalItem = this.redondearMoneda(Number(it.cantidad || 0) * Number(it.costo_unitario || 0));
          return `
            <tr>
              <td>
                <div class="font-bold">${App.escapeHtml(it.producto_nombre || `Producto #${it.producto_id}`)}</div>
                ${it.codigo_barras ? `<div class="text-muted" style="font-size:11px;">Cód: ${App.escapeHtml(it.codigo_barras)}</div>` : ''}
              </td>
              <td class="text-right">${App.formatQty(it.cantidad)}</td>
              <td class="text-right">${App.formatCurrency(it.costo_unitario)}</td>
              <td class="text-right font-bold">${App.formatCurrency(subtotalItem)}</td>
            </tr>
          `;
        }).join('')
        : '<tr><td colspan="4" class="table-empty"><p>Sin ítems detallados</p></td></tr>';

      Modal.open({
        title: `Detalle de Compra #${compra.id}`,
        size: 'lg',
        body: `
          <div style="background:var(--bg); padding:14px 16px; border-radius:var(--radius-md); margin-bottom:16px; display:grid; grid-template-columns:1fr 1fr; gap:10px; font-size:13px;">
            <div><span class="text-muted">Proveedor:</span> <strong>${App.escapeHtml(compra.proveedor_nombre || 'Sin proveedor')}</strong></div>
            <div><span class="text-muted">Fecha:</span> <strong>${App.formatDateTime(fecha)}</strong></div>
            <div><span class="text-muted">Terminal:</span> <strong>${App.escapeHtml(compra.terminal_id || 'CAJA-01')}</strong></div>
            <div><span class="text-muted">Observaciones:</span> <strong>${App.escapeHtml(compra.observaciones || '—')}</strong></div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Producto</th>
                <th class="text-right">Cantidad</th>
                <th class="text-right">Costo Unit.</th>
                <th class="text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot>
              <tr style="background:var(--primary-50);">
                <td colspan="3" class="text-right font-bold" style="font-size:14px;">TOTAL COMPRA:</td>
                <td class="text-right font-bold text-primary" style="font-size:17px;">${App.formatCurrency(compra.total)}</td>
              </tr>
            </tfoot>
          </table>
        `,
      });
    } catch (error) {
      Toast.error('Error al obtener detalle de compra: ' + Toast.cleanMessage(error));
    }
  },

  async registrarCompra() {
    const proveedorId = document.getElementById('compra-proveedor')?.value;
    const observaciones = document.getElementById('compra-obs')?.value;

    if (!proveedorId) {
      Toast.warning('Seleccioná un proveedor.');
      document.getElementById('compra-proveedor')?.focus();
      return;
    }

    if (this.items.length === 0) {
      Toast.warning('Agregá al menos un producto.');
      return;
    }

    for (const item of this.items) {
      if (!item.cantidad || Number(item.cantidad) <= 0) {
        Toast.warning(`Ingresá una cantidad mayor a 0 para "${item.nombre}".`);
        return;
      }
      if (isNaN(Number(item.costo_unitario)) || Number(item.costo_unitario) < 0) {
        Toast.warning(`Ingresá un costo unitario válido para "${item.nombre}".`);
        return;
      }
    }

    Modal.confirm(
      'Confirmar Compra',
      `¿Registrar ingreso de mercadería con <strong>${this.items.length}</strong> producto(s)?`,
      async () => {
        const regBtn = document.getElementById('btn-registrar-compra');
        if (regBtn) regBtn.disabled = true;
        try {
          const result = await window.api.compras.crear({
            uuid_operacion: this.uuidOperacionActual,
            proveedor_id: parseInt(proveedorId, 10),
            observaciones: observaciones?.trim() || null,
            items: this.items.map((i) => ({
              producto_id: Number(i.producto_id),
              cantidad: Number(i.cantidad),
              costo_unitario: Number(i.costo_unitario),
            })),
          });

          Toast.success(`¡Compra #${result.id} registrada! Total: ${App.formatCurrency(result.total)}`);

          this.items = [];
          this.selectedProductIds.clear();
          this.soloProveedorSeleccionado = false;
          this.uuidOperacionActual = crypto.randomUUID();
          this.renderItems();

          const provSelect = document.getElementById('compra-proveedor');
          const obsInput = document.getElementById('compra-obs');
          const chkProv = document.getElementById('chk-solo-proveedor');
          if (provSelect) provSelect.value = '';
          if (obsInput) obsInput.value = '';
          if (chkProv) chkProv.checked = false;
          document.getElementById('wrap-filtro-prov-picker')?.classList.add('hidden');

          this.pagina = 1;
          await this.loadData();
        } catch (error) {
          Toast.error('Error al registrar la compra: ' + Toast.cleanMessage(error));
          if (regBtn) regBtn.disabled = this.items.length === 0;
        }
      },
      'Registrar'
    );
  },
};