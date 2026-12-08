// ============================================================
// src/renderer/js/pages/dashboard.js
// Dashboard con tarjetas de altura fija y Stock Crítico paginado de a 5
// ============================================================

window.Pages = window.Pages || {};

window.Pages.dashboard = {
  stockCriticoItems: [],
  stockCriticoPagina: 1,
  stockCriticoLimite: 5,
  _requestSeq: 0,

  render() {
    return `
      <div class="page-container">
        <div class="page-header">
          <div class="page-header-left">
            <div class="page-header-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
                <rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
              </svg>
            </div>
            <div>
              <h1 class="page-title">Dashboard</h1>
              <p class="page-subtitle">Resumen del negocio</p>
            </div>
          </div>
        </div>

        <!-- Alerta de Clave Maestra no configurada -->
        <div id="dashboard-security-alert" class="hidden" style="margin-bottom: 16px;"></div>

        <!-- Métricas del día -->
        <div class="metrics-grid" id="metrics-grid">
          <div class="metric-card accent-green">
            <div class="metric-label">Efectivo Hoy</div>
            <div class="metric-value" id="metric-efectivo-dia">$ 0</div>
            <div class="metric-sub" id="metric-efectivo-dia-qty">0 ventas</div>
          </div>
          <div class="metric-card accent-blue">
            <div class="metric-label">Transferencia Hoy</div>
            <div class="metric-value" id="metric-transferencia-dia">$ 0</div>
            <div class="metric-sub" id="metric-transferencia-dia-qty">0 ventas</div>
          </div>
          <div class="metric-card accent-orange">
            <div class="metric-label">Total Hoy</div>
            <div class="metric-value" id="metric-total-dia">$ 0</div>
            <div class="metric-sub">Todas las ventas del día</div>
          </div>
          <div class="metric-card accent-red">
            <div class="metric-label">Total Mes</div>
            <div class="metric-value" id="metric-total-mes">$ 0</div>
            <div class="metric-sub" id="metric-total-mes-qty">0 ventas</div>
          </div>
        </div>

        <!-- Grid inferior con altura fija en ambas tarjetas -->
        <div class="dashboard-grid" style="align-items:stretch;">
          <!-- Top 5 productos -->
          <div class="card" style="height:415px; display:flex; flex-direction:column; overflow:hidden;">
            <div class="card-header" style="flex-shrink:0;">
              <span class="card-title">🏆 Top 5 Productos del Mes</span>
            </div>
            <div class="card-body" style="padding:0; flex:1; overflow:hidden;">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Producto</th>
                    <th class="text-right">Vendidos</th>
                    <th class="text-right">Facturado</th>
                  </tr>
                </thead>
                <tbody id="top-productos-body">
                  <tr><td colspan="4" class="table-empty"><p>Cargando...</p></td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Stock crítico paginado de a 5 con altura fija -->
          <div class="card" style="height:415px; display:flex; flex-direction:column; overflow:hidden;">
            <div class="card-header" style="flex-shrink:0;">
              <span class="card-title">⚠️ Stock Crítico</span>
              <span class="badge badge-danger" id="stock-critico-count">0</span>
            </div>
            <div class="card-body" style="padding:0; flex:1; display:flex; flex-direction:column; justify-content:space-between; overflow:hidden;" id="stock-critico-list">
              <div class="table-empty"><p>Cargando...</p></div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  renderSecurityAlert() {
    const alertBox = document.getElementById('dashboard-security-alert');
    if (!alertBox) return;

    alertBox.classList.remove('hidden');
    alertBox.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap;
                  padding:12px 16px; border-radius:10px; background:#fffbeb; border:1px solid #f59e0b; color:#92400e;">
        <div style="display:flex; align-items:center; gap:12px;">
          <span style="font-size:20px; line-height:1;">⚠️</span>
          <div style="font-size:13.5px; line-height:1.4;">
            <strong>Clave Maestra de Recuperación sin configurar:</strong>
            Definí una clave de respaldo para poder restablecer el acceso de Administrador si olvidás tu contraseña.
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-ir-config-clave" style="white-space:nowrap;">
          Configurar ahora
        </button>
      </div>
    `;

    document.getElementById('btn-ir-config-clave')?.addEventListener('click', () => {
      if (typeof App.navigate === 'function') {
        App.navigate('configuracion');
      } else {
        document.querySelector('[data-page="configuracion"]')?.click();
      }
    });
  },

  renderStockCritico() {
    const stockList = document.getElementById('stock-critico-list');
    const countBadge = document.getElementById('stock-critico-count');
    if (!stockList) return;

    const total = this.stockCriticoItems.length;
    if (countBadge) countBadge.textContent = total;

    if (total === 0) {
      stockList.innerHTML = `
        <div class="table-empty" style="padding:32px; margin:auto;">
          <p class="text-success">✓ Todos los productos tienen stock suficiente</p>
        </div>`;
      return;
    }

    const limite = this.stockCriticoLimite;
    const totalPaginas = Math.max(1, Math.ceil(total / limite));
    if (this.stockCriticoPagina > totalPaginas) this.stockCriticoPagina = totalPaginas;
    if (this.stockCriticoPagina < 1) this.stockCriticoPagina = 1;

    const inicio = (this.stockCriticoPagina - 1) * limite;
    const fin = Math.min(inicio + limite, total);
    const paginaItems = this.stockCriticoItems.slice(inicio, fin);

    const itemsHTML = paginaItems.map(p => {
      const isCritical = parseFloat(p.stock) <= 0;
      return `
        <div class="alert-item" style="border-bottom:1px solid #cbd5e1; padding:9px 16px;">
          <div class="alert-icon ${isCritical ? 'danger' : 'warning'}">
            ${isCritical ? '🔴' : '🟡'}
          </div>
          <div class="alert-info">
            <div class="alert-title">${App.escapeHtml(p.nombre)}</div>
            <div class="alert-desc">
              Stock: <strong class="${isCritical ? 'text-danger' : 'text-muted'}">${App.formatQty(p.stock)}</strong>
              / Mín: ${App.formatQty(p.stock_minimo)}
            </div>
          </div>
        </div>
      `;
    }).join('');

    const paginationHTML = totalPaginas > 1
      ? `
        <div style="display:flex; align-items:center; justify-content:center; gap:8px; padding:10px 16px; border-top:1px solid #cbd5e1; background:var(--bg); margin-top:auto; flex-shrink:0;">
          <button type="button" class="btn btn-secondary btn-sm" id="stock-critico-prev"
                  ${this.stockCriticoPagina <= 1 ? 'disabled' : ''}
                  style="padding:4px 12px; font-size:12px;">
            ‹ Anterior
          </button>
          <span style="font-size:12px; font-weight:700; padding:4px 11px; border-radius:6px; background:var(--surface, #fff); border:1px solid #cbd5e1; color:var(--text);">
            ${this.stockCriticoPagina} / ${totalPaginas}
          </span>
          <button type="button" class="btn btn-secondary btn-sm" id="stock-critico-next"
                  ${this.stockCriticoPagina >= totalPaginas ? 'disabled' : ''}
                  style="padding:4px 12px; font-size:12px;">
            Siguiente ›
          </button>
        </div>
      `
      : '';

    stockList.innerHTML = `
      <div style="flex:1; overflow:hidden;">${itemsHTML}</div>
      ${paginationHTML}
    `;

    document.getElementById('stock-critico-prev')?.addEventListener('click', () => {
      if (this.stockCriticoPagina > 1) {
        this.stockCriticoPagina--;
        this.renderStockCritico();
      }
    });

    document.getElementById('stock-critico-next')?.addEventListener('click', () => {
      if (this.stockCriticoPagina < totalPaginas) {
        this.stockCriticoPagina++;
        this.renderStockCritico();
      }
    });
  },

  async init() {
    this.stockCriticoPagina = 1;

    if (App.isAdmin()) {
      window.api.config.obtener('clave_maestra_recuperacion')
        .then((claveMaestra) => {
          if (!String(claveMaestra || '').trim()) {
            this.renderSecurityAlert();
          }
        })
        .catch(() => { });
    }

    await this.loadData();
  },

  destroy() {
    this._requestSeq += 1;
  },

  async loadData() {
    const reqId = ++this._requestSeq;

    try {
      const [ingresosDia, ingresosMes, topProductos, stockCritico] = await Promise.all([
        window.api.reportes.ingresosDia(),
        window.api.reportes.ingresosMes(),
        window.api.reportes.topProductos(),
        window.api.reportes.stockCritico(),
      ]);

      if (reqId !== this._requestSeq) return;

      const efectivoEl = document.getElementById('metric-efectivo-dia');
      const efectivoQtyEl = document.getElementById('metric-efectivo-dia-qty');
      const transfEl = document.getElementById('metric-transferencia-dia');
      const transfQtyEl = document.getElementById('metric-transferencia-dia-qty');
      const totalDiaEl = document.getElementById('metric-total-dia');
      const totalMesEl = document.getElementById('metric-total-mes');
      const totalMesQtyEl = document.getElementById('metric-total-mes-qty');
      const tbody = document.getElementById('top-productos-body');

      if (!efectivoEl || !tbody) return;

      efectivoEl.textContent = App.formatCurrency(ingresosDia.Efectivo.total);
      if (efectivoQtyEl) efectivoQtyEl.textContent = `${ingresosDia.Efectivo.cantidad_ventas} venta(s)`;

      if (transfEl) transfEl.textContent = App.formatCurrency(ingresosDia.Transferencia.total);
      if (transfQtyEl) transfQtyEl.textContent = `${ingresosDia.Transferencia.cantidad_ventas} venta(s)`;

      if (totalDiaEl) totalDiaEl.textContent = App.formatCurrency(ingresosDia.total_general);

      const totalMesQty = ingresosMes.Efectivo.cantidad_ventas + ingresosMes.Transferencia.cantidad_ventas;
      if (totalMesEl) totalMesEl.textContent = App.formatCurrency(ingresosMes.total_general);
      if (totalMesQtyEl) totalMesQtyEl.textContent = `${totalMesQty} venta(s) en el mes`;

      if (topProductos.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="table-empty"><p>Sin ventas este mes</p></td></tr>';
      } else {
        tbody.innerHTML = topProductos.map((p, i) => `
          <tr style="border-bottom:1px solid #cbd5e1;">
            <td><span class="badge badge-primary">${i + 1}</span></td>
            <td>
              <div class="font-bold">${App.escapeHtml(p.nombre)}</div>
              ${p.codigo_barras ? `<div class="text-muted" style="font-size:11px;">${App.escapeHtml(p.codigo_barras)}</div>` : ''}
            </td>
            <td class="text-right font-bold">${App.formatQty(p.total_vendido)}</td>
            <td class="text-right text-primary font-bold">${App.formatCurrency(p.total_facturado)}</td>
          </tr>
        `).join('');
      }

      this.stockCriticoItems = Array.isArray(stockCritico) ? stockCritico : [];
      this.renderStockCritico();
    } catch (error) {
      if (reqId === this._requestSeq) {
        Toast.error('Error al cargar el dashboard: ' + error.message);
      }
    }
  },
};