// ============================================================
// src/renderer/js/pages/clientes.js
// CRUD de Clientes con validación de Nombre (sin números) y Teléfono/CUIT numéricos
// ============================================================

window.Pages = window.Pages || {};

window.Pages.clientes = {
  pagina: 1,
  limite: 50,
  busqueda: '',
  _searchTimeout: null,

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
      <div class="page-container">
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
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Teléfono</th>
                <th>Dirección</th>
                <th>CUIT/DNI</th>
                <th class="text-right">Acciones</th>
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
    await this.loadData();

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
  },

  async loadData(busqueda = null, resetPagina = false) {
    if (busqueda !== null) this.busqueda = busqueda;
    if (resetPagina) this.pagina = 1;

    const isAdmin = App.isAdmin();

    try {
      const resultado = await window.api.clientes.listar({
        busqueda: this.busqueda || '',
        pagina: this.pagina,
        limite: this.limite,
      });
      const clientes = resultado.items;
      const tbody = document.getElementById('clientes-tbody');
      const pagEl = document.getElementById('clientes-pagination');
      if (!tbody) return;

      if (pagEl) {
        pagEl.innerHTML = App.paginationHTML(resultado);
        App.bindPagination('clientes-pagination', (accion) => {
          this.pagina += accion === 'next' ? 1 : -1;
          this.loadData();
        });
      }

      if (clientes.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="table-empty"><p>No se encontraron clientes</p></td></tr>';
        return;
      }

      tbody.innerHTML = clientes.map(c => {
        const nombreFormateado = this.capitalizarNombreCompleto(c.nombre);
        return `
          <tr>
            <td class="font-bold">${App.escapeHtml(nombreFormateado)}</td>
            <td>${c.telefono ? App.escapeHtml(c.telefono) : '<span class="text-muted">—</span>'}</td>
            <td class="truncate" style="max-width:200px;">${c.direccion ? App.escapeHtml(c.direccion) : '<span class="text-muted">—</span>'}</td>
            <td>${c.cuit_dni ? `<span class="font-bold">${App.escapeHtml(c.cuit_dni)}</span>` : '<span class="text-muted">—</span>'}</td>
            <td class="text-right">
              <div class="table-actions" style="justify-content:flex-end;">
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
      Toast.error('Error al cargar clientes: ' + error.message);
    }
  },

  async openForm(id = null) {
    let data = { nombre: '', telefono: '', direccion: '', cuit_dni: '' };

    if (id) {
      try {
        data = await window.api.clientes.obtener(id);
      } catch (error) {
        Toast.error('Error al cargar cliente: ' + error.message);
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
          Toast.error(error.message);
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
          Toast.error(error.message);
        }
      },
      'Eliminar'
    );
  },
};