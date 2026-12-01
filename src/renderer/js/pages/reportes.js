window.Pages = window.Pages || {};

window.Pages.reportes = {
  render() {
    return `
      <div class="page-container">
        <div class="page-header">
          <div class="page-header-left">
            <div class="page-header-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
              </svg>
            </div>
            <div>
              <h1 class="page-title">Reportes y Rentabilidad</h1>
              <p class="page-subtitle">Análisis financiero, ventas por caja y exportación contable</p>
            </div>
          </div>
          <div class="page-header-actions">
            <button class="btn btn-primary" id="btn-exportar-excel">
              ${App.icons.download} Exportar Excel
            </button>
          </div>
        </div>

        <div class="card mb-3">
          <div class="card-body">
            <div class="filter-bar">
              <input type="date" id="rep-desde" class="form-input" title="Desde">
              <input type="date" id="rep-hasta" class="form-input" title="Hasta">
              <select id="rep-terminal" class="form-select">
                <option value="TODAS">Todas las Cajas</option>
              </select>
              <select id="rep-metodo" class="form-select">
                <option value="TODOS">Todos los Medios</option>
                <option value="Efectivo">Efectivo</option>
                <option value="Transferencia">Transferencia</option>
              </select>
              <button class="btn btn-primary btn-sm" id="btn-aplicar-reporte">
                ${App.icons.filter} Actualizar
              </button>
            </div>
          </div>
        </div>

        <div class="metrics-grid">
          <div class="metric-card accent-green">
            <div class="metric-label">Facturación Neta</div>
            <div class="metric-value" id="rep-facturacion">$ 0,00</div>
            <div class="metric-sub" id="rep-ops">0 operaciones</div>
          </div>
          <div class="metric-card accent-orange">
            <div class="metric-label">Costo Mercadería (CMV)</div>
            <div class="metric-value" id="rep-cmv">$ 0,00</div>
            <div class="metric-sub">Costo de reposición vendido</div>
          </div>
          <div class="metric-card accent-blue">
            <div class="metric-label">Ganancia Neta Real</div>
            <div class="metric-value" id="rep-ganancia">$ 0,00</div>
            <div class="metric-sub" id="rep-margen">Margen: 0%</div>
          </div>
          <div class="metric-card accent-red">
            <div class="metric-label">Capital en Stock</div>
            <div class="metric-value" id="rep-stock-valor">$ 0,00</div>
            <div class="metric-sub" id="rep-ticket-prom">Ticket prom: $ 0</div>
          </div>
        </div>

        <div class="dashboard-grid">
          <div class="card">
            <div class="card-header"><span class="card-title">🖥️ Ventas por Caja / Terminal</span></div>
            <div class="card-body" style="padding:0;">
              <table>
                <thead>
                  <tr>
                    <th>Caja</th>
                    <th class="text-right">Operaciones</th>
                    <th class="text-right">Total Facturado</th>
                  </tr>
                </thead>
                <tbody id="rep-tabla-terminales"></tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <div class="card-header"><span class="card-title">🏆 Ranking de Productos Más Rentables</span></div>
            <div class="card-body" style="padding:0;">
              <table>
                <thead>
                  <tr>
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
        </div>
      </div>
    `;
  },

  async init() {
    const hoy = new Date();
    const primerDia = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    document.getElementById('rep-desde').value = App.toLocalDateInput(primerDia);
    document.getElementById('rep-hasta').value = App.toLocalDateInput(hoy);

    await this.loadData();

    document.getElementById('btn-aplicar-reporte').addEventListener('click', () => this.loadData());
    document.getElementById('btn-exportar-excel').addEventListener('click', async () => {
      try {
        const res = await window.api.reportes.exportarExcel(this.getFiltros());
        if (res.ok) Toast.success('Archivo Excel guardado correctamente.');
      } catch (err) {
        Toast.error('Error al exportar Excel: ' + err.message);
      }
    });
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
    try {
      const data = await window.api.reportes.resumen(this.getFiltros());
      if (!data.ok) return;

      const { kpis, porTerminal, topProductos, inventario, terminales } = data;

      const termSelect = document.getElementById('rep-terminal');
      const prevTerm = termSelect.value;
      termSelect.innerHTML = '<option value="TODAS">Todas las Cajas</option>' +
        terminales.map((t) => `<option value="${App.escapeHtml(t)}" ${t === prevTerm ? 'selected' : ''}>${App.escapeHtml(t)}</option>`).join('');

      document.getElementById('rep-facturacion').textContent = App.formatCurrency(kpis.facturacion_neta);
      document.getElementById('rep-ops').textContent = `${kpis.cantidad_ventas} venta(s) completadas`;
      document.getElementById('rep-cmv').textContent = App.formatCurrency(kpis.costo_mercaderia);
      document.getElementById('rep-ganancia').textContent = App.formatCurrency(kpis.ganancia_neta);

      const margenPct = kpis.facturacion_neta > 0
        ? ((kpis.ganancia_neta / kpis.facturacion_neta) * 100).toFixed(1)
        : '0.0';
      document.getElementById('rep-margen').textContent = `Margen neto: ${margenPct}%`;
      document.getElementById('rep-stock-valor').textContent = App.formatCurrency(inventario.valor_costo);
      document.getElementById('rep-ticket-prom').textContent = `Ticket prom: ${App.formatCurrency(kpis.ticket_promedio)}`;

      const tbodyTerm = document.getElementById('rep-tabla-terminales');
      tbodyTerm.innerHTML = porTerminal.length === 0
        ? '<tr><td colspan="3" class="table-empty"><p>Sin operaciones en el período</p></td></tr>'
        : porTerminal.map((t) => `
            <tr>
              <td class="font-bold">${App.escapeHtml(t.terminal_id)}</td>
              <td class="text-right">${t.operaciones}</td>
              <td class="text-right font-bold text-primary">${App.formatCurrency(t.total)}</td>
            </tr>
          `).join('');

      const tbodyProd = document.getElementById('rep-tabla-productos');
      tbodyProd.innerHTML = topProductos.length === 0
        ? '<tr><td colspan="4" class="table-empty"><p>Sin productos vendidos</p></td></tr>'
        : topProductos.map((p) => `
            <tr>
              <td class="font-bold">${App.escapeHtml(p.producto_nombre)}</td>
              <td class="text-right">${App.formatQty(p.unidades_vendidas)}</td>
              <td class="text-right">${App.formatCurrency(p.ingresos)}</td>
              <td class="text-right font-bold text-success">${App.formatCurrency(p.ganancia)}</td>
            </tr>
          `).join('');
    } catch (err) {
      Toast.error('Error al cargar reportes: ' + err.message);
    }
  },
};