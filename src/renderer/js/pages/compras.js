// ============================================================
// src/renderer/js/pages/compras.js
// Registro e historial de compras (ingreso de mercadería con lector de barras)
// ============================================================

window.Pages = window.Pages || {};

window.Pages.compras = {
  items: [],
  proveedoresList: [],
  productosList: [],
  uuidOperacionActual: null,
  filtrosHistorial: {},
  pagina: 1,
  limite: 25,

  redondearMoneda(valor) {
    const num = Number(valor) || 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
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
      <div class="page-container">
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

        <div class="card mb-3" style="max-width:980px;">
          <div class="card-header">
            <span class="card-title">Nueva Compra</span>
          </div>
          <div class="card-body">
            <!-- Proveedor -->
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Proveedor *</label>
                <select id="compra-proveedor" class="form-select">
                  <option value="">Seleccionar proveedor</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Observaciones</label>
                <input type="text" id="compra-obs" class="form-input" placeholder="Nota opcional (ej: Remito #1234)">
              </div>
            </div>

            <!-- Agregar producto -->
            <div style="border:1px solid var(--border-light); border-radius:var(--radius-md); padding:16px; margin-bottom:20px; background:var(--bg);">
              <div class="form-label" style="margin-bottom:12px;">Agregar Producto (Seleccionar o escanear código de barras)</div>
              <div class="form-row-3">
                <div class="form-group" style="margin-bottom:0;">
                  <select id="compra-producto" class="form-select">
                    <option value="">Seleccionar producto</option>
                  </select>
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <input type="number" id="compra-cantidad" class="form-input" placeholder="Cantidad" min="0.001" step="any" inputmode="decimal">
                </div>
                <div class="form-group" style="margin-bottom:0; display:flex; gap:8px;">
                  <input type="number" id="compra-costo" class="form-input" placeholder="Costo unit." min="0" step="0.01" inputmode="decimal">
                  <button type="button" class="btn btn-primary" id="btn-agregar-item" title="Agregar a la lista" style="flex-shrink:0;">
                    ${App.icons.plus}
                  </button>
                </div>
              </div>
            </div>

            <!-- Tabla de ítems -->
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th class="text-right">Cantidad</th>
                  <th class="text-right">Costo Unit.</th>
                  <th class="text-right">Subtotal</th>
                  <th style="width:48px;"></th>
                </tr>
              </thead>
              <tbody id="compra-items-tbody">
                <tr><td colspan="5" class="table-empty"><p>Agregá productos a la compra</p></td></tr>
              </tbody>
              <tfoot>
                <tr style="background:var(--primary-50);">
                  <td colspan="3" class="text-right font-bold" style="font-size:15px;">TOTAL:</td>
                  <td class="text-right font-bold text-primary" style="font-size:18px;" id="compra-total">$ 0,00</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>

            <!-- Botón registrar -->
            <div style="margin-top:20px; text-align:right;">
              <button type="button" class="btn btn-primary btn-lg" id="btn-registrar-compra" disabled>
                Registrar Compra
              </button>
            </div>
          </div>
        </div>

        <!-- Historial de Compras -->
        <div class="table-container" style="max-width:980px;">
          <div class="table-toolbar" style="flex-wrap:wrap;">
            <div class="card-title">Historial de Compras</div>
            <div class="filter-bar">
              <select id="filtro-compra-proveedor" class="form-select">
                <option value="">Todos los proveedores</option>
              </select>
              <input type="date" id="filtro-compra-desde" class="form-input" title="Fecha desde">
              <input type="date" id="filtro-compra-hasta" class="form-input" title="Fecha hasta">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-limpiar-filtros-compras">
                Limpiar
              </button>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width:70px;">N°</th>
                <th>Fecha</th>
                <th>Terminal</th>
                <th>Proveedor</th>
                <th>Observaciones</th>
                <th class="text-right">Total</th>
                <th style="width:80px;">Detalle</th>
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
    this.filtrosHistorial = {};
    this.pagina = 1;
    this.uuidOperacionActual = crypto.randomUUID();

    await this.loadData();

    // Escaneo directo con lector de código de barras en Compras
    if (typeof BarcodeScanner !== 'undefined') {
      BarcodeScanner.start((code) => {
        const prod = this.buscarProductoPorCodigo(code);
        if (prod) {
          const prodSelect = document.getElementById('compra-producto');
          const costoInput = document.getElementById('compra-costo');
          const cantInput = document.getElementById('compra-cantidad');
          if (prodSelect) prodSelect.value = String(prod.id);
          if (costoInput) costoInput.value = prod.costo ?? '';
          Toast.info(`Producto escaneado: ${prod.nombre}`);
          cantInput?.focus();
        } else {
          Toast.warning(`Producto con código "${code}" no encontrado.`);
        }
      });
    }

    // Auto-fill costo al seleccionar producto
    document.getElementById('compra-producto').addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      if (opt && opt.dataset.costo) {
        document.getElementById('compra-costo').value = opt.dataset.costo;
      }
      document.getElementById('compra-cantidad')?.focus();
    });

    // Atajo Enter y bloqueo de signos negativos en cantidad o costo
    ['compra-cantidad', 'compra-costo'].forEach((inputId) => {
      document.getElementById(inputId)?.addEventListener('keydown', (e) => {
        if (e.key === '-' || e.key === 'e' || e.key === 'E') {
          e.preventDefault();
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          this.addItem();
        }
      });
    });

    // Agregar ítem
    document.getElementById('btn-agregar-item').addEventListener('click', () => this.addItem());

    // Delegación para eliminar ítem del carrito de compra
    document.getElementById('compra-items-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-remove-index]');
      if (!btn) return;
      this.removeItem(Number(btn.dataset.removeIndex));
    });

    // Registrar compra
    document.getElementById('btn-registrar-compra').addEventListener('click', () => this.registrarCompra());

    // Filtros de historial
    const aplicarFiltros = () => {
      this.filtrosHistorial = {
        proveedor_id: document.getElementById('filtro-compra-proveedor')?.value || '',
        fecha_desde: document.getElementById('filtro-compra-desde')?.value || '',
        fecha_hasta: document.getElementById('filtro-compra-hasta')?.value || '',
      };
      this.pagina = 1;
      this.loadHistorial();
    };

    document.getElementById('filtro-compra-proveedor')?.addEventListener('change', aplicarFiltros);
    document.getElementById('filtro-compra-desde')?.addEventListener('change', aplicarFiltros);
    document.getElementById('filtro-compra-hasta')?.addEventListener('change', aplicarFiltros);

    document.getElementById('btn-limpiar-filtros-compras')?.addEventListener('click', () => {
      const fProv = document.getElementById('filtro-compra-proveedor');
      const fDesde = document.getElementById('filtro-compra-desde');
      const fHasta = document.getElementById('filtro-compra-hasta');
      if (fProv) fProv.value = '';
      if (fDesde) fDesde.value = '';
      if (fHasta) fHasta.value = '';
      aplicarFiltros();
    });

    // Delegación para ver detalle de compra
    document.getElementById('compras-historial-tbody')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-detalle-id]');
      if (!btn) return;
      this.verDetalle(Number(btn.dataset.detalleId));
    });
  },

  destroy() {
    if (typeof BarcodeScanner !== 'undefined') {
      BarcodeScanner.stop();
    }
  },

  async loadData() {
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
            .map(p => `<option value="${p.id}" ${String(p.id) === prevProv ? 'selected' : ''}>${App.escapeHtml(p.razon_social)}</option>`)
            .join('');
      }

      const filtroProvSelect = document.getElementById('filtro-compra-proveedor');
      if (filtroProvSelect) {
        const prevFiltroProv = filtroProvSelect.value;
        filtroProvSelect.innerHTML = '<option value="">Todos los proveedores</option>' +
          this.proveedoresList
            .map(p => `<option value="${p.id}" ${String(p.id) === prevFiltroProv ? 'selected' : ''}>${App.escapeHtml(p.razon_social)}</option>`)
            .join('');
      }

      const prodSelect = document.getElementById('compra-producto');
      if (prodSelect) {
        const prevProd = prodSelect.value;
        prodSelect.innerHTML = '<option value="">Seleccionar producto</option>' +
          this.productosList
            .map(p => `<option value="${p.id}" data-costo="${p.costo}" ${String(p.id) === prevProd ? 'selected' : ''}>${App.escapeHtml(p.nombre)}</option>`)
            .join('');
      }

      await this.loadHistorial();
    } catch (e) {
      Toast.error('Error al cargar datos: ' + e.message);
    }
  },

  async loadHistorial() {
    const tbody = document.getElementById('compras-historial-tbody');
    if (!tbody || !window.api?.compras?.listar) return;

    try {
      const params = {
        pagina: this.pagina,
        limite: this.limite,
      };
      if (this.filtrosHistorial.proveedor_id) params.proveedor_id = Number(this.filtrosHistorial.proveedor_id);
      if (this.filtrosHistorial.fecha_desde) params.fecha_desde = this.filtrosHistorial.fecha_desde;
      if (this.filtrosHistorial.fecha_hasta) params.fecha_hasta = this.filtrosHistorial.fecha_hasta;

      const res = await window.api.compras.listar(params);
      const compras = Array.isArray(res) ? res : (res.items || []);

      const pagEl = document.getElementById('compras-pagination');
      if (pagEl && !Array.isArray(res)) {
        pagEl.innerHTML = App.paginationHTML(res);
        App.bindPagination('compras-pagination', (accion) => {
          this.pagina += accion === 'next' ? 1 : -1;
          this.loadHistorial();
        });
      }

      if (compras.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="table-empty"><p>No hay compras registradas</p></td></tr>';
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
            <td class="truncate" style="max-width:220px;" title="${App.escapeHtml(c.observaciones || '')}">${obs}</td>
            <td class="text-right font-bold text-primary" style="white-space:nowrap;">${App.formatCurrency(c.total)}</td>
            <td class="text-center">
              <button type="button" class="btn btn-ghost btn-sm" data-detalle-id="${c.id}" title="Ver detalle de compra">
                ${App.icons.eye}
              </button>
            </td>
          </tr>
        `;
      }).join('');
    } catch (error) {
      tbody.innerHTML = '<tr><td colspan="7" class="table-empty"><p>Error al cargar historial</p></td></tr>';
      Toast.error('Error al cargar historial de compras: ' + error.message);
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
      Toast.error('Error al obtener detalle de compra: ' + error.message);
    }
  },

  addItem() {
    const prodSelect = document.getElementById('compra-producto');
    const cantInput = document.getElementById('compra-cantidad');
    const costoInput = document.getElementById('compra-costo');

    const productoId = parseInt(prodSelect.value, 10);
    const cantidad = Math.round((parseFloat(String(cantInput.value).replace(',', '.')) || 0) * 1000) / 1000;
    const costoUnitario = this.redondearMoneda(parseFloat(String(costoInput.value).replace(',', '.')));

    if (!productoId) { Toast.warning('Seleccioná un producto.'); return; }
    if (!cantidad || cantidad <= 0) { Toast.warning('La cantidad debe ser mayor a 0.'); return; }
    if (isNaN(costoUnitario) || costoUnitario < 0) { Toast.warning('El costo unitario es inválido.'); return; }

    const producto = this.productosList.find(p => p.id === productoId);
    if (!producto) return;

    const existing = this.items.find(i => i.producto_id === productoId);
    if (existing) {
      existing.cantidad = Math.round((existing.cantidad + cantidad) * 1000) / 1000;
      existing.costo_unitario = costoUnitario;
    } else {
      this.items.push({
        producto_id: productoId,
        nombre: producto.nombre,
        cantidad,
        costo_unitario: costoUnitario,
      });
    }

    prodSelect.value = '';
    cantInput.value = '';
    costoInput.value = '';
    prodSelect.focus();

    this.renderItems();
  },

  removeItem(index) {
    this.items.splice(index, 1);
    this.renderItems();
  },

  renderItems() {
    const tbody = document.getElementById('compra-items-tbody');
    const totalEl = document.getElementById('compra-total');
    const regBtn = document.getElementById('btn-registrar-compra');

    if (this.items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="table-empty"><p>Agregá productos a la compra</p></td></tr>';
      totalEl.textContent = '$ 0,00';
      regBtn.disabled = true;
      return;
    }

    let total = 0;
    tbody.innerHTML = this.items.map((item, i) => {
      const subtotal = this.redondearMoneda(item.cantidad * item.costo_unitario);
      total = this.redondearMoneda(total + subtotal);
      return `
        <tr>
          <td class="font-bold">${App.escapeHtml(item.nombre)}</td>
          <td class="text-right">${App.formatQty(item.cantidad)}</td>
          <td class="text-right">${App.formatCurrency(item.costo_unitario)}</td>
          <td class="text-right font-bold">${App.formatCurrency(subtotal)}</td>
          <td class="text-right">
            <button type="button" class="btn btn-ghost btn-sm" data-remove-index="${i}" title="Quitar">
              ${App.icons.x}
            </button>
          </td>
        </tr>
      `;
    }).join('');

    totalEl.textContent = App.formatCurrency(total);
    regBtn.disabled = false;
  },

  async registrarCompra() {
    const proveedorId = document.getElementById('compra-proveedor').value;
    const observaciones = document.getElementById('compra-obs').value;

    if (!proveedorId) {
      Toast.warning('Seleccioná un proveedor.');
      return;
    }

    if (this.items.length === 0) {
      Toast.warning('Agregá al menos un producto.');
      return;
    }

    Modal.confirm(
      'Confirmar Compra',
      `¿Registrar compra con ${this.items.length} producto(s)?`,
      async () => {
        const regBtn = document.getElementById('btn-registrar-compra');
        if (regBtn) regBtn.disabled = true;
        try {
          const result = await window.api.compras.crear({
            uuid_operacion: this.uuidOperacionActual,
            proveedor_id: parseInt(proveedorId, 10),
            observaciones: observaciones || null,
            items: this.items.map(i => ({
              producto_id: i.producto_id,
              cantidad: i.cantidad,
              costo_unitario: i.costo_unitario,
            })),
          });

          Toast.success(`¡Compra #${result.id} registrada! Total: ${App.formatCurrency(result.total)}`);

          this.items = [];
          this.uuidOperacionActual = crypto.randomUUID();
          this.renderItems();
          document.getElementById('compra-proveedor').value = '';
          document.getElementById('compra-obs').value = '';

          await this.loadData();
        } catch (error) {
          Toast.error('Error al registrar la compra: ' + error.message);
          if (regBtn) regBtn.disabled = this.items.length === 0;
        }
      },
      'Registrar'
    );
  },
};