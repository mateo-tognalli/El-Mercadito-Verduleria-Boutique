// ============================================================
// src/renderer/js/pages/reportes.js
// Reportes financieros, rankings Top 10, gráficos Chart.js y exportación Excel/PDF
// ============================================================

window.Pages = window.Pages || {};

window.Pages.reportes = {
  _requestSeq: 0,
  vistaGraficos: false,
  lastData: null,
  charts: {},
  _outsideClickHandler: null,

  _fmtFecha(valor, fallback = '-') {
    if (!valor) return fallback;
    return typeof formatearFechaAR === 'function' ? formatearFechaAR(valor) : valor;
  },

  _fmtFechaArchivo(valor, fallback = '') {
    if (!valor) return fallback;
    return typeof formatearFechaArchivoAR === 'function'
      ? formatearFechaArchivoAR(valor)
      : String(valor).replace(/\//g, '-');
  },

  render() {
    return `
      <style>
        #reportes-page .rep-kpi-grid {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 12px;
          margin-bottom: 14px;
        }
        @media (max-width: 1180px) {
          #reportes-page .rep-kpi-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
        #reportes-page .rep-kpi-box {
          background: var(--surface, #ffffff);
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          padding: 13px 15px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        #reportes-page .rep-kpi-label {
          font-size: 12px;
          font-weight: 600;
          color: var(--text-secondary);
        }
        #reportes-page .rep-kpi-value {
          font-size: 20px;
          font-weight: 800;
          color: var(--text);
          line-height: 1.2;
        }
        #reportes-page .rep-kpi-sub {
          font-size: 11.5px;
          color: var(--text-secondary);
        }
        #reportes-page .rep-table th {
          padding: 10px 14px;
          font-size: 12.5px;
          border-bottom: 1.5px solid #94a3b8;
        }
        #reportes-page .rep-table td {
          padding: 9px 14px;
          font-size: 13px;
          border-bottom: 1px solid #cbd5e1;
        }
        #reportes-page .rep-table tbody tr:last-child td {
          border-bottom: none;
        }
        #reportes-page .rep-charts-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }
        @media (max-width: 1024px) {
          #reportes-page .rep-charts-grid {
            grid-template-columns: 1fr;
          }
        }
        #reportes-page .rep-chart-wrap {
          position: relative;
          height: 290px;
          width: 100%;
          padding: 14px;
          box-sizing: border-box;
        }
        #rep-export-menu {
          position: absolute;
          right: 0;
          top: calc(100% + 6px);
          min-width: 190px;
          background: var(--surface, #ffffff);
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          box-shadow: 0 10px 25px rgba(15, 23, 42, 0.14);
          padding: 6px;
          z-index: 50;
          display: none;
          flex-direction: column;
          gap: 4px;
        }
        #rep-export-menu.open {
          display: flex;
        }
        .rep-export-option {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          padding: 8px 10px;
          border: none;
          background: transparent;
          border-radius: 7px;
          font-size: 13px;
          font-weight: 600;
          color: var(--text);
          cursor: pointer;
          text-align: left;
        }
        .rep-export-option:hover {
          background: rgba(22, 163, 74, 0.09);
          color: var(--primary);
        }
      </style>

      <div class="page-container" id="reportes-page">
        <div class="page-header">
          <div class="page-header-left">
            <div class="page-header-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
              </svg>
            </div>
            <div>
              <h1 class="page-title">Reportes y Rentabilidad</h1>
              <p class="page-subtitle">Ingresos por período, rankings Top 10 y análisis gráfico</p>
            </div>
          </div>

          <div class="page-header-actions" style="display:flex; align-items:center; gap:10px;">
            <button type="button" class="btn btn-secondary" id="btn-toggle-vista"
                    style="height:38px; display:inline-flex; align-items:center; gap:7px;">
              📊 Ver Gráficos
            </button>

            <div style="position:relative;" id="rep-export-wrapper">
              <button type="button" class="btn btn-primary" id="btn-exportar-menu"
                      style="height:38px; display:inline-flex; align-items:center; gap:7px;">
                ${App.icons.download} Exportar ▾
              </button>
              <div id="rep-export-menu">
                <button type="button" class="rep-export-option" id="btn-exportar-excel">
                  📗 Exportar Excel (.xlsx)
                </button>
                <button type="button" class="rep-export-option" id="btn-exportar-pdf">
                  📄 Exportar PDF (.pdf)
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Barra de filtros compartida para Listas y Gráficos -->
        <div class="card mb-3">
          <div class="card-body" style="padding:12px 14px 14px 14px;">
            <div class="filter-bar" style="display:flex; align-items:flex-end; flex-wrap:wrap; gap:10px; width:100%;">
              <div style="flex:1 1 140px; min-width:135px; display:flex; flex-direction:column; gap:4px;">
                <label for="rep-desde" style="font-size:11.5px; font-weight:600; color:var(--text-secondary); line-height:1.2;">
                  Fecha desde
                </label>
                <input type="date" id="rep-desde" class="form-input"
                       style="width:100%; height:36px; margin:0; box-sizing:border-box;">
              </div>

              <div style="flex:1 1 140px; min-width:135px; display:flex; flex-direction:column; gap:4px;">
                <label for="rep-hasta" style="font-size:11.5px; font-weight:600; color:var(--text-secondary); line-height:1.2;">
                  Fecha hasta
                </label>
                <input type="date" id="rep-hasta" class="form-input"
                       style="width:100%; height:36px; margin:0; box-sizing:border-box;">
              </div>

              <div style="flex:1 1 140px; min-width:135px; display:flex; flex-direction:column; gap:4px;">
                <label for="rep-periodo" style="font-size:11.5px; font-weight:600; color:var(--text-secondary); line-height:1.2;">
                  Período
                </label>
                <select id="rep-periodo" class="form-select"
                        style="width:100%; height:36px; margin:0; box-sizing:border-box;">
                  <option value="semana" selected>1 Semana</option>
                  <option value="mes">1 Mes</option>
                  <option value="anio">1 Año</option>
                </select>
              </div>

              <div style="flex:1 1 145px; min-width:140px; display:flex; flex-direction:column; gap:4px;">
                <label for="rep-terminal" style="font-size:11.5px; font-weight:600; color:var(--text-secondary); line-height:1.2;">
                  Caja / Vendedor
                </label>
                <select id="rep-terminal" class="form-select"
                        style="width:100%; height:36px; margin:0; box-sizing:border-box;">
                  <option value="TODAS">Todas las Cajas</option>
                </select>
              </div>

              <div style="flex:1 1 145px; min-width:140px; display:flex; flex-direction:column; gap:4px;">
                <label for="rep-metodo" style="font-size:11.5px; font-weight:600; color:var(--text-secondary); line-height:1.2;">
                  Método de pago
                </label>
                <select id="rep-metodo" class="form-select"
                        style="width:100%; height:36px; margin:0; box-sizing:border-box;">
                  <option value="TODOS">Todos los Medios</option>
                  <option value="Efectivo">Efectivo</option>
                  <option value="Transferencia">Transferencia</option>
                </select>
              </div>

              <div style="display:inline-flex; align-items:center; gap:8px; flex-shrink:0;">
                <button type="button" class="btn btn-primary btn-sm" id="btn-aplicar-reporte"
                        style="height:36px; padding:0 14px; display:inline-flex; align-items:center; justify-content:center; gap:6px; white-space:nowrap;">
                  ${App.icons.filter} Filtrar
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-limpiar-reportes"
                        style="height:36px; padding:0 14px; display:inline-flex; align-items:center; justify-content:center; gap:6px; white-space:nowrap;">
                  ${App.icons.x} Limpiar
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Sección 1: Ingresos por período (siempre visible en Listas y Gráficos) -->
        <div class="card mb-3">
          <div class="card-header" style="display:flex; align-items:center; justify-content:space-between;">
            <span class="card-title">💰 Ingresos por período</span>
            <span id="rep-rango-texto" style="font-size:12.5px; color:var(--text-secondary); font-weight:600;"></span>
          </div>
          <div class="card-body">
            <div class="rep-kpi-grid">
              <div class="rep-kpi-box" style="border-left:4px solid #2563eb;">
                <span class="rep-kpi-label">Total Ventas</span>
                <span class="rep-kpi-value" id="rep-total-ventas">0</span>
                <span class="rep-kpi-sub">Operaciones realizadas</span>
              </div>

              <div class="rep-kpi-box" style="border-left:4px solid #16a34a;">
                <span class="rep-kpi-label">Ingresos Totales</span>
                <span class="rep-kpi-value" id="rep-ingresos-totales" style="color:#15803d;">$ 0,00</span>
                <span class="rep-kpi-sub" id="rep-ganancia-sub">Ganancia neta: $ 0,00</span>
              </div>

              <div class="rep-kpi-box" style="border-left:4px solid #0891b2;">
                <span class="rep-kpi-label">Promedio por Venta</span>
                <span class="rep-kpi-value" id="rep-promedio-venta">$ 0,00</span>
                <span class="rep-kpi-sub" id="rep-margen-sub">Margen neto: 0.0%</span>
              </div>

              <div class="rep-kpi-box" style="border-left:4px solid #d97706;">
                <span class="rep-kpi-label">Venta Mínima</span>
                <span class="rep-kpi-value" id="rep-venta-minima">$ 0,00</span>
                <span class="rep-kpi-sub">Ticket más bajo del período</span>
              </div>

              <div class="rep-kpi-box" style="border-left:4px solid #7c3aed;">
                <span class="rep-kpi-label">Venta Máxima</span>
                <span class="rep-kpi-value" id="rep-venta-maxima">$ 0,00</span>
                <span class="rep-kpi-sub">Ticket más alto del período</span>
              </div>
            </div>

            <div style="display:flex; flex-wrap:wrap; gap:16px; padding-top:10px; border-top:1px solid #e2e8f0; font-size:12.5px; color:var(--text-secondary);">
              <span>Costo Mercadería (CMV): <strong id="rep-cmv" style="color:var(--text);">$ 0,00</strong></span>
              <span>•</span>
              <span>Ganancia Neta Real: <strong id="rep-ganancia" style="color:#15803d;">$ 0,00</strong></span>
              <span>•</span>
              <span>Capital en Stock: <strong id="rep-stock-valor" style="color:var(--text);">$ 0,00</strong></span>
            </div>
          </div>
        </div>

        <!-- VISTA NORMAL (LISTAS) -->
        <div id="rep-vista-listas">
          <div class="dashboard-grid" style="margin-bottom:16px;">
            <div class="card">
              <div class="card-header"><span class="card-title">🏆 Top 10 Productos Más Vendidos</span></div>
              <div class="card-body" style="padding:0;">
                <table class="rep-table">
                  <thead>
                    <tr>
                      <th style="width:44px;">#</th>
                      <th>Producto</th>
                      <th class="text-right">Unid.</th>
                      <th class="text-right">Ingresos</th>
                      <th class="text-right">Ganancia</th>
                    </tr>
                  </thead>
                  <tbody id="rep-tabla-productos"></tbody>
                </table>
              </div>
            </div>

            <div class="card">
              <div class="card-header"><span class="card-title">🖥️ Top 10 Vendedores (Caja)</span></div>
              <div class="card-body" style="padding:0;">
                <table class="rep-table">
                  <thead>
                    <tr>
                      <th style="width:44px;">#</th>
                      <th>Caja / Vendedor</th>
                      <th class="text-right">Ventas</th>
                      <th class="text-right">Promedio</th>
                      <th class="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody id="rep-tabla-terminales"></tbody>
                </table>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header"><span class="card-title">💳 Ingresos por Método de Pago</span></div>
            <div class="card-body" style="padding:0;">
              <table class="rep-table">
                <thead>
                  <tr>
                    <th>Método de Pago</th>
                    <th class="text-right">Operaciones</th>
                    <th class="text-right">Total Recaudado</th>
                  </tr>
                </thead>
                <tbody id="rep-tabla-metodos"></tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- VISTA GRÁFICOS (CHART.JS) -->
        <div id="rep-vista-graficos" style="display:none;">
          <div class="rep-charts-grid">
            <div class="card">
              <div class="card-header"><span class="card-title">📈 Evolución de Ingresos por Período</span></div>
              <div class="rep-chart-wrap">
                <canvas id="chart-ingresos-periodo"></canvas>
              </div>
            </div>

            <div class="card">
              <div class="card-header"><span class="card-title">🏆 Top 10 Productos Más Vendidos (Unidades)</span></div>
              <div class="rep-chart-wrap">
                <canvas id="chart-top-productos"></canvas>
              </div>
            </div>

            <div class="card">
              <div class="card-header"><span class="card-title">🖥️ Top 10 Vendedores (Caja)</span></div>
              <div class="rep-chart-wrap">
                <canvas id="chart-top-vendedores"></canvas>
              </div>
            </div>

            <div class="card">
              <div class="card-header"><span class="card-title">💳 Distribución por Método de Pago</span></div>
              <div class="rep-chart-wrap">
                <canvas id="chart-metodos-pago"></canvas>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  applyPeriodRange(periodo = 'semana') {
    const hoy = new Date();
    let desde;

    if (periodo === 'mes') {
      const targetYear = hoy.getFullYear();
      const targetMonth = hoy.getMonth() - 1;
      const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
      desde = new Date(targetYear, targetMonth, Math.min(hoy.getDate(), maxDay));
    } else if (periodo === 'anio') {
      const targetYear = hoy.getFullYear() - 1;
      const targetMonth = hoy.getMonth();
      const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
      desde = new Date(targetYear, targetMonth, Math.min(hoy.getDate(), maxDay));
    } else {
      desde = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 7);
    }

    const desdeEl = document.getElementById('rep-desde');
    const hastaEl = document.getElementById('rep-hasta');
    const periodoEl = document.getElementById('rep-periodo');

    if (desdeEl) desdeEl.value = App.toLocalDateInput(desde);
    if (hastaEl) hastaEl.value = App.toLocalDateInput(hoy);
    if (periodoEl) periodoEl.value = ['semana', 'mes', 'anio'].includes(periodo) ? periodo : 'semana';
  },

  async init() {
    this.vistaGraficos = false;
    this.lastData = null;
    this.applyPeriodRange('semana');

    await this.loadData();

    const desdeInput = document.getElementById('rep-desde');
    const hastaInput = document.getElementById('rep-hasta');
    const periodoSelect = document.getElementById('rep-periodo');
    const terminalSelect = document.getElementById('rep-terminal');
    const metodoSelect = document.getElementById('rep-metodo');

    const aplicarFiltros = () => {
      if (desdeInput.value && hastaInput.value && desdeInput.value > hastaInput.value) {
        hastaInput.value = desdeInput.value;
      }
      this.loadData();
    };

    periodoSelect.addEventListener('change', () => {
      this.applyPeriodRange(periodoSelect.value);
      this.loadData();
    });

    desdeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        aplicarFiltros();
      }
    });

    hastaInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        aplicarFiltros();
      }
    });

    terminalSelect.addEventListener('change', () => this.loadData());
    metodoSelect.addEventListener('change', () => this.loadData());

    document.getElementById('btn-aplicar-reporte').addEventListener('click', aplicarFiltros);

    document.getElementById('btn-limpiar-reportes').addEventListener('click', () => {
      this.applyPeriodRange('semana');
      terminalSelect.value = 'TODAS';
      metodoSelect.value = 'TODOS';
      this.loadData();
    });

    // Alternar Vista Listas / Vista Gráficos
    document.getElementById('btn-toggle-vista').addEventListener('click', () => {
      this.toggleVista();
    });

    // Menú desplegable Exportar (Excel / PDF)
    const exportMenu = document.getElementById('rep-export-menu');
    const exportWrapper = document.getElementById('rep-export-wrapper');

    document.getElementById('btn-exportar-menu').addEventListener('click', (e) => {
      e.stopPropagation();
      exportMenu.classList.toggle('open');
    });

    this._outsideClickHandler = (e) => {
      if (exportWrapper && !exportWrapper.contains(e.target)) {
        exportMenu.classList.remove('open');
      }
    };
    document.addEventListener('click', this._outsideClickHandler);

    document.getElementById('btn-exportar-excel').addEventListener('click', async () => {
      exportMenu.classList.remove('open');
      await this.exportarExcel();
    });

    document.getElementById('btn-exportar-pdf').addEventListener('click', async () => {
      exportMenu.classList.remove('open');
      await this.exportarPDF();
    });
  },

  destroy() {
    this._requestSeq += 1;
    this.destroyCharts();
    if (this._outsideClickHandler) {
      document.removeEventListener('click', this._outsideClickHandler);
      this._outsideClickHandler = null;
    }
  },

  destroyCharts() {
    Object.values(this.charts).forEach((chart) => {
      if (chart && typeof chart.destroy === 'function') {
        chart.destroy();
      }
    });
    this.charts = {};
  },

  toggleVista() {
    if (!this.vistaGraficos && typeof Chart === 'undefined') {
      Toast.warning('Chart.js no está cargado. Verificá vendor/chart.umd.js en index.html.');
      return;
    }

    this.vistaGraficos = !this.vistaGraficos;
    const listasEl = document.getElementById('rep-vista-listas');
    const graficosEl = document.getElementById('rep-vista-graficos');
    const toggleBtn = document.getElementById('btn-toggle-vista');

    if (this.vistaGraficos) {
      listasEl.style.display = 'none';
      graficosEl.style.display = 'block';
      toggleBtn.innerHTML = '📋 Ver Listas';
      if (this.lastData) this.renderCharts(this.lastData);
    } else {
      graficosEl.style.display = 'none';
      listasEl.style.display = 'block';
      toggleBtn.innerHTML = '📊 Ver Gráficos';
    }
  },

  getFiltros() {
    return {
      fechaDesde: document.getElementById('rep-desde')?.value || '',
      fechaHasta: document.getElementById('rep-hasta')?.value || '',
      terminalId: document.getElementById('rep-terminal')?.value || 'TODAS',
      metodoPago: document.getElementById('rep-metodo')?.value || 'TODOS',
    };
  },

  async loadData() {
    const reqId = ++this._requestSeq;
    const btnActualizar = document.getElementById('btn-aplicar-reporte');
    if (btnActualizar) btnActualizar.disabled = true;

    try {
      const filtros = this.getFiltros();
      const data = await window.api.reportes.resumen(filtros);
      if (reqId !== this._requestSeq || !data.ok) return;

      this.lastData = data;
      const { kpis, porTerminal, topProductos, porMetodo, inventario, terminales } = data;

      const rangoEl = document.getElementById('rep-rango-texto');
      if (rangoEl) {
        const desdeTxt = this._fmtFecha(filtros.fechaDesde, 'Inicio');
        const hastaTxt = this._fmtFecha(filtros.fechaHasta, 'Hoy');
        rangoEl.textContent = `${desdeTxt} al ${hastaTxt}`;
      }

      const termSelect = document.getElementById('rep-terminal');
      const prevTerm = termSelect.value || 'TODAS';
      const listaTerminales = Array.isArray(terminales) ? [...terminales] : [];
      if (prevTerm !== 'TODAS' && !listaTerminales.includes(prevTerm)) {
        listaTerminales.push(prevTerm);
      }
      termSelect.innerHTML =
        '<option value="TODAS">Todas las Cajas</option>' +
        listaTerminales
          .map(
            (t) =>
              `<option value="${App.escapeHtml(t)}" ${t === prevTerm ? 'selected' : ''}>${App.escapeHtml(t)}</option>`
          )
          .join('');

      // KPIs de Ingresos por período
      document.getElementById('rep-total-ventas').textContent = String(kpis.cantidad_ventas);
      document.getElementById('rep-ingresos-totales').textContent = App.formatCurrency(kpis.facturacion_neta);
      document.getElementById('rep-promedio-venta').textContent = App.formatCurrency(kpis.ticket_promedio);
      document.getElementById('rep-venta-minima').textContent = App.formatCurrency(kpis.venta_minima);
      document.getElementById('rep-venta-maxima').textContent = App.formatCurrency(kpis.venta_maxima);

      const margenPct =
        kpis.facturacion_neta > 0
          ? ((kpis.ganancia_neta / kpis.facturacion_neta) * 100).toFixed(1)
          : '0.0';

      document.getElementById('rep-ganancia-sub').textContent =
        `Ganancia neta: ${App.formatCurrency(kpis.ganancia_neta)}`;
      document.getElementById('rep-margen-sub').textContent = `Margen neto: ${margenPct}%`;

      document.getElementById('rep-cmv').textContent = App.formatCurrency(kpis.costo_mercaderia);
      const gananciaEl = document.getElementById('rep-ganancia');
      gananciaEl.textContent = App.formatCurrency(kpis.ganancia_neta);
      gananciaEl.style.color = kpis.ganancia_neta < 0 ? 'var(--danger)' : '#15803d';
      document.getElementById('rep-stock-valor').textContent = App.formatCurrency(inventario.valor_costo);

      // Tabla Top 10 Productos más vendidos
      const tbodyProd = document.getElementById('rep-tabla-productos');
      tbodyProd.innerHTML =
        topProductos.length === 0
          ? '<tr><td colspan="5" class="table-empty"><p>Sin productos vendidos en el período</p></td></tr>'
          : topProductos
            .map((p, i) => {
              const gananciaClass = p.ganancia < 0 ? 'text-danger' : 'text-success';
              return `
                  <tr>
                    <td class="font-bold">${i + 1}</td>
                    <td class="font-bold">${App.escapeHtml(p.producto_nombre)}</td>
                    <td class="text-right font-bold">${App.formatQty(p.unidades_vendidas)}</td>
                    <td class="text-right">${App.formatCurrency(p.ingresos)}</td>
                    <td class="text-right font-bold ${gananciaClass}">${App.formatCurrency(p.ganancia)}</td>
                  </tr>
                `;
            })
            .join('');

      // Tabla Top 10 Vendedores (Caja)
      const tbodyTerm = document.getElementById('rep-tabla-terminales');
      tbodyTerm.innerHTML =
        porTerminal.length === 0
          ? '<tr><td colspan="5" class="table-empty"><p>Sin operaciones en el período</p></td></tr>'
          : porTerminal
            .map(
              (t, i) => `
                  <tr>
                    <td class="font-bold">${i + 1}</td>
                    <td class="font-bold">${App.escapeHtml(t.terminal_id)}</td>
                    <td class="text-right">${t.operaciones}</td>
                    <td class="text-right">${App.formatCurrency(t.ticket_promedio)}</td>
                    <td class="text-right font-bold text-primary">${App.formatCurrency(t.total)}</td>
                  </tr>
                `
            )
            .join('');

      // Tabla Métodos de Pago
      const tbodyMetodos = document.getElementById('rep-tabla-metodos');
      tbodyMetodos.innerHTML =
        porMetodo.length === 0
          ? '<tr><td colspan="3" class="table-empty"><p>Sin operaciones en el período</p></td></tr>'
          : porMetodo
            .map(
              (m) => `
                  <tr>
                    <td class="font-bold">${m.metodo_pago === 'Efectivo' ? '💵' : '📱'} ${App.escapeHtml(m.metodo_pago)}</td>
                    <td class="text-right">${m.operaciones}</td>
                    <td class="text-right font-bold">${App.formatCurrency(m.total)}</td>
                  </tr>
                `
            )
            .join('');

      if (this.vistaGraficos && typeof Chart !== 'undefined') {
        this.renderCharts(data);
      }
    } catch (err) {
      if (reqId === this._requestSeq) {
        Toast.error('Error al cargar reportes: ' + err.message);
      }
    } finally {
      if (reqId === this._requestSeq && btnActualizar) {
        btnActualizar.disabled = false;
      }
    }
  },

  renderCharts(data) {
    if (typeof Chart === 'undefined') return;
    this.destroyCharts();

    const { serieTemporal, topProductos, porTerminal, porMetodo } = data;
    const palette = ['#16a34a', '#2563eb', '#d97706', '#7c3aed', '#0891b2', '#dc2626', '#059669', '#4f46e5', '#ea580c', '#0d9488'];

    // 1. Gráfico Ingresos por período (fechas en formato argentino DD/MM/AAAA)
    const ctxIngresos = document.getElementById('chart-ingresos-periodo');
    if (ctxIngresos) {
      this.charts.ingresos = new Chart(ctxIngresos, {
        type: 'bar',
        data: {
          labels: serieTemporal.length ? serieTemporal.map((s) => this._fmtFecha(s.etiqueta)) : ['Sin datos'],
          datasets: [
            {
              label: 'Ingresos ($)',
              data: serieTemporal.length ? serieTemporal.map((s) => s.ingresos) : [0],
              backgroundColor: 'rgba(22, 163, 74, 0.78)',
              borderColor: '#15803d',
              borderWidth: 1,
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: { display: false },
          },
          scales: {
            y: { beginAtZero: true },
          },
        },
      });
    }

    // 2. Gráfico Top 10 Productos más vendidos (barras horizontales)
    const ctxProductos = document.getElementById('chart-top-productos');
    if (ctxProductos) {
      this.charts.productos = new Chart(ctxProductos, {
        type: 'bar',
        data: {
          labels: topProductos.length
            ? topProductos.map((p) =>
              p.producto_nombre.length > 24
                ? p.producto_nombre.slice(0, 24) + '…'
                : p.producto_nombre
            )
            : ['Sin datos'],
          datasets: [
            {
              label: 'Unidades vendidas',
              data: topProductos.length ? topProductos.map((p) => p.unidades_vendidas) : [0],
              backgroundColor: palette,
              borderRadius: 6,
            },
          ],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: { display: false },
          },
          scales: {
            x: { beginAtZero: true },
          },
        },
      });
    }

    // 3. Gráfico Top 10 Vendedores (Caja)
    const ctxVendedores = document.getElementById('chart-top-vendedores');
    if (ctxVendedores) {
      this.charts.vendedores = new Chart(ctxVendedores, {
        type: 'bar',
        data: {
          labels: porTerminal.length ? porTerminal.map((t) => t.terminal_id) : ['Sin datos'],
          datasets: [
            {
              label: 'Total Facturado ($)',
              data: porTerminal.length ? porTerminal.map((t) => t.total) : [0],
              backgroundColor: 'rgba(37, 99, 235, 0.8)',
              borderColor: '#1d4ed8',
              borderWidth: 1,
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: { display: false },
          },
          scales: {
            y: { beginAtZero: true },
          },
        },
      });
    }

    // 4. Gráfico Métodos de Pago
    const ctxMetodos = document.getElementById('chart-metodos-pago');
    if (ctxMetodos) {
      this.charts.metodos = new Chart(ctxMetodos, {
        type: 'doughnut',
        data: {
          labels: porMetodo.length ? porMetodo.map((m) => m.metodo_pago) : ['Sin datos'],
          datasets: [
            {
              data: porMetodo.length ? porMetodo.map((m) => m.total) : [1],
              backgroundColor: ['#16a34a', '#2563eb', '#d97706', '#7c3aed'],
              borderWidth: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: { position: 'bottom' },
          },
        },
      });
    }
  },

  async exportarExcel() {
    const btnMenu = document.getElementById('btn-exportar-menu');
    if (btnMenu) btnMenu.disabled = true;
    try {
      const res = await window.api.reportes.exportarExcel(this.getFiltros());
      if (res.ok) Toast.success('Archivo Excel guardado correctamente.');
    } catch (err) {
      Toast.error('Error al exportar Excel: ' + err.message);
    } finally {
      if (btnMenu) btnMenu.disabled = false;
    }
  },

  async exportarPDF() {
    if (!this.lastData) {
      Toast.warning('Esperá a que carguen los datos del reporte.');
      return;
    }

    const btnMenu = document.getElementById('btn-exportar-menu');
    if (btnMenu) btnMenu.disabled = true;

    try {
      const filtros = this.getFiltros();
      const { kpis, topProductos, porTerminal, porMetodo } = this.lastData;

      const desdeAR = this._fmtFecha(filtros.fechaDesde, 'Inicio');
      const hastaAR = this._fmtFecha(filtros.fechaHasta, 'Hoy');

      const kpisHtml = `
        <div class="kpi-grid">
          <div class="kpi"><span>Total Ventas</span><strong>${kpis.cantidad_ventas}</strong></div>
          <div class="kpi"><span>Ingresos Totales</span><strong>${App.formatCurrency(kpis.facturacion_neta)}</strong></div>
          <div class="kpi"><span>Promedio por Venta</span><strong>${App.formatCurrency(kpis.ticket_promedio)}</strong></div>
          <div class="kpi"><span>Venta Mínima</span><strong>${App.formatCurrency(kpis.venta_minima)}</strong></div>
          <div class="kpi"><span>Venta Máxima</span><strong>${App.formatCurrency(kpis.venta_maxima)}</strong></div>
        </div>
        <div class="sub-kpis">
          CMV: <strong>${App.formatCurrency(kpis.costo_mercaderia)}</strong> &nbsp;|&nbsp;
          Ganancia Neta Real: <strong>${App.formatCurrency(kpis.ganancia_neta)}</strong>
        </div>
      `;

      let contenidoHtml = '';

      if (this.vistaGraficos) {
        const imgIngresos = document.getElementById('chart-ingresos-periodo')?.toDataURL('image/png', 1.0) || '';
        const imgProductos = document.getElementById('chart-top-productos')?.toDataURL('image/png', 1.0) || '';
        const imgVendedores = document.getElementById('chart-top-vendedores')?.toDataURL('image/png', 1.0) || '';
        const imgMetodos = document.getElementById('chart-metodos-pago')?.toDataURL('image/png', 1.0) || '';

        contenidoHtml = `
          <div class="charts-grid">
            <div class="chart-box">
              <h3>Evolución de Ingresos por Período</h3>
              ${imgIngresos ? `<img src="${imgIngresos}" />` : ''}
            </div>
            <div class="chart-box">
              <h3>Top 10 Productos Más Vendidos</h3>
              ${imgProductos ? `<img src="${imgProductos}" />` : ''}
            </div>
            <div class="chart-box">
              <h3>Top 10 Vendedores (Caja)</h3>
              ${imgVendedores ? `<img src="${imgVendedores}" />` : ''}
            </div>
            <div class="chart-box">
              <h3>Distribución por Método de Pago</h3>
              ${imgMetodos ? `<img src="${imgMetodos}" />` : ''}
            </div>
          </div>
        `;
      } else {
        const filasProductos = topProductos.length
          ? topProductos
            .map(
              (p, i) => `
              <tr>
                <td>${i + 1}</td>
                <td>${App.escapeHtml(p.producto_nombre)}</td>
                <td class="num">${App.formatQty(p.unidades_vendidas)}</td>
                <td class="num">${App.formatCurrency(p.ingresos)}</td>
                <td class="num">${App.formatCurrency(p.ganancia)}</td>
              </tr>`
            )
            .join('')
          : '<tr><td colspan="5">Sin productos vendidos en el período</td></tr>';

        const filasCajas = porTerminal.length
          ? porTerminal
            .map(
              (t, i) => `
              <tr>
                <td>${i + 1}</td>
                <td>${App.escapeHtml(t.terminal_id)}</td>
                <td class="num">${t.operaciones}</td>
                <td class="num">${App.formatCurrency(t.ticket_promedio)}</td>
                <td class="num">${App.formatCurrency(t.total)}</td>
              </tr>`
            )
            .join('')
          : '<tr><td colspan="5">Sin operaciones en el período</td></tr>';

        const filasMetodos = porMetodo.length
          ? porMetodo
            .map(
              (m) => `
              <tr>
                <td>${App.escapeHtml(m.metodo_pago)}</td>
                <td class="num">${m.operaciones}</td>
                <td class="num">${App.formatCurrency(m.total)}</td>
              </tr>`
            )
            .join('')
          : '<tr><td colspan="3">Sin operaciones en el período</td></tr>';

        contenidoHtml = `
          <h2>Top 10 Productos Más Vendidos</h2>
          <table>
            <thead>
              <tr><th>#</th><th>Producto</th><th class="num">Unid.</th><th class="num">Ingresos</th><th class="num">Ganancia</th></tr>
            </thead>
            <tbody>${filasProductos}</tbody>
          </table>

          <h2>Top 10 Vendedores (Caja)</h2>
          <table>
            <thead>
              <tr><th>#</th><th>Caja / Vendedor</th><th class="num">Ventas</th><th class="num">Promedio</th><th class="num">Total</th></tr>
            </thead>
            <tbody>${filasCajas}</tbody>
          </table>

          <h2>Ingresos por Método de Pago</h2>
          <table>
            <thead>
              <tr><th>Método</th><th class="num">Operaciones</th><th class="num">Total Recaudado</th></tr>
            </thead>
            <tbody>${filasMetodos}</tbody>
          </table>
        `;
      }

      const modoLabel = this.vistaGraficos ? 'Gráficos' : 'Listas';
      const htmlPDF = `
        <html>
          <head>
            <meta charset="utf-8">
            <title>Reporte de Ventas (${modoLabel})</title>
            <style>
              * { box-sizing: border-box; margin: 0; padding: 0; }
              @page { size: A4; margin: 14mm; }
              body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; font-size: 12px; }
              .header { border-bottom: 2px solid #16a34a; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; }
              .header h1 { font-size: 20px; color: #15803d; }
              .meta { font-size: 11px; color: #475569; text-align: right; }
              .kpi-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 8px; }
              .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; }
              .kpi span { display: block; font-size: 10px; color: #64748b; }
              .kpi strong { font-size: 13px; color: #0f172a; }
              .sub-kpis { font-size: 11px; color: #334155; margin-bottom: 14px; padding: 6px 10px; background: #f8fafc; border-radius: 6px; }
              h2 { font-size: 13px; color: #0f172a; margin: 14px 0 6px 0; }
              table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
              th { background: #16a34a; color: #fff; text-align: left; padding: 6px 8px; font-size: 11px; }
              td { padding: 6px 8px; border-bottom: 1px solid #cbd5e1; font-size: 11px; }
              .num { text-align: right; }
              .charts-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
              .chart-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; page-break-inside: avoid; }
              .chart-box h3 { font-size: 12px; margin-bottom: 8px; color: #0f172a; }
              .chart-box img { width: 100%; height: auto; display: block; }
            </style>
          </head>
          <body>
            <div class="header">
              <div>
                <h1>Reporte de Ventas y Rentabilidad (${modoLabel})</h1>
                <div>Período: <strong>${desdeAR}</strong> al <strong>${hastaAR}</strong></div>
              </div>
              <div class="meta">
                <div>Caja: <strong>${App.escapeHtml(filtros.terminalId)}</strong></div>
                <div>Método: <strong>${App.escapeHtml(filtros.metodoPago)}</strong></div>
              </div>
            </div>
            ${kpisHtml}
            ${contenidoHtml}
          </body>
        </html>
      `;

      const sufijo = this.vistaGraficos ? 'Graficos' : 'Listas';
      const desdeArchivo = this._fmtFechaArchivo(filtros.fechaDesde, 'inicio');
      const hastaArchivo = this._fmtFechaArchivo(filtros.fechaHasta, 'hoy');

      const res = await window.api.impresion.generarPDF({
        html: htmlPDF,
        filename: `Reporte_${sufijo}_${desdeArchivo}_a_${hastaArchivo}.pdf`,
      });

      if (res?.success) Toast.success('Reporte PDF generado correctamente.');
    } catch (err) {
      Toast.error('Error al exportar PDF: ' + err.message);
    } finally {
      if (btnMenu) btnMenu.disabled = false;
    }
  },
};