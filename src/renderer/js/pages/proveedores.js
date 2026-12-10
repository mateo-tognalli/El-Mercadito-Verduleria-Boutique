// ============================================================
// src/renderer/js/pages/proveedores.js
// CRUD de Proveedores con validación estricta de teléfono y CUIT
// ============================================================

window.Pages = window.Pages || {};

window.Pages.proveedores = {
  pagina: 1,
  limite: 50,
  busqueda: '',
  _searchTimeout: null,

  soloDigitos(valor, maxLen = 20) {
    return String(valor || '').replace(/\D/g, '').slice(0, maxLen);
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
      const combinado = (input.value.slice(0, start) + limpio + input.value.slice(end)).slice(0, maxLen);
      input.value = combinado;
    });
  },

  render() {
    const isAdmin = App.isAdmin();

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
            ${isAdmin ? `
              <button class="btn btn-primary" id="btn-nuevo-proveedor">
                ${App.icons.plus} Nuevo Proveedor
              </button>
            ` : ''}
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
                ${isAdmin ? '<th class="text-right">Acciones</th>' : ''}
              </tr>
            </thead>
            <tbody id="proveedores-tbody">
              <tr><td colspan="${isAdmin ? 5 : 4}" class="table-empty"><p>Cargando...</p></td></tr>
            </tbody>
          </table>
          <div id="proveedores-pagination"></div>
        </div>
      </div>
    `;
  },

  async init() {
    const isAdmin = App.isAdmin();
    this.busqueda = '';
    this.pagina = 1;

    await this.loadData();

    document.getElementById('search-proveedores').addEventListener('input', (e) => {
      clearTimeout(this._searchTimeout);
      this._searchTimeout = setTimeout(() => this.loadData(e.target.value, true), 300);
    });

    if (isAdmin) {
      document.getElementById('btn-nuevo-proveedor')?.addEventListener('click', () => {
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
    }
  },

  destroy() {
    clearTimeout(this._searchTimeout);
  },

  async loadData(busqueda = null, resetPagina = false) {
    if (busqueda !== null) this.busqueda = busqueda;
    if (resetPagina) this.pagina = 1;

    const isAdmin = App.isAdmin();
    const colCount = isAdmin ? 5 : 4;

    try {
      const resultado = await window.api.proveedores.listar({
        busqueda: this.busqueda || '',
        pagina: this.pagina,
        limite: this.limite,
      });
      const proveedores = resultado.items;
      const tbody = document.getElementById('proveedores-tbody');
      const pagEl = document.getElementById('proveedores-pagination');
      if (!tbody) return;

      if (pagEl) {
        pagEl.innerHTML = App.paginationHTML(resultado);
        App.bindPagination('proveedores-pagination', (accion) => {
          this.pagina += accion === 'next' ? 1 : -1;
          this.loadData();
        });
      }

      if (proveedores.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${colCount}" class="table-empty"><p>No se encontraron proveedores</p></td></tr>`;
        return;
      }

      tbody.innerHTML = proveedores.map(p => `
        <tr>
          <td class="font-bold">${App.escapeHtml(p.razon_social)}</td>
          <td>${p.contacto ? App.escapeHtml(p.contacto) : '<span class="text-muted">—</span>'}</td>
          <td>${p.telefono ? App.escapeHtml(p.telefono) : '<span class="text-muted">—</span>'}</td>
          <td>${p.cuit ? `<span class="font-bold">${App.escapeHtml(p.cuit)}</span>` : '<span class="text-muted">—</span>'}</td>
          ${isAdmin ? `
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
          ` : ''}
        </tr>
      `).join('');
    } catch (error) {
      Toast.error('Error al cargar proveedores: ' + error.message);
    }
  },

  async openForm(id = null) {
    if (!App.isAdmin()) {
      Toast.warning('Solo los administradores pueden crear o editar proveedores.');
      return;
    }

    let data = { razon_social: '', contacto: '', telefono: '', cuit: '', observaciones: '' };

    if (id) {
      try {
        data = await window.api.proveedores.obtener(id);
      } catch (error) {
        Toast.error('Error al cargar proveedor: ' + error.message);
        return;
      }
    }

    const telefonoLimpio = this.soloDigitos(data.telefono, 20);
    const cuitLimpio = this.soloDigitos(data.cuit, 11);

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
            <label class="form-label">Teléfono (solo números)</label>
            <input type="tel" id="form-telefono" class="form-input" value="${App.escapeHtml(telefonoLimpio)}"
                   placeholder="Ej: 3815123456" inputmode="numeric" pattern="[0-9]*" maxlength="20">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">CUIT / DNI (sin guiones)</label>
          <input type="text" id="form-cuit" class="form-input" value="${App.escapeHtml(cuitLimpio)}"
                 placeholder="Ej: 30123456789" inputmode="numeric" pattern="[0-9]*" maxlength="11">
        </div>
        <div class="form-group">
          <label class="form-label">Observaciones</label>
          <textarea id="form-obs" class="form-textarea" placeholder="Notas adicionales">${App.escapeHtml(data.observaciones || '')}</textarea>
        </div>
      `,
      saveText: id ? 'Actualizar' : 'Crear Proveedor',
      onSave: async () => {
        const telefonoVal = this.soloDigitos(document.getElementById('form-telefono').value, 20);
        const cuitVal = this.soloDigitos(document.getElementById('form-cuit').value, 11);

        const formData = {
          razon_social: document.getElementById('form-razon').value.trim(),
          contacto: document.getElementById('form-contacto').value.trim(),
          telefono: telefonoVal,
          cuit: cuitVal,
          observaciones: document.getElementById('form-obs').value.trim(),
        };

        if (!formData.razon_social) {
          Toast.warning('La razón social es obligatoria.');
          return;
        }
        if (formData.telefono && (formData.telefono.length < 6 || formData.telefono.length > 20)) {
          Toast.warning('El teléfono debe contener solo números (entre 6 y 20 dígitos).');
          return;
        }
        if (formData.cuit && (formData.cuit.length < 7 || formData.cuit.length > 11)) {
          Toast.warning('El CUIT/DNI debe tener entre 7 y 11 dígitos sin guiones.');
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
      onOpen: () => {
        this.bindSoloNumeros('form-telefono', 20);
        this.bindSoloNumeros('form-cuit', 11);
        document.getElementById('form-razon')?.focus();
      },
    });
  },

  deleteProveedor(id, nombre) {
    if (!App.isAdmin()) return;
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