// ============================================================
// src/renderer/js/pages/historial.js
// Historial de ventas con filtros, detalle y comprobante
// ============================================================

window.Pages = window.Pages || {};

window.Pages.historial = {
  pagina: 1,
  limite: 50,
  _requestSeq: 0,
  _numeroTimeout: null,

  render() {
    return `
      <div class="page-container">
        <div class="page-header">
          <div class="page-header-left">
            <div class="page-header-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
              </svg>
            </div>
            <div>
              <h1 class="page-title">Historial de Ventas</h1>
              <p class="page-subtitle">Consultá las ventas realizadas</p>
            </div>
          </div>
        </div>

        <div class="table-container">
          <div class="table-toolbar" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px;">
            <div class="filter-bar" style="display:flex; align-items:center; flex-wrap:wrap; gap:10px; width:100%;">
              <input type="date" id="filter-fecha-desde" class="form-input" title="Desde"
                     style="height:38px; width:auto; min-width:145px;">
              <input type="date" id="filter-fecha-hasta" class="form-input" title="Hasta"
                     style="height:38px; width:auto; min-width:145px;">
              <input type="number" id="filter-numero" class="form-input" placeholder="Nº Comprobante" min="1"
                     style="height:38px; width:155px;">
              <select id="filter-metodo" class="form-select"
                      style="height:38px; width:auto; min-width:175px;">
                <option value="">Todos los métodos</option>
                <option value="Efectivo">Efectivo</option>
                <option value="Transferencia">Transferencia</option>
              </select>
              <div style="display:inline-flex; align-items:center; gap:8px;">
                <button type="button" class="btn btn-primary btn-sm" id="btn-filtrar-historial"
                        style="height:38px; padding:0 14px; display:inline-flex; align-items:center; justify-content:center; gap:6px; white-space:nowrap;">
                  ${App.icons.filter} Filtrar
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-limpiar-filtros"
                        style="height:38px; padding:0 14px; display:inline-flex; align-items:center; justify-content:center; gap:6px; white-space:nowrap;">
                  ${App.icons.x} Limpiar
                </button>
              </div>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Nº</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Método</th>
                <th class="text-right">Total</th>
                <th class="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody id="historial-tbody">
              <tr><td colspan="6" class="table-empty"><p>Cargando...</p></td></tr>
            </tbody>
          </table>
          <div id="historial-pagination"></div>
        </div>
      </div>
    `;
  },

  setDefaultDates() {
    const hoy = new Date();
    const primerDiaMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    document.getElementById('filter-fecha-desde').value = App.toLocalDateInput(primerDiaMes);
    document.getElementById('filter-fecha-hasta').value = App.toLocalDateInput(hoy);
  },

  async init() {
    this.setDefaultDates();

    await this.loadData();

    const desdeInput = document.getElementById('filter-fecha-desde');
    const hastaInput = document.getElementById('filter-fecha-hasta');
    const numeroInput = document.getElementById('filter-numero');
    const metodoSelect = document.getElementById('filter-metodo');

    desdeInput.addEventListener('change', () => {
      if (hastaInput.value && desdeInput.value > hastaInput.value) {
        hastaInput.value = desdeInput.value;
      }
      this.loadData(true);
    });

    hastaInput.addEventListener('change', () => {
      if (desdeInput.value && hastaInput.value < desdeInput.value) {
        desdeInput.value = hastaInput.value;
      }
      this.loadData(true);
    });

    metodoSelect.addEventListener('change', () => this.loadData(true));

    numeroInput.addEventListener('input', () => {
      clearTimeout(this._numeroTimeout);
      this._numeroTimeout = setTimeout(() => this.loadData(true), 250);
    });

    numeroInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        clearTimeout(this._numeroTimeout);
        this.loadData(true);
      }
    });

    document.getElementById('btn-filtrar-historial').addEventListener('click', () => this.loadData(true));

    document.getElementById('btn-limpiar-filtros').addEventListener('click', () => {
      clearTimeout(this._numeroTimeout);
      this.setDefaultDates();
      numeroInput.value = '';
      metodoSelect.value = '';
      this.loadData(true);
    });

    document.getElementById('historial-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      if (btn.dataset.action === 'detalle') this.verDetalle(id);
      else if (btn.dataset.action === 'comprobante') this.verComprobante(id);
    });
  },

  destroy() {
    clearTimeout(this._numeroTimeout);
  },

  async loadData(resetPagina = false) {
    if (resetPagina) this.pagina = 1;
    const reqId = ++this._requestSeq;

    try {
      const filtros = {
        fecha_desde: document.getElementById('filter-fecha-desde').value,
        fecha_hasta: document.getElementById('filter-fecha-hasta').value,
        numero: document.getElementById('filter-numero').value || undefined,
        metodo_pago: document.getElementById('filter-metodo').value || undefined,
        pagina: this.pagina,
        limite: this.limite,
      };

      const resultado = await window.api.ventas.listar(filtros);
      if (reqId !== this._requestSeq) return;

      const ventas = resultado.items;
      const tbody = document.getElementById('historial-tbody');

      document.getElementById('historial-pagination').innerHTML = App.paginationHTML(resultado);
      App.bindPagination('historial-pagination', (accion) => {
        this.pagina += accion === 'next' ? 1 : -1;
        this.loadData();
      });

      if (ventas.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="table-empty"><p>No se encontraron ventas con esos filtros</p></td></tr>';
        return;
      }

      tbody.innerHTML = ventas.map(v => {
        const badgeClass = v.metodo_pago === 'Efectivo' ? 'badge-success' : 'badge-info';
        return `
          <tr>
            <td><span class="font-bold">#${v.id}</span></td>
            <td>${App.formatDateTime(v.fecha)}</td>
            <td>${v.cliente_nombre ? App.escapeHtml(v.cliente_nombre) : '<span class="text-muted">Consumidor Final</span>'}</td>
            <td><span class="badge ${badgeClass}">${v.metodo_pago === 'Efectivo' ? '💵' : '📱'} ${App.escapeHtml(v.metodo_pago)}</span></td>
            <td class="text-right font-bold">${App.formatCurrency(v.total)}</td>
            <td class="text-right">
              <div class="table-actions" style="justify-content:flex-end;">
                <button class="btn btn-ghost btn-sm" data-action="detalle" data-id="${v.id}" title="Ver detalle">
                  ${App.icons.eye}
                </button>
                <button class="btn btn-ghost btn-sm" data-action="comprobante" data-id="${v.id}" title="Ver comprobante">
                  🧾
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    } catch (error) {
      if (reqId === this._requestSeq) {
        Toast.error('Error al cargar historial: ' + error.message);
      }
    }
  },

  async verDetalle(ventaId) {
    try {
      const venta = await window.api.ventas.obtener(ventaId);

      const itemsHtml = venta.items.map(item => `
        <tr>
          <td>${App.escapeHtml(item.producto_nombre)}</td>
          <td class="font-mono" style="font-size:12px;">${item.codigo_barras ? App.escapeHtml(item.codigo_barras) : '—'}</td>
          <td class="text-right">${App.formatQty(item.cantidad)}</td>
          <td class="text-right">${App.formatCurrency(item.precio_unitario)}</td>
          <td class="text-right font-bold">${App.formatCurrency(item.subtotal)}</td>
        </tr>
      `).join('');

      const subtotal = parseFloat(venta.subtotal) || parseFloat(venta.total);
      const interesPct = parseFloat(venta.interes_pct) || 0;
      const descuentoPct = parseFloat(venta.descuento_pct) || 0;
      const interesAmount = subtotal * (interesPct / 100);
      const totalConInteres = subtotal + interesAmount;
      const descuentoAmount = totalConInteres * (descuentoPct / 100);

      let totalesHTML = '';
      if (interesPct > 0 || descuentoPct > 0) {
        totalesHTML = `
          <div style="text-align:right; margin-top:12px; padding-top:10px; border-top: 1px solid var(--border-light);">
            <div style="display:flex; justify-content:flex-end; gap:24px; font-size:13px; color:var(--text-secondary); margin-bottom:4px;">
              <span>SubTotal: <strong>${App.formatCurrency(subtotal)}</strong></span>
            </div>`;

        if (interesPct > 0) {
          totalesHTML += `
            <div style="display:flex; justify-content:flex-end; gap:24px; font-size:13px; color:var(--text-secondary); margin-bottom:4px;">
              <span>Interés (${interesPct}%): <strong>${App.formatCurrency(interesAmount)}</strong></span>
            </div>`;
        }

        if (descuentoPct > 0) {
          totalesHTML += `
            <div style="display:flex; justify-content:flex-end; gap:24px; font-size:13px; color:var(--text-secondary); margin-bottom:4px;">
              <span>Descuento (${descuentoPct}%): <strong>- ${App.formatCurrency(descuentoAmount)}</strong></span>
            </div>`;
        }

        totalesHTML += `</div>`;
      }

      Modal.open({
        title: `Venta #${venta.id}`,
        size: 'lg',
        body: `
          <div class="d-flex justify-between mb-2" style="gap:24px;">
            <div>
              <span class="text-muted">Fecha:</span><br>
              <strong>${App.formatDateTime(venta.fecha)}</strong>
            </div>
            <div>
              <span class="text-muted">Cliente:</span><br>
              <strong>${venta.cliente_nombre || 'Consumidor Final'}</strong>
            </div>
            <div>
              <span class="text-muted">Método:</span><br>
              <span class="badge ${venta.metodo_pago === 'Efectivo' ? 'badge-success' : 'badge-info'}">
                ${venta.metodo_pago}
              </span>
            </div>
          </div>

          <table style="margin-top:16px;">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Código</th>
                <th class="text-right">Cant.</th>
                <th class="text-right">Precio</th>
                <th class="text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>${itemsHtml}</tbody>
          </table>

          ${totalesHTML}

          <div style="text-align:right; margin-top:12px; padding-top:12px; border-top: 2px solid var(--border);">
            <span class="text-muted" style="font-size:16px;">TOTAL: </span>
            <span style="font-size:24px; font-weight:800; color:var(--primary);">
              ${App.formatCurrency(venta.total)}
            </span>
          </div>
        `,
      });
    } catch (error) {
      Toast.error('Error al cargar detalle: ' + error.message);
    }
  },

  async verComprobante(ventaId) {
    if (window.Pages['nueva-venta'] && window.Pages['nueva-venta'].mostrarComprobante) {
      await window.Pages['nueva-venta'].mostrarComprobante(ventaId);
    } else {
      Toast.error('Error: módulo de comprobantes no disponible.');
    }
  },
};