// ============================================================
// src/renderer/js/pages/historial.js
// Historial de ventas con filtros reactivos, paginación y comprobante
// ============================================================

window.Pages = window.Pages || {};

window.Pages.historial = {
  pagina: 1,
  limite: 10,
  _requestSeq: 0,
  _numeroTimeout: null,
  _unsubscribeCluster: null,

  redondearMoneda(valor) {
    const num = Number(valor) || 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
  },

  _fmtFechaHora(valor) {
    if (typeof formatearFechaHoraAR === 'function') {
      return formatearFechaHoraAR(valor);
    }
    return App.formatDateTime(valor);
  },

  render() {
    return `
      <style>
        #historial-page input[type="number"]::-webkit-outer-spin-button,
        #historial-page input[type="number"]::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        #historial-page input[type="number"] {
          -moz-appearance: textfield;
          appearance: textfield;
        }
        #historial-table {
          width: 100%;
          border-collapse: collapse;
        }
        #historial-table th {
          padding: 12px 14px 9px 14px;
          font-size: 13px;
          vertical-align: middle;
          border-bottom: 1.5px solid #94a3b8;
        }
        #historial-table tbody td {
          padding: 8px 14px;
          font-size: 13.5px;
          vertical-align: middle;
          border-bottom: 1px solid #cbd5e1;
        }
        #historial-table tbody tr:last-child td {
          border-bottom: none;
        }
        #historial-table .table-actions .btn {
          padding: 3px 7px;
          min-height: 26px;
        }
      </style>
      <div class="page-container" id="historial-page" style="padding-bottom:8px;">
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
          <div class="table-toolbar" style="padding:12px 14px 14px 14px; border-bottom:1px solid #cbd5e1;">
            <div class="filter-bar" style="display:flex; align-items:flex-end; flex-wrap:wrap; gap:10px; width:100%;">
              <div style="flex:1 1 140px; min-width:135px; display:flex; flex-direction:column; gap:4px;">
                <label for="filter-fecha-desde" style="font-size:11.5px; font-weight:600; color:var(--text-secondary); line-height:1.2;">
                  Fecha desde
                </label>
                <input type="date" id="filter-fecha-desde" class="form-input"
                       style="width:100%; height:36px; margin:0; box-sizing:border-box;">
              </div>

              <div style="flex:1 1 140px; min-width:135px; display:flex; flex-direction:column; gap:4px;">
                <label for="filter-fecha-hasta" style="font-size:11.5px; font-weight:600; color:var(--text-secondary); line-height:1.2;">
                  Fecha hasta
                </label>
                <input type="date" id="filter-fecha-hasta" class="form-input"
                       style="width:100%; height:36px; margin:0; box-sizing:border-box;">
              </div>

              <div style="flex:1 1 140px; min-width:135px; display:flex; flex-direction:column; gap:4px;">
                <label for="filter-periodo" style="font-size:11.5px; font-weight:600; color:var(--text-secondary); line-height:1.2;">
                  Período
                </label>
                <select id="filter-periodo" class="form-select"
                        style="width:100%; height:36px; margin:0; box-sizing:border-box;">
                  <option value="semana" selected>1 Semana</option>
                  <option value="mes">1 Mes</option>
                  <option value="anio">1 Año</option>
                </select>
              </div>

              <div style="flex:1 1 140px; min-width:135px; display:flex; flex-direction:column; gap:4px;">
                <label for="filter-numero" style="font-size:11.5px; font-weight:600; color:var(--text-secondary); line-height:1.2;">
                  Nº de comprobante
                </label>
                <input type="number" id="filter-numero" class="form-input" placeholder="Ej: 125" min="1"
                       style="width:100%; height:36px; margin:0; box-sizing:border-box;">
              </div>

              <div style="flex:1 1 140px; min-width:135px; display:flex; flex-direction:column; gap:4px;">
                <label for="filter-metodo" style="font-size:11.5px; font-weight:600; color:var(--text-secondary); line-height:1.2;">
                  Método de pago
                </label>
                <select id="filter-metodo" class="form-select"
                        style="width:100%; height:36px; margin:0; box-sizing:border-box;">
                  <option value="">Todos los métodos</option>
                  <option value="Efectivo">Efectivo</option>
                  <option value="Transferencia">Transferencia</option>
                </select>
              </div>

              <div style="display:inline-flex; align-items:center; gap:8px; flex-shrink:0;">
                <button type="button" class="btn btn-primary btn-sm" id="btn-filtrar-historial"
                        style="height:36px; padding:0 14px; display:inline-flex; align-items:center; justify-content:center; gap:6px; white-space:nowrap;">
                  ${App.icons.filter} Filtrar
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-limpiar-filtros"
                        style="height:36px; padding:0 14px; display:inline-flex; align-items:center; justify-content:center; gap:6px; white-space:nowrap;">
                  ${App.icons.x} Limpiar
                </button>
              </div>
            </div>
          </div>

          <table id="historial-table">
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

    const desdeEl = document.getElementById('filter-fecha-desde');
    const hastaEl = document.getElementById('filter-fecha-hasta');
    const periodoEl = document.getElementById('filter-periodo');

    if (desdeEl) desdeEl.value = App.toLocalDateInput(desde);
    if (hastaEl) hastaEl.value = App.toLocalDateInput(hoy);
    if (periodoEl) periodoEl.value = ['semana', 'mes', 'anio'].includes(periodo) ? periodo : 'semana';
  },

  async init() {
    this.pagina = 1;
    this.limite = 10;
    this.applyPeriodRange('semana');

    await this.loadData();

    if (this._unsubscribeCluster) {
      this._unsubscribeCluster();
      this._unsubscribeCluster = null;
    }
    if (window.api?.cluster?.onDatosActualizados) {
      this._unsubscribeCluster = window.api.cluster.onDatosActualizados((entity) => {
        if (['ventas', 'facturas_arca', 'clientes', 'all'].includes(entity)) {
          this.loadData(false);
        }
      });
    }

    const desdeInput = document.getElementById('filter-fecha-desde');
    const hastaInput = document.getElementById('filter-fecha-hasta');
    const periodoSelect = document.getElementById('filter-periodo');
    const numeroInput = document.getElementById('filter-numero');
    const metodoSelect = document.getElementById('filter-metodo');

    const aplicarFiltros = () => {
      if (desdeInput.value && hastaInput.value && desdeInput.value > hastaInput.value) {
        hastaInput.value = desdeInput.value;
      }
      this.loadData(true);
    };

    periodoSelect.addEventListener('change', () => {
      this.applyPeriodRange(periodoSelect.value);
      this.loadData(true);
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

    document.getElementById('btn-filtrar-historial').addEventListener('click', aplicarFiltros);

    document.getElementById('btn-limpiar-filtros').addEventListener('click', () => {
      clearTimeout(this._numeroTimeout);
      this.applyPeriodRange('semana');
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
    this._requestSeq += 1;
    if (this._unsubscribeCluster) {
      this._unsubscribeCluster();
      this._unsubscribeCluster = null;
    }
  },

  renderPagination(resultado) {
    const container = document.getElementById('historial-pagination');
    if (!container) return;

    const totalPaginas = Math.max(1, Number(resultado.totalPaginas) || 1);
    const paginaActual = Math.min(Math.max(1, Number(resultado.pagina) || this.pagina), totalPaginas);

    const esPrimera = paginaActual <= 1;
    const esUltima = paginaActual >= totalPaginas;

    container.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:8px; padding:9px 14px; border-top:1px solid #cbd5e1;">
        <label for="historial-page-size" style="font-size:13px; font-weight:600; color:var(--text-secondary); white-space:nowrap;">
          N° de páginas
        </label>
        <select id="historial-page-size" class="form-select"
                style="width:auto; min-width:66px; height:32px; padding:0 8px; font-size:13px;">
          ${[10, 15, 20, 25, 30]
        .map((n) => `<option value="${n}" ${n === this.limite ? 'selected' : ''}>${n}</option>`)
        .join('')}
        </select>

        <button type="button" class="btn btn-secondary btn-sm" id="pag-btn-primera" ${esPrimera ? 'disabled' : ''}
                style="height:32px; padding:0 10px; white-space:nowrap;">
          « Primera
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="pag-btn-anterior" ${esPrimera ? 'disabled' : ''}
                style="height:32px; padding:0 12px; white-space:nowrap;">
          Anterior
        </button>

        <span style="font-size:13px; padding:0 6px; white-space:nowrap;">
          Página <strong>${paginaActual}</strong> de <strong>${totalPaginas}</strong>
        </span>

        <input type="number" id="pag-ir-input" class="form-input" min="1" max="${totalPaginas}"
               placeholder="Pág." ${totalPaginas <= 1 ? 'disabled' : ''}
               style="width:68px; height:32px; padding:0 8px; font-size:13px; text-align:center;">

        <button type="button" class="btn btn-secondary btn-sm" id="pag-btn-siguiente" ${esUltima ? 'disabled' : ''}
                style="height:32px; padding:0 12px; white-space:nowrap;">
          Siguiente
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="pag-btn-ultima" ${esUltima ? 'disabled' : ''}
                style="height:32px; padding:0 10px; white-space:nowrap;">
          Última »
        </button>
      </div>
    `;

    document.getElementById('historial-page-size')?.addEventListener('change', (e) => {
      this.limite = Number(e.target.value) || 10;
      this.loadData(true);
    });

    document.getElementById('pag-btn-primera')?.addEventListener('click', () => {
      if (this.pagina > 1) {
        this.pagina = 1;
        this.loadData();
      }
    });

    document.getElementById('pag-btn-anterior')?.addEventListener('click', () => {
      if (this.pagina > 1) {
        this.pagina -= 1;
        this.loadData();
      }
    });

    document.getElementById('pag-btn-siguiente')?.addEventListener('click', () => {
      if (this.pagina < totalPaginas) {
        this.pagina += 1;
        this.loadData();
      }
    });

    document.getElementById('pag-btn-ultima')?.addEventListener('click', () => {
      if (this.pagina < totalPaginas) {
        this.pagina = totalPaginas;
        this.loadData();
      }
    });

    const pageInput = document.getElementById('pag-ir-input');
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
      if (e.key === 'Enter') {
        e.preventDefault();
        irAPagina();
      }
    });
    pageInput?.addEventListener('change', irAPagina);
  },

  async loadData(resetPagina = false) {
    if (resetPagina) this.pagina = 1;
    const reqId = ++this._requestSeq;

    try {
      const filtros = {
        fecha_desde: document.getElementById('filter-fecha-desde')?.value || undefined,
        fecha_hasta: document.getElementById('filter-fecha-hasta')?.value || undefined,
        numero: document.getElementById('filter-numero')?.value || undefined,
        metodo_pago: document.getElementById('filter-metodo')?.value || undefined,
        pagina: this.pagina,
        limite: this.limite,
      };

      const resultado = await window.api.ventas.listar(filtros);
      if (reqId !== this._requestSeq) return;

      const totalPaginas = Math.max(1, Number(resultado.totalPaginas) || 1);
      if (this.pagina > totalPaginas) {
        this.pagina = totalPaginas;
        return this.loadData(false);
      }

      const ventas = resultado.items;
      const tbody = document.getElementById('historial-tbody');
      if (!tbody) return;

      this.renderPagination(resultado);

      if (ventas.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="table-empty"><p>No se encontraron ventas con esos filtros</p></td></tr>';
        return;
      }

      tbody.innerHTML = ventas
        .map((v) => {
          const badgeClass = v.metodo_pago === 'Efectivo' ? 'badge-success' : 'badge-info';
          const arcaBadge = v.cae
            ? `<span class="badge badge-primary" style="margin-left:6px; font-size:10.5px;" title="CAE: ${App.escapeHtml(v.cae)}">ARCA</span>`
            : '';
          return `
            <tr>
              <td><span class="font-bold">#${v.id}</span>${arcaBadge}</td>
              <td>${this._fmtFechaHora(v.fecha)}</td>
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
        })
        .join('');
    } catch (error) {
      if (reqId === this._requestSeq) {
        Toast.error('Error al cargar historial: ' + error.message);
      }
    }
  },

  async verDetalle(ventaId) {
    try {
      const venta = await window.api.ventas.obtener(ventaId);

      const itemsHtml = venta.items
        .map(
          (item) => `
        <tr>
          <td>${App.escapeHtml(item.producto_nombre)}</td>
          <td class="font-mono" style="font-size:12px;">${item.codigo_barras ? App.escapeHtml(item.codigo_barras) : '—'}</td>
          <td class="text-right">${App.formatQty(item.cantidad)}</td>
          <td class="text-right">${App.formatCurrency(item.precio_unitario)}</td>
          <td class="text-right font-bold">${App.formatCurrency(item.subtotal)}</td>
        </tr>
      `
        )
        .join('');

      const subtotal = this.redondearMoneda(venta.subtotal != null ? parseFloat(venta.subtotal) : parseFloat(venta.total));
      const interesPct = parseFloat(venta.interes_pct) || 0;
      const descuentoPct = parseFloat(venta.descuento_pct) || 0;
      const interesAmount = this.redondearMoneda(subtotal * (interesPct / 100));
      const descuentoAmount = this.redondearMoneda(subtotal * (descuentoPct / 100));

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

      const arcaHtml = venta.cae
        ? `<div style="margin-top:10px; padding:8px 12px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; font-size:12.5px; color:#166534;">
             <strong>Factura Electrónica ARCA:</strong> Tipo ${App.escapeHtml(String(venta.cbte_tipo || ''))}
             ${String(venta.pto_vta || 0).padStart(4, '0')}-${String(venta.cbte_nro || 0).padStart(8, '0')}
             &nbsp;•&nbsp; <strong>CAE:</strong> <span class="font-mono">${App.escapeHtml(venta.cae)}</span>
           </div>`
        : '';

      Modal.open({
        title: `Venta #${venta.id}`,
        size: 'lg',
        body: `
          <div class="d-flex justify-between mb-2" style="gap:24px; flex-wrap:wrap;">
            <div>
              <span class="text-muted">Fecha:</span><br>
              <strong>${this._fmtFechaHora(venta.fecha)}</strong>
            </div>
            <div>
              <span class="text-muted">Cliente:</span><br>
              <strong>${App.escapeHtml(venta.cliente_nombre || 'Consumidor Final')}</strong>
            </div>
            <div>
              <span class="text-muted">Caja:</span><br>
              <strong>${App.escapeHtml(venta.terminal_id || 'SIN ASIGNAR')}</strong>
            </div>
            <div>
              <span class="text-muted">Método:</span><br>
              <span class="badge ${venta.metodo_pago === 'Efectivo' ? 'badge-success' : 'badge-info'}">
                ${App.escapeHtml(venta.metodo_pago || '')}
              </span>
            </div>
          </div>

          ${arcaHtml}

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