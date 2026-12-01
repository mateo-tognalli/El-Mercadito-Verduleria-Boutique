// ============================================================
// src/renderer/js/pages/proveedores.js
// CRUD de Proveedores con tabla + modal
// ============================================================

window.Pages = window.Pages || {};

window.Pages.proveedores = {
  pagina: 1,
  limite: 50,

  render() {
    return `
      <div class="page-container">
        <div class="page-header">
          <div class="page-header-left">
            <div class="page-header-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="1" y="3" width="15" height="13" rx="2"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
                <circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>
              </svg>
            </div>
            <div>
              <h1 class="page-title">Proveedores</h1>
              <p class="page-subtitle">Gestión de proveedores</p>
            </div>
          </div>
          <div class="page-header-actions">
            <button class="btn btn-primary" id="btn-nuevo-proveedor">
              ${App.icons.plus} Nuevo Proveedor
            </button>
          </div>
        </div>

        <div class="table-container">
          <div class="table-toolbar">
            <div class="search-bar">
              <span class="search-icon">${App.icons.search}</span>
              <input type="text" id="search-proveedores" class="form-input"
                     placeholder="Buscar por razón social, contacto o CUIT...">
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Razón Social</th>
                <th>Contacto</th>
                <th>Teléfono</th>
                <th>CUIT</th>
                <th class="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody id="proveedores-tbody">
              <tr><td colspan="5" class="table-empty"><p>Cargando...</p></td></tr>
            </tbody>
          </table>
          <div id="proveedores-pagination"></div>
        </div>
      </div>
    `;
  },

  async init() {
    await this.loadData();

    let searchTimeout;
    document.getElementById('search-proveedores').addEventListener('input', (e) => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => this.loadData(e.target.value, true), 300);
    });

    document.getElementById('btn-nuevo-proveedor').addEventListener('click', () => {
      this.openForm();
    });

    document.getElementById('proveedores-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      if (btn.dataset.action === 'edit') {
        this.openForm(id);
      } else if (btn.dataset.action === 'delete') {
        this.deleteProveedor(id, btn.dataset.nombre || '');
      }
    });
  },

  async loadData(busqueda = null, resetPagina = false) {
    if (busqueda !== null) this.busqueda = busqueda;
    if (resetPagina) this.pagina = 1;

    try {
      const resultado = await window.api.proveedores.listar({
        busqueda: this.busqueda || '',
        pagina: this.pagina,
        limite: this.limite,
      });
      const proveedores = resultado.items;
      const tbody = document.getElementById('proveedores-tbody');

      document.getElementById('proveedores-pagination').innerHTML = App.paginationHTML(resultado);
      App.bindPagination('proveedores-pagination', (accion) => {
        this.pagina += accion === 'next' ? 1 : -1;
        this.loadData();
      });

      if (proveedores.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="table-empty"><p>No se encontraron proveedores</p></td></tr>';
        return;
      }

      tbody.innerHTML = proveedores.map(p => `
        <tr>
          <td class="font-bold">${App.escapeHtml(p.razon_social)}</td>
          <td>${p.contacto ? App.escapeHtml(p.contacto) : '<span class="text-muted">—</span>'}</td>
          <td>${p.telefono ? App.escapeHtml(p.telefono) : '<span class="text-muted">—</span>'}</td>
          <td><span class="font-mono">${p.cuit ? App.escapeHtml(p.cuit) : '<span class="text-muted">—</span>'}</span></td>
          <td class="text-right">
            <div class="table-actions" style="justify-content:flex-end;">
              <button class="btn btn-ghost btn-sm" data-action="edit" data-id="${p.id}" title="Editar">
                ${App.icons.edit}
              </button>
              <button class="btn btn-ghost btn-sm" data-action="delete" data-id="${p.id}" data-nombre="${App.escapeHtml(p.razon_social)}" title="Eliminar">
                ${App.icons.trash}
              </button>
            </div>
          </td>
        </tr>
      `).join('');
    } catch (error) {
      Toast.error('Error al cargar proveedores: ' + error.message);
    }
  },

  async openForm(id = null) {
    let data = { razon_social: '', contacto: '', telefono: '', cuit: '', observaciones: '' };

    if (id) {
      try {
        data = await window.api.proveedores.obtener(id);
      } catch (error) {
        Toast.error('Error al cargar proveedor: ' + error.message);
        return;
      }
    }

    Modal.open({
      title: id ? 'Editar Proveedor' : 'Nuevo Proveedor',
      body: `
        <div class="form-group">
          <label class="form-label">Razón Social *</label>
          <input type="text" id="form-razon" class="form-input" value="${App.escapeHtml(data.razon_social || '')}" placeholder="Nombre de la empresa">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Contacto</label>
            <input type="text" id="form-contacto" class="form-input" value="${App.escapeHtml(data.contacto || '')}" placeholder="Persona de contacto">
          </div>
          <div class="form-group">
            <label class="form-label">Teléfono</label>
            <input type="text" id="form-telefono" class="form-input" value="${App.escapeHtml(data.telefono || '')}" placeholder="Ej: 351-1234567">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">CUIT</label>
          <input type="text" id="form-cuit" class="form-input" value="${App.escapeHtml(data.cuit || '')}" placeholder="Ej: 30-12345678-9">
        </div>
        <div class="form-group">
          <label class="form-label">Observaciones</label>
          <textarea id="form-obs" class="form-textarea" placeholder="Notas adicionales">${App.escapeHtml(data.observaciones || '')}</textarea>
        </div>
      `,
      saveText: id ? 'Actualizar' : 'Crear Proveedor',
      onSave: async () => {
        const formData = {
          razon_social: document.getElementById('form-razon').value,
          contacto: document.getElementById('form-contacto').value,
          telefono: document.getElementById('form-telefono').value,
          cuit: document.getElementById('form-cuit').value,
          observaciones: document.getElementById('form-obs').value,
        };

        if (!formData.razon_social.trim()) {
          Toast.warning('La razón social es obligatoria.');
          return;
        }

        Modal.setLoading(true);
        try {
          if (id) {
            await window.api.proveedores.actualizar({ id, ...formData });
            Toast.success('Proveedor actualizado correctamente.');
          } else {
            await window.api.proveedores.crear(formData);
            Toast.success('Proveedor creado correctamente.');
          }
          Modal.close();
          this.loadData();
        } catch (error) {
          Toast.error(error.message);
          Modal.setLoading(false);
        }
      },
      onOpen: () => document.getElementById('form-razon').focus(),
    });
  },

  deleteProveedor(id, nombre) {
    Modal.confirm(
      'Eliminar Proveedor',
      `¿Estás seguro de eliminar a <strong>${App.escapeHtml(nombre)}</strong>?`,
      async () => {
        try {
          await window.api.proveedores.eliminar(id);
          Toast.success('Proveedor eliminado.');
          this.loadData();
        } catch (error) {
          Toast.error(error.message);
        }
      },
      'Eliminar'
    );
  },
};
