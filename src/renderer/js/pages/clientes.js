// ============================================================
// src/renderer/js/pages/clientes.js
// CRUD de Clientes con tabla + modal y control de roles
// ============================================================

window.Pages = window.Pages || {};

window.Pages.clientes = {
  pagina: 1,
  limite: 50,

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
    await this.loadData();

    // Buscar
    let searchTimeout;
    document.getElementById('search-clientes').addEventListener('input', (e) => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => this.loadData(e.target.value, true), 300);
    });

    // Nuevo
    document.getElementById('btn-nuevo-cliente').addEventListener('click', () => {
      this.openForm();
    });

    // Delegación de eventos en tabla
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

      document.getElementById('clientes-pagination').innerHTML = App.paginationHTML(resultado);
      App.bindPagination('clientes-pagination', (accion) => {
        this.pagina += accion === 'next' ? 1 : -1;
        this.loadData();
      });

      if (clientes.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="table-empty"><p>No se encontraron clientes</p></td></tr>';
        return;
      }

      tbody.innerHTML = clientes.map(c => `
        <tr>
          <td class="font-bold">${App.escapeHtml(c.nombre)}</td>
          <td>${c.telefono ? App.escapeHtml(c.telefono) : '<span class="text-muted">—</span>'}</td>
          <td class="truncate" style="max-width:200px;">${c.direccion ? App.escapeHtml(c.direccion) : '<span class="text-muted">—</span>'}</td>
          <td><span class="font-mono">${c.cuit_dni ? App.escapeHtml(c.cuit_dni) : '<span class="text-muted">—</span>'}</span></td>
          <td class="text-right">
            <div class="table-actions" style="justify-content:flex-end;">
              <button class="btn btn-ghost btn-sm" data-action="edit" data-id="${c.id}" title="Editar">
                ${App.icons.edit}
              </button>
              ${isAdmin ? `
                <button class="btn btn-ghost btn-sm" data-action="delete" data-id="${c.id}" data-nombre="${App.escapeHtml(c.nombre)}" title="Eliminar">
                  ${App.icons.trash}
                </button>
              ` : ''}
            </div>
          </td>
        </tr>
      `).join('');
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

    Modal.open({
      title: id ? 'Editar Cliente' : 'Nuevo Cliente',
      body: `
        <div class="form-group">
          <label class="form-label">Nombre *</label>
          <input type="text" id="form-nombre" class="form-input" value="${App.escapeHtml(data.nombre || '')}" placeholder="Nombre completo">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Teléfono</label>
            <input type="text" id="form-telefono" class="form-input" value="${App.escapeHtml(data.telefono || '')}" placeholder="Ej: 351-1234567">
          </div>
          <div class="form-group">
            <label class="form-label">CUIT / DNI</label>
            <input type="text" id="form-cuit" class="form-input" value="${App.escapeHtml(data.cuit_dni || '')}" placeholder="Ej: 20-12345678-9">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Dirección</label>
          <input type="text" id="form-direccion" class="form-input" value="${App.escapeHtml(data.direccion || '')}" placeholder="Calle y número">
        </div>
      `,
      saveText: id ? 'Actualizar' : 'Crear Cliente',
      onSave: async () => {
        const formData = {
          nombre: document.getElementById('form-nombre').value,
          telefono: document.getElementById('form-telefono').value,
          cuit_dni: document.getElementById('form-cuit').value,
          direccion: document.getElementById('form-direccion').value,
        };

        if (!formData.nombre.trim()) {
          Toast.warning('El nombre es obligatorio.');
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
      onOpen: () => document.getElementById('form-nombre').focus(),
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