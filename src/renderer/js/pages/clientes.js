// ============================================================
// src/renderer/js/pages/clientes.js
// CRUD de Clientes con paginación avanzada y validaciones
// ============================================================

window.Pages = window.Pages || {};

window.Pages.clientes = {
  pagina: 1,
  limite: 10,
  busqueda: '',
  _requestSeq: 0,
  _searchTimeout: null,
  _unsubscribeCluster: null,

  soloDigitos(valor, maxLen = 20) {
    return String(valor || '').replace(/\D/g, '').slice(0, maxLen);
  },

  sinNumeros(valor) {
    return String(valor || '').replace(/\d/g, '');
  },

  capitalizarNombreCompleto(valor) {
    const limpio = this.sinNumeros(valor).replace(/\s+/g, ' ').trim();
    if (!limpio) return '';
    return limpio
      .toLocaleLowerCase('es-AR')
      .replace(/(^|\s)(\p{L})/gu, (_m, sep, letra) => sep + letra.toLocaleUpperCase('es-AR'));
  },

  formatearNombreEnVivo(valor) {
    return this.sinNumeros(valor).replace(
      /(\p{L})(\p{L}*)/gu,
      (_m, primera, resto) => primera.toLocaleUpperCase('es-AR') + resto.toLocaleLowerCase('es-AR')
    );
  },

  bindSoloNumeros(inputId, maxLen = 20) {
    const input = document.getElementById(inputId);
    if (!input) return;

    input.addEventListener('input', () => {
      const limpio = this.soloDigitos(input.value, maxLen);
      if (input.value !== limpio) {
        input.value = limpio;
      }
    });

    input.addEventListener('paste', (e) => {
      e.preventDefault();
      const textoPegado = (e.clipboardData || window.clipboardData)?.getData('text') || '';
      const limpio = this.soloDigitos(textoPegado, maxLen);
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? input.value.length;
      input.value = (input.value.slice(0, start) + limpio + input.value.slice(end)).slice(0, maxLen);
    });
  },

  bindNombreCapitalizado(inputId) {
    const input = document.getElementById(inputId);
    if (!input) return;

    input.addEventListener('keydown', (e) => {
      if (/^\d$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
      }
    });

    input.addEventListener('input', () => {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const formateado = this.formatearNombreEnVivo(input.value);
      if (input.value !== formateado) {
        input.value = formateado;
        if (start !== null && end !== null) {
          input.setSelectionRange(start, end);
        }
      }
    });

    input.addEventListener('blur', () => {
      input.value = this.capitalizarNombreCompleto(input.value);
    });
  },

  render() {
    return `
      <style>
        #clientes-page {
          padding-bottom: 14px;
        }
        #clientes-page .table-toolbar {
          padding: 11px 16px;
        }
        #clientes-table th {
          padding: 9px 14px;
          font-size: 12px;
          vertical-align: middle;
        }
        #clientes-table tbody td {
          padding: 8px 14px;
          font-size: 14px;
          vertical-align: middle;
        }
        #clientes-table .table-actions .btn {
          padding: 3px 7px;
          min-height: 26px;
        }
        #clientes-table .table-actions .btn svg {
          width: 17px;
          height: 17px;
        }
      </style>
      <div class="page-container" id="clientes-page">
        <div class="page-header">
          <div class="page-header-left">
            <div class="page-header-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
            </div>
            <div>
              <h1 class="page-title">Clientes</h1>
              <p class="page-subtitle">Gestión de clientes del negocio</p>
            </div>
          </div>
          <div class="page-header-actions">
            <button class="btn btn-primary" id="btn-nuevo-cliente">
              ${App.icons.plus} Nuevo Cliente
            </button>
          </div>
        </div>

        <div class="table-container">
          <div class="table-toolbar">
            <div class="search-bar">
              <span class="search-icon">${App.icons.search}</span>
              <input type="text" id="search-clientes" class="form-input"
                     placeholder="Buscar por nombre, teléfono o CUIT...">
            </div>
          </div>
          <table id="clientes-table" style="width:100%; table-layout:fixed; border-collapse:collapse;">
            <colgroup>
              <col style="width:26%;">
              <col style="width:16%;">
              <col style="width:30%;">
              <col style="width:16%;">
              <col style="width:12%;">
            </colgroup>
            <thead>
              <tr>
                <th style="text-align:left; vertical-align:middle;">Nombre</th>
                <th style="text-align:left; vertical-align:middle;">Teléfono</th>
                <th style="text-align:left; vertical-align:middle;">Dirección</th>
                <th style="text-align:left; vertical-align:middle;">CUIT/DNI</th>
                <th class="text-right" style="vertical-align:middle;">Acciones</th>
              </tr>
            </thead>
            <tbody id="clientes-tbody">
              <tr><td colspan="5" class="table-empty"><p>Cargando...</p></td></tr>
            </tbody>
          </table>
          <div id="clientes-pagination"></div>
        </div>
      </div>
    `;
  },

  async init() {
    this.busqueda = '';
    this.pagina = 1;
    this.limite = 10;

    await this.loadData();

    if (this._unsubscribeCluster) {
      this._unsubscribeCluster();
      this._unsubscribeCluster = null;
    }
    if (window.api?.cluster?.onDatosActualizados) {
      this._unsubscribeCluster = window.api.cluster.onDatosActualizados((entity) => {
        if (entity === 'clientes' || entity === 'all') {
          this.loadData(null, false);
        }
      });
    }

    document.getElementById('search-clientes').addEventListener('input', (e) => {
      clearTimeout(this._searchTimeout);
      this._searchTimeout = setTimeout(() => this.loadData(e.target.value, true), 300);
    });

    document.getElementById('btn-nuevo-cliente').addEventListener('click', () => {
      this.openForm();
    });

    document.getElementById('clientes-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      if (btn.dataset.action === 'edit') {
        this.openForm(id);
      } else if (btn.dataset.action === 'delete' && App.isAdmin()) {
        this.deleteCliente(id, btn.dataset.nombre || '');
      }
    });
  },

  destroy() {
    clearTimeout(this._searchTimeout);
    this._requestSeq += 1;
    if (this._unsubscribeCluster) {
      this._unsubscribeCluster();
      this._unsubscribeCluster = null;
    }
  },

  renderPagination(resultado) {
    const container = document.getElementById('clientes-pagination');
    if (!container) return;

    const totalRegistros = Math.max(0, Number(resultado.total) || 0);
    const totalPaginas = Math.max(1, Number(resultado.totalPaginas) || 1);
    const paginaActual = Math.min(Math.max(1, Number(resultado.pagina) || this.pagina), totalPaginas);

    const esPrimera = paginaActual <= 1;
    const esUltima = paginaActual >= totalPaginas;

    container.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:8px; padding:8px 14px; border-top:1px solid #cbd5e1;">
        <label for="clientes-page-size" style="font-size:13px; font-weight:600; color:var(--text-secondary); white-space:nowrap;">
          N° de páginas
        </label>
        <select id="clientes-page-size" class="form-select"
                style="width:auto; min-width:66px; height:32px; padding:0 8px; font-size:13px;">
          ${[10, 15, 20, 25, 30, 50]
        .map((n) => `<option value="${n}" ${n === this.limite ? 'selected' : ''}>${n}</option>`)
        .join('')}
        </select>

        <button type="button" class="btn btn-secondary btn-sm" id="cli-pag-btn-primera" ${esPrimera ? 'disabled' : ''}
                style="height:32px; padding:0 10px; white-space:nowrap;">
          « Primera
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="cli-pag-btn-anterior" ${esPrimera ? 'disabled' : ''}
                style="height:32px; padding:0 12px; white-space:nowrap;">
          Anterior
        </button>

        <span style="font-size:13px; padding:0 6px; white-space:nowrap;">
          Página <strong>${paginaActual}</strong> de <strong>${totalPaginas}</strong>
          <span class="text-muted" style="font-size:12px;">(${totalRegistros} clientes)</span>
        </span>

        <input type="number" id="cli-pag-ir-input" class="form-input no-spin" min="1" max="${totalPaginas}"
               placeholder="Pág." ${totalPaginas <= 1 ? 'disabled' : ''}
               style="width:68px; height:32px; padding:0 8px; font-size:13px; text-align:center;">

        <button type="button" class="btn btn-secondary btn-sm" id="cli-pag-btn-siguiente" ${esUltima ? 'disabled' : ''}
                style="height:32px; padding:0 12px; white-space:nowrap;">
          Siguiente
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="cli-pag-btn-ultima" ${esUltima ? 'disabled' : ''}
                style="height:32px; padding:0 10px; white-space:nowrap;">
          Última »
        </button>
      </div>
    `;

    document.getElementById('clientes-page-size')?.addEventListener('change', (e) => {
      this.limite = Number(e.target.value) || 10;
      this.loadData(null, true);
    });

    document.getElementById('cli-pag-btn-primera')?.addEventListener('click', () => {
      if (this.pagina > 1) {
        this.pagina = 1;
        this.loadData();
      }
    });

    document.getElementById('cli-pag-btn-anterior')?.addEventListener('click', () => {
      if (this.pagina > 1) {
        this.pagina -= 1;
        this.loadData();
      }
    });

    document.getElementById('cli-pag-btn-siguiente')?.addEventListener('click', () => {
      if (this.pagina < totalPaginas) {
        this.pagina += 1;
        this.loadData();
      }
    });

    document.getElementById('cli-pag-btn-ultima')?.addEventListener('click', () => {
      if (this.pagina < totalPaginas) {
        this.pagina = totalPaginas;
        this.loadData();
      }
    });

    const pageInput = document.getElementById('cli-pag-ir-input');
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

  async loadData(busqueda = null, resetPagina = false) {
    if (busqueda !== null) this.busqueda = busqueda;
    if (resetPagina) this.pagina = 1;

    const reqId = ++this._requestSeq;
    const isAdmin = App.isAdmin();

    try {
      const resultado = await window.api.clientes.listar({
        busqueda: this.busqueda || '',
        pagina: this.pagina,
        limite: this.limite,
      });
      if (reqId !== this._requestSeq) return;

      const totalPaginas = Math.max(1, Number(resultado.totalPaginas) || 1);
      if (this.pagina > totalPaginas) {
        this.pagina = totalPaginas;
        return this.loadData(null, false);
      }

      const clientes = resultado.items || [];
      const tbody = document.getElementById('clientes-tbody');
      if (!tbody) return;

      this.renderPagination(resultado);

      if (clientes.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="table-empty"><p>No se encontraron clientes</p></td></tr>';
        return;
      }

      tbody.innerHTML = clientes.map((c) => {
        const nombreFormateado = this.capitalizarNombreCompleto(c.nombre);
        return `
          <tr>
            <td class="font-bold" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${App.escapeHtml(nombreFormateado)}">${App.escapeHtml(nombreFormateado)}</td>
            <td style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${c.telefono ? App.escapeHtml(c.telefono) : '<span class="text-muted">—</span>'}</td>
            <td style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${App.escapeHtml(c.direccion || '')}">${c.direccion ? App.escapeHtml(c.direccion) : '<span class="text-muted">—</span>'}</td>
            <td style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${c.cuit_dni ? `<span class="font-bold">${App.escapeHtml(c.cuit_dni)}</span>` : '<span class="text-muted">—</span>'}</td>
            <td class="text-right" style="white-space:nowrap;">
              <div class="table-actions" style="display:inline-flex; align-items:center; justify-content:flex-end; gap:4px; margin:0;">
                <button class="btn btn-ghost btn-sm" data-action="edit" data-id="${c.id}" title="Editar">
                  ${App.icons.edit}
                </button>
                ${isAdmin ? `
                  <button class="btn btn-ghost btn-sm" data-action="delete" data-id="${c.id}" data-nombre="${App.escapeHtml(nombreFormateado)}" title="Eliminar">
                    ${App.icons.trash}
                  </button>
                ` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');
    } catch (error) {
      if (reqId === this._requestSeq) {
        Toast.error('Error al cargar clientes: ' + Toast.cleanMessage(error));
      }
    }
  },

  async openForm(id = null) {
    let data = { nombre: '', telefono: '', direccion: '', cuit_dni: '' };

    if (id) {
      try {
        data = await window.api.clientes.obtener(id);
      } catch (error) {
        Toast.error('Error al cargar cliente: ' + Toast.cleanMessage(error));
        return;
      }
    }

    const nombreInicial = this.capitalizarNombreCompleto(data.nombre || '');
    const telefonoLimpio = this.soloDigitos(data.telefono, 20);
    const cuitLimpio = this.soloDigitos(data.cuit_dni, 11);

    Modal.open({
      title: id ? 'Editar Cliente' : 'Nuevo Cliente',
      body: `
        <div class="form-group">
          <label class="form-label">Nombre * (solo letras)</label>
          <input type="text" id="form-nombre" class="form-input" value="${App.escapeHtml(nombreInicial)}" placeholder="Ej: Mateo Fabrizio">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Teléfono (solo números)</label>
            <input type="tel" id="form-telefono" class="form-input" value="${App.escapeHtml(telefonoLimpio)}"
                   placeholder="Ej: 3815123456" inputmode="numeric" pattern="[0-9]*" maxlength="20">
          </div>
          <div class="form-group">
            <label class="form-label">CUIT / DNI (sin guiones)</label>
            <input type="text" id="form-cuit" class="form-input" value="${App.escapeHtml(cuitLimpio)}"
                   placeholder="Ej: 20123456789" inputmode="numeric" pattern="[0-9]*" maxlength="11">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Dirección</label>
          <input type="text" id="form-direccion" class="form-input" value="${App.escapeHtml(data.direccion || '')}" placeholder="Calle y número">
        </div>
      `,
      saveText: id ? 'Actualizar' : 'Crear Cliente',
      onSave: async () => {
        const nombreVal = this.capitalizarNombreCompleto(document.getElementById('form-nombre').value);
        const telefonoVal = this.soloDigitos(document.getElementById('form-telefono').value, 20);
        const cuitVal = this.soloDigitos(document.getElementById('form-cuit').value, 11);

        const formData = {
          nombre: nombreVal,
          telefono: telefonoVal,
          cuit_dni: cuitVal,
          direccion: document.getElementById('form-direccion').value.trim(),
        };

        if (!formData.nombre) {
          Toast.warning('El nombre es obligatorio y no puede contener números.');
          return;
        }
        if (/\d/.test(formData.nombre)) {
          Toast.warning('El nombre del cliente no puede contener números.');
          return;
        }
        if (formData.telefono && (formData.telefono.length < 6 || formData.telefono.length > 20)) {
          Toast.warning('El teléfono debe contener solo números (entre 6 y 20 dígitos).');
          return;
        }
        if (formData.cuit_dni && (formData.cuit_dni.length < 7 || formData.cuit_dni.length > 11)) {
          Toast.warning('El DNI/CUIT debe tener entre 7 y 11 dígitos sin guiones.');
          return;
        }

        Modal.setLoading(true);
        try {
          if (id) {
            await window.api.clientes.actualizar({ id, ...formData });
            Toast.success('Cliente actualizado correctamente.');
          } else {
            await window.api.clientes.crear(formData);
            Toast.success('Cliente creado correctamente.');
          }
          Modal.close();
          this.loadData();
        } catch (error) {
          Toast.error(Toast.cleanMessage(error));
          Modal.setLoading(false);
        }
      },
      onOpen: () => {
        this.bindNombreCapitalizado('form-nombre');
        this.bindSoloNumeros('form-telefono', 20);
        this.bindSoloNumeros('form-cuit', 11);
        document.getElementById('form-nombre')?.focus();
      },
    });
  },

  deleteCliente(id, nombre) {
    if (!App.isAdmin()) return;
    Modal.confirm(
      'Eliminar Cliente',
      `¿Estás seguro de eliminar a <strong>${App.escapeHtml(nombre)}</strong>? Esta acción se puede deshacer desde la base de datos.`,
      async () => {
        try {
          await window.api.clientes.eliminar(id);
          Toast.success('Cliente eliminado.');
          this.loadData();
        } catch (error) {
          Toast.error(Toast.cleanMessage(error));
        }
      },
      'Eliminar'
    );
  },
};