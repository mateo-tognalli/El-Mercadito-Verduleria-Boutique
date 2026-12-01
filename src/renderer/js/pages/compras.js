// ============================================================
// src/renderer/js/pages/compras.js
// Registro de compras (ingreso de mercadería)
// ============================================================

window.Pages = window.Pages || {};

window.Pages.compras = {
  items: [],
  proveedoresList: [],
  productosList: [],
  uuidOperacionActual: null,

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
              <p class="page-subtitle">Registrar ingreso de mercadería</p>
            </div>
          </div>
        </div>

        <div class="card" style="max-width:900px;">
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
                <input type="text" id="compra-obs" class="form-input" placeholder="Nota opcional">
              </div>
            </div>

            <!-- Agregar producto -->
            <div style="border:1px solid var(--border-light); border-radius:var(--radius-md); padding:16px; margin-bottom:20px; background:var(--bg);">
              <div class="form-label" style="margin-bottom:12px;">Agregar Producto</div>
              <div class="form-row-3">
                <div class="form-group" style="margin-bottom:0;">
                  <select id="compra-producto" class="form-select">
                    <option value="">Seleccionar producto</option>
                  </select>
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <input type="number" id="compra-cantidad" class="form-input" placeholder="Cantidad" min="0.1" step="0.1">
                </div>
                <div class="form-group" style="margin-bottom:0; display:flex; gap:8px;">
                  <input type="number" id="compra-costo" class="form-input" placeholder="Costo unit." min="0" step="0.01">
                  <button class="btn btn-primary" id="btn-agregar-item" style="flex-shrink:0;">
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
                  <th></th>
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
              <button class="btn btn-primary btn-lg" id="btn-registrar-compra" disabled>
                Registrar Compra
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  async init() {
    this.items = [];
    this.uuidOperacionActual = crypto.randomUUID();

    await this.loadData();

    // Auto-fill costo al seleccionar producto
    document.getElementById('compra-producto').addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      if (opt && opt.dataset.costo) {
        document.getElementById('compra-costo').value = opt.dataset.costo;
      }
    });

    // Agregar ítem
    document.getElementById('btn-agregar-item').addEventListener('click', () => this.addItem());

    // Delegación para eliminar ítem
    document.getElementById('compra-items-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-remove-index]');
      if (!btn) return;
      this.removeItem(Number(btn.dataset.removeIndex));
    });

    // Registrar compra
    document.getElementById('btn-registrar-compra').addEventListener('click', () => this.registrarCompra());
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

      const prodSelect = document.getElementById('compra-producto');
      if (prodSelect) {
        const prevProd = prodSelect.value;
        prodSelect.innerHTML = '<option value="">Seleccionar producto</option>' +
          this.productosList
            .map(p => `<option value="${p.id}" data-costo="${p.costo}" ${String(p.id) === prevProd ? 'selected' : ''}>${App.escapeHtml(p.nombre)}</option>`)
            .join('');
      }
    } catch (e) {
      Toast.error('Error al cargar datos: ' + e.message);
    }
  },

  addItem() {
    const prodSelect = document.getElementById('compra-producto');
    const cantInput = document.getElementById('compra-cantidad');
    const costoInput = document.getElementById('compra-costo');

    const productoId = parseInt(prodSelect.value);
    const cantidad = parseFloat(cantInput.value);
    const costoUnitario = parseFloat(costoInput.value);

    if (!productoId) { Toast.warning('Seleccioná un producto.'); return; }
    if (!cantidad || cantidad <= 0) { Toast.warning('La cantidad debe ser mayor a 0.'); return; }
    if (isNaN(costoUnitario) || costoUnitario < 0) { Toast.warning('El costo unitario es inválido.'); return; }

    const producto = this.productosList.find(p => p.id === productoId);
    if (!producto) return;

    // Verificar si ya está en la lista
    const existing = this.items.find(i => i.producto_id === productoId);
    if (existing) {
      existing.cantidad += cantidad;
      existing.costo_unitario = costoUnitario;
    } else {
      this.items.push({
        producto_id: productoId,
        nombre: producto.nombre,
        cantidad,
        costo_unitario: costoUnitario,
      });
    }

    // Reset inputs
    prodSelect.value = '';
    cantInput.value = '';
    costoInput.value = '';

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
      const subtotal = item.cantidad * item.costo_unitario;
      total += subtotal;
      return `
        <tr>
          <td class="font-bold">${App.escapeHtml(item.nombre)}</td>
          <td class="text-right">${App.formatQty(item.cantidad)}</td>
          <td class="text-right">${App.formatCurrency(item.costo_unitario)}</td>
          <td class="text-right font-bold">${App.formatCurrency(subtotal)}</td>
          <td class="text-right">
            <button type="button" class="btn btn-ghost btn-sm" data-remove-index="${i}">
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

          // Reset
          this.items = [];
          this.uuidOperacionActual = crypto.randomUUID();
          this.renderItems();
          document.getElementById('compra-proveedor').value = '';
          document.getElementById('compra-obs').value = '';

          // Recargar productos (stock y costo actualizados)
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
