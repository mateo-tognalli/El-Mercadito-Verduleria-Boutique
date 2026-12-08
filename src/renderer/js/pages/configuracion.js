// ============================================================
// src/renderer/js/pages/configuracion.js
// Configuración de Usuarios/Roles, Terminal LAN, Negocio/ARCA, Clave Maestra y Backup
// ============================================================

window.Pages = window.Pages || {};

window.Pages.configuracion = {
  usuariosList: [],

  render() {
    if (!App.isAdmin()) {
      return `
        <div class="page-container">
          <div class="card">
            <div class="card-body">
              <h3>Acceso restringido</h3>
              <p class="text-muted">Solo los usuarios con rol Administrador pueden ingresar a Configuración.</p>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="page-container">
        <div class="page-header">
          <div class="page-header-left">
            <div class="page-header-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="3"/>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
              </svg>
            </div>
            <div>
              <h1 class="page-title">Configuración</h1>
              <p class="page-subtitle">Usuarios y Roles, Red Multi-Caja LAN, Facturación ARCA, Seguridad y Respaldos</p>
            </div>
          </div>
        </div>

        <div style="max-width:820px;">
          <!-- Gestión de Usuarios y Roles -->
          <div class="config-section">
            <h3 class="config-section-title">👥 Usuarios y Roles del Sistema</h3>
            <div class="card">
              <div class="card-header">
                <span class="card-title">Cuentas de Acceso (Administradores y Empleados)</span>
                <button type="button" class="btn btn-primary btn-sm" id="btn-nuevo-usuario">
                  ${App.icons.plus} Nuevo Usuario
                </button>
              </div>
              <div class="card-body" style="padding:0;">
                <table>
                  <thead>
                    <tr>
                      <th>Nombre</th>
                      <th>Usuario</th>
                      <th>Rol</th>
                      <th>Estado</th>
                      <th class="text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody id="cfg-usuarios-tbody">
                    <tr><td colspan="5" class="table-empty"><p>Cargando usuarios...</p></td></tr>
                  </tbody>
                </table>
              </div>
            </div>
            <p class="form-hint mt-1">
              Los usuarios con rol <strong>Empleado</strong> pueden realizar ventas, consultar precios/stock, gestionar clientes y ver historial, pero no tienen acceso a Configuración, Compras, Proveedores, Reportes ni Costos.
            </p>
          </div>

          <!-- Estado Clúster LAN y Terminal -->
          <div class="config-section">
            <h3 class="config-section-title">🖥️ Esta Terminal / Caja (Red LAN Automática)</h3>
            <div class="card">
              <div class="card-body">
                <p class="form-hint mb-2" id="cfg-cluster-info">Detectando estado de red...</p>
                <div class="form-row">
                  <div class="form-group">
                    <label class="form-label">Nombre de esta Caja</label>
                    <input type="text" id="cfg-terminal-name" class="form-input" placeholder="CAJA-01">
                  </div>
                  <div class="form-group">
                    <label class="form-label">Punto de Venta ARCA (Exclusivo de esta PC)</label>
                    <input type="number" id="cfg-pto-vta" class="form-input" min="1" max="99999" placeholder="1">
                  </div>
                </div>
                <button type="button" class="btn btn-primary" id="btn-save-terminal">Guardar Datos de Terminal</button>
              </div>
            </div>
          </div>

          <!-- Datos del Negocio y ARCA -->
          <div class="config-section">
            <h3 class="config-section-title">🧾 Datos del Negocio y Facturación Electrónica ARCA</h3>
            <div class="card">
              <div class="card-body">
                <div class="form-row">
                  <div class="form-group">
                    <label class="form-label">Nombre del Negocio</label>
                    <input type="text" id="cfg-nombre" class="form-input" placeholder="El Mercadito">
                  </div>
                  <div class="form-group">
                    <label class="form-label">CUIT del Emisor (sin guiones)</label>
                    <input type="text" id="cfg-cuit" class="form-input" maxlength="13" placeholder="20123456789">
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-group">
                    <label class="form-label">Condición frente al IVA</label>
                    <select id="cfg-condicion-iva" class="form-select">
                      <option value="monotributo">Monotributista (Factura C)</option>
                      <option value="responsable_inscripto">Responsable Inscripto (Factura A / B)</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label class="form-label">Entorno ARCA</label>
                    <select id="cfg-arca-entorno" class="form-select">
                      <option value="homologacion">Homologación (Pruebas)</option>
                      <option value="produccion">Producción (Facturación Real)</option>
                    </select>
                  </div>
                </div>
                <div class="form-group">
                  <label class="form-label">Access Token AfipSDK (Opcional / Producción)</label>
                  <input type="password" id="cfg-arca-token" class="form-input" placeholder="Pegar access_token si tu entorno ARCA lo requiere">
                </div>
                <div class="d-flex gap-2 mb-2">
                  <button type="button" class="btn btn-secondary" id="btn-cargar-crt">📄 Cargar Certificado (.crt)</button>
                  <button type="button" class="btn btn-secondary" id="btn-cargar-key">🔑 Cargar Clave Privada (.key)</button>
                </div>
                <p class="form-hint mb-2" id="cfg-cert-status"></p>
                <button type="button" class="btn btn-primary" id="btn-save-negocio">Guardar Negocio y ARCA</button>
              </div>
            </div>
          </div>

          <!-- Seguridad y Recuperación -->
          <div class="config-section">
            <h3 class="config-section-title">🔐 Seguridad y Recuperación de Acceso</h3>
            <div class="card">
              <div class="card-body">
                <div class="form-group">
                  <label class="form-label">Clave Maestra de Recuperación (permite restablecer la cuenta Administrador sin internet)</label>
                  <input type="password" id="cfg-clave-maestra" class="form-input" placeholder="Mínimo 6 caracteres (ej: CLAVE-LOCAL-2026)">
                </div>
                <p class="form-hint mb-2" id="cfg-clave-maestra-status"></p>
                <button type="button" class="btn btn-primary" id="btn-save-seguridad">Guardar Clave Maestra</button>
              </div>
            </div>
          </div>

          <!-- Backup -->
          <div class="config-section">
            <h3 class="config-section-title">💾 Backup de la Base de Datos</h3>
            <div class="card">
              <div class="card-body">
                <div class="form-group">
                  <label class="form-label">Ruta de la carpeta de backup (Google Drive o local)</label>
                  <div class="d-flex gap-1">
                    <input type="text" id="cfg-ruta-backup" class="form-input"
                           placeholder="Ej: G:\\Mi unidad\\Backups El Mercadito">
                    <button type="button" class="btn btn-secondary" id="btn-elegir-carpeta">Explorar</button>
                  </div>
                </div>
                <button type="button" class="btn btn-secondary mb-2" id="btn-save-ruta">Guardar Ruta</button>
              </div>
            </div>

            <div class="backup-card mt-2">
              <div class="backup-card-icon">${App.icons.database}</div>
              <div class="backup-card-info">
                <h3>Hacer Backup</h3>
                <p>Genera un volcado completo de la base de datos y lo guarda en la carpeta configurada.</p>
              </div>
              <button type="button" class="btn btn-primary btn-lg" id="btn-hacer-backup">
                ${App.icons.download} Backup
              </button>
            </div>

            <div id="backup-result" class="hidden mt-2">
              <div class="card">
                <div class="card-body d-flex align-center gap-2">
                  <span style="font-size:24px;">✅</span>
                  <div>
                    <div class="font-bold" id="backup-result-file"></div>
                    <div class="text-muted" id="backup-result-info"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  async loadUsuarios() {
    const tbody = document.getElementById('cfg-usuarios-tbody');
    if (!tbody || !window.api?.usuarios?.listar) return;

    try {
      this.usuariosList = await window.api.usuarios.listar();
      if (this.usuariosList.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="table-empty"><p>No hay usuarios registrados</p></td></tr>';
        return;
      }

      tbody.innerHTML = this.usuariosList.map((u) => {
        const esAdmin = u.rol === 'admin';
        const rolBadge = esAdmin
          ? '<span class="badge badge-primary">Administrador</span>'
          : '<span class="badge badge-info">Empleado</span>';
        const estadoBadge = u.activo
          ? '<span class="badge badge-success">Activo</span>'
          : '<span class="badge badge-danger">Inactivo</span>';
        const esPropio = App.user && Number(App.user.id) === Number(u.id);

        return `
          <tr>
            <td class="font-bold">${App.escapeHtml(u.nombre_completo)} ${esPropio ? '<span class="text-muted" style="font-weight:400;">(Vos)</span>' : ''}</td>
            <td><span class="font-mono">${App.escapeHtml(u.username)}</span></td>
            <td>${rolBadge}</td>
            <td>${estadoBadge}</td>
            <td class="text-right">
              <div class="table-actions" style="justify-content:flex-end;">
                <button type="button" class="btn btn-ghost btn-sm" data-user-action="edit" data-id="${u.id}" title="Editar usuario">
                  ${App.icons.edit}
                </button>
                ${!esPropio ? `
                  <button type="button" class="btn btn-ghost btn-sm" data-user-action="delete" data-id="${u.id}" data-nombre="${App.escapeHtml(u.nombre_completo)}" title="Eliminar usuario">
                    ${App.icons.trash}
                  </button>
                ` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');
    } catch (e) {
      Toast.error('Error al cargar usuarios: ' + e.message);
    }
  },

  openUsuarioForm(userId = null) {
    const existing = userId ? this.usuariosList.find((u) => Number(u.id) === Number(userId)) : null;
    const data = existing || {
      nombre_completo: '',
      username: '',
      rol: 'empleado',
      activo: 1,
    };

    Modal.open({
      title: existing ? 'Editar Usuario' : 'Nuevo Usuario',
      body: `
        <div class="form-group">
          <label class="form-label">Nombre Completo *</label>
          <input type="text" id="usr-nombre" class="form-input" value="${App.escapeHtml(data.nombre_completo)}" placeholder="Ej: Juan Pérez">
        </div>
        <div class="form-row" style="align-items:end;">
          <div class="form-group">
            <label class="form-label">Usuario de Ingreso *</label>
            <input type="text" id="usr-username" class="form-input" value="${App.escapeHtml(data.username)}" placeholder="Ej: caja1" autocomplete="off">
          </div>
          <div class="form-group">
            <label class="form-label">Rol *</label>
            <select id="usr-rol" class="form-select">
              <option value="empleado" ${data.rol !== 'admin' ? 'selected' : ''}>Empleado (Sin Configuración)</option>
              <option value="admin" ${data.rol === 'admin' ? 'selected' : ''}>Administrador (Acceso Total)</option>
            </select>
          </div>
        </div>
        <div class="form-row" style="align-items:end;">
          <div class="form-group">
            <label class="form-label">${existing ? 'Nueva Contraseña (opcional)' : 'Contraseña *'}</label>
            <input type="password" id="usr-password" class="form-input" placeholder="${existing ? 'Dejar vacío para no cambiar' : 'Mínimo 4 caracteres'}" autocomplete="new-password">
          </div>
          <div class="form-group">
            <label class="form-label">Estado</label>
            <select id="usr-activo" class="form-select">
              <option value="1" ${data.activo ? 'selected' : ''}>Activo</option>
              <option value="0" ${!data.activo ? 'selected' : ''}>Inactivo (Bloqueado)</option>
            </select>
          </div>
        </div>
      `,
      saveText: existing ? 'Guardar Cambios' : 'Crear Usuario',
      onSave: async () => {
        const payload = {
          nombre_completo: document.getElementById('usr-nombre').value.trim(),
          username: document.getElementById('usr-username').value.trim().toLowerCase(),
          rol: document.getElementById('usr-rol').value,
          password: document.getElementById('usr-password').value,
          activo: Number(document.getElementById('usr-activo').value) === 1,
        };

        if (!payload.nombre_completo || !payload.username) {
          Toast.warning('Completá el nombre completo y el usuario.');
          return;
        }
        if (!existing && payload.password.length < 4) {
          Toast.warning('Ingresá una contraseña de al menos 4 caracteres.');
          return;
        }

        Modal.setLoading(true);
        try {
          if (existing) {
            await window.api.usuarios.actualizar({ id: existing.id, ...payload });
            Toast.success('Usuario actualizado correctamente.');
          } else {
            await window.api.usuarios.crear(payload);
            Toast.success('Usuario creado correctamente.');
          }
          Modal.close();
          await this.loadUsuarios();
        } catch (err) {
          Toast.error(err.message);
          Modal.setLoading(false);
        }
      },
      onOpen: () => document.getElementById('usr-nombre')?.focus(),
    });
  },

  async loadData() {
    if (!App.isAdmin()) return;

    try {
      await this.loadUsuarios();
      const { config, terminal } = await window.api.config.obtenerTodas();

      document.getElementById('cfg-cluster-info').textContent =
        `Rol actual: ${terminal.role} | IP Local: ${terminal.localIp} | Servidor Activo: ${terminal.masterTerminal} (${terminal.masterIp})`;
      document.getElementById('cfg-terminal-name').value = terminal.terminalName || '';
      document.getElementById('cfg-pto-vta').value = terminal.ptoVtaArca || 1;

      document.getElementById('cfg-nombre').value = config.nombre_negocio || '';
      document.getElementById('cfg-cuit').value = config.negocio_cuit || '';
      document.getElementById('cfg-condicion-iva').value = config.arca_condicion_iva || 'monotributo';
      document.getElementById('cfg-arca-entorno').value = config.arca_entorno || 'homologacion';
      document.getElementById('cfg-arca-token').value = config.arca_access_token || '';

      const tieneCrt = Boolean(config.arca_cert_pem);
      const tieneKey = Boolean(config.arca_key_pem);
      document.getElementById('cfg-cert-status').textContent =
        `Certificado (.crt): ${tieneCrt ? '✅ Cargado' : '❌ Pendiente'} | Clave Privada (.key): ${tieneKey ? '✅ Cargada' : '❌ Pendiente'}`;

      const tieneClaveMaestra = Boolean((config.clave_maestra_recuperacion || '').trim());
      document.getElementById('cfg-clave-maestra').value = config.clave_maestra_recuperacion || '';
      document.getElementById('cfg-clave-maestra-status').textContent = tieneClaveMaestra
        ? 'Estado: ✅ Clave maestra configurada.'
        : 'Estado: ⚠️ Aún no configuraste una clave maestra para este comercio.';

      document.getElementById('cfg-ruta-backup').value = config.ruta_backup || '';
    } catch (e) {
      Toast.error('Error al cargar configuración: ' + e.message);
    }
  },

  async init() {
    if (!App.isAdmin()) return;

    await this.loadData();

    document.getElementById('btn-nuevo-usuario')?.addEventListener('click', () => {
      this.openUsuarioForm();
    });

    document.getElementById('cfg-usuarios-tbody')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-user-action]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      if (btn.dataset.userAction === 'edit') {
        this.openUsuarioForm(id);
      } else if (btn.dataset.userAction === 'delete') {
        Modal.confirm(
          'Eliminar Usuario',
          `¿Estás seguro de eliminar al usuario <strong>${App.escapeHtml(btn.dataset.nombre || '')}</strong>?`,
          async () => {
            try {
              await window.api.usuarios.eliminar(id);
              Toast.success('Usuario eliminado.');
              await this.loadUsuarios();
            } catch (err) {
              Toast.error(err.message);
            }
          },
          'Eliminar'
        );
      }
    });

    document.getElementById('btn-save-terminal').addEventListener('click', async () => {
      try {
        const res = await window.api.config.guardarTerminal({
          terminalName: document.getElementById('cfg-terminal-name').value,
          ptoVtaArca: document.getElementById('cfg-pto-vta').value,
        });
        Toast.success('Datos de esta terminal guardados.');
        await this.loadData();
        const badge = document.getElementById('cluster-status-badge');
        if (badge && res.terminal) {
          badge.textContent = `🟢 ${res.terminal.terminalName} · ${res.terminal.role === 'MASTER' ? 'SERVIDOR PRINCIPAL' : 'CAJA'}`;
        }
      } catch (e) {
        Toast.error(e.message);
      }
    });

    document.getElementById('btn-cargar-crt').addEventListener('click', async () => {
      try {
        const res = await window.api.config.cargarCertificadoArca('crt');
        if (res.ok) {
          Toast.success('Certificado ARCA (.crt) guardado en la base de datos.');
          await this.loadData();
        }
      } catch (e) {
        Toast.error(e.message);
      }
    });

    document.getElementById('btn-cargar-key').addEventListener('click', async () => {
      try {
        const res = await window.api.config.cargarCertificadoArca('key');
        if (res.ok) {
          Toast.success('Clave privada ARCA (.key) guardada en la base de datos.');
          await this.loadData();
        }
      } catch (e) {
        Toast.error(e.message);
      }
    });

    document.getElementById('btn-save-negocio').addEventListener('click', async () => {
      try {
        const cuitLimpio = document.getElementById('cfg-cuit').value.replace(/\D/g, '');
        const entorno = document.getElementById('cfg-arca-entorno').value;

        if (cuitLimpio && cuitLimpio.length !== 11) {
          Toast.warning('El CUIT del emisor debe tener exactamente 11 dígitos.');
          return;
        }
        if (entorno === 'produccion' && cuitLimpio.length !== 11) {
          Toast.warning('Para usar ARCA en Producción debés ingresar un CUIT válido de 11 dígitos.');
          return;
        }

        await window.api.config.guardar({
          nombre_negocio: document.getElementById('cfg-nombre').value.trim(),
          negocio_cuit: cuitLimpio,
          arca_condicion_iva: document.getElementById('cfg-condicion-iva').value,
          arca_entorno: entorno,
          arca_access_token: document.getElementById('cfg-arca-token').value.trim(),
        });
        Toast.success('Datos del negocio y ARCA guardados.');
        await this.loadData();
      } catch (e) {
        Toast.error(e.message);
      }
    });

    const guardarClaveMaestra = async () => {
      try {
        const clave = document.getElementById('cfg-clave-maestra').value.trim();
        if (clave.length < 6) {
          Toast.warning('La clave maestra debe tener al menos 6 caracteres.');
          return;
        }
        await window.api.config.actualizar('clave_maestra_recuperacion', clave);
        Toast.success('Clave maestra de recuperación guardada.');
        await this.loadData();
      } catch (e) {
        Toast.error(e.message);
      }
    };

    document.getElementById('btn-save-seguridad').addEventListener('click', guardarClaveMaestra);
    document.getElementById('cfg-clave-maestra').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        guardarClaveMaestra();
      }
    });

    document.getElementById('btn-elegir-carpeta').addEventListener('click', async () => {
      try {
        const res = await window.api.config.seleccionarCarpeta();
        if (res.ok) {
          document.getElementById('cfg-ruta-backup').value = res.folderPath;
        }
      } catch (e) {
        Toast.error(e.message);
      }
    });

    document.getElementById('btn-save-ruta').addEventListener('click', async () => {
      try {
        await window.api.config.actualizar('ruta_backup', document.getElementById('cfg-ruta-backup').value.trim());
        Toast.success('Ruta de backup guardada.');
      } catch (e) {
        Toast.error(e.message);
      }
    });

    document.getElementById('btn-hacer-backup').addEventListener('click', async () => {
      const btn = document.getElementById('btn-hacer-backup');
      btn.disabled = true;
      btn.innerHTML = '<span class="loading-spinner"></span> Generando...';

      try {
        const result = await window.api.backup.ejecutar();
        document.getElementById('backup-result').classList.remove('hidden');
        document.getElementById('backup-result-file').textContent = result.archivo;
        document.getElementById('backup-result-info').textContent = `Tamaño: ${result.tamano} • ${result.fecha}`;
        Toast.success(result.message);
      } catch (e) {
        Toast.error(e.message);
      } finally {
        btn.disabled = false;
        btn.innerHTML = `${App.icons.download} Backup`;
      }
    });
  },
};