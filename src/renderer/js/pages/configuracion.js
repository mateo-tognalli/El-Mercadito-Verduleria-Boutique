// ============================================================
// src/renderer/js/pages/configuracion.js
// Configuración de Usuarios/Roles, Terminal LAN, Negocio/ARCA,
// Importación/Exportación CSV/Excel, Clave Maestra y Backup
// ============================================================

window.Pages = window.Pages || {};

window.Pages.configuracion = {
  usuariosList: [],
  _unsubscribeCluster: null,

  soloDigitos(valor, maxLen = 11) {
    return String(valor || '').replace(/\D/g, '').slice(0, maxLen);
  },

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
              <p class="page-subtitle">Usuarios y Roles, Red Multi-Caja LAN, Facturación ARCA, Importación y Respaldos</p>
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
                    <label class="form-label">Nombre de esta Caja *</label>
                    <input type="text" id="cfg-terminal-name" class="form-input" maxlength="40" placeholder="CAJA-01">
                  </div>
                  <div class="form-group">
                    <label class="form-label">Punto de Venta ARCA (Exclusivo de esta PC)</label>
                    <input type="number" id="cfg-pto-vta" class="form-input no-spin" min="1" max="99999" step="1" inputmode="numeric" placeholder="1">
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
                    <input type="text" id="cfg-nombre" class="form-input" maxlength="120" placeholder="El Mercadito">
                  </div>
                  <div class="form-group">
                    <label class="form-label">CUIT del Emisor (11 dígitos, sin guiones)</label>
                    <input type="text" id="cfg-cuit" class="form-input" maxlength="11" inputmode="numeric" pattern="[0-9]*" placeholder="20123456789">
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
                  <div class="d-flex gap-1">
                    <input type="password" id="cfg-arca-token" class="form-input" placeholder="Pegar access_token si tu entorno ARCA lo requiere" autocomplete="off">
                    <button type="button" class="btn btn-secondary" data-toggle-secret="cfg-arca-token" title="Mostrar / ocultar token">
                      ${App.icons.eye}
                    </button>
                  </div>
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

          <!-- Importación / Exportación Masiva de Productos (Excel / CSV) -->
          <div class="config-section">
            <h3 class="config-section-title">📥 Importar y Exportar Catálogo de Productos (Excel / CSV)</h3>
            <div class="card">
              <div class="card-body">
                <p class="form-hint mb-2">
                  Exportá tus productos actuales de la base de datos a Excel/CSV para editar precios o stock masivamente, o importá una planilla <strong>.xlsx</strong> / <strong>.csv</strong>.
                  Columnas: <code>codigo_barras</code>, <code>nombre</code> (obligatorio), <code>costo</code>, <code>precio_venta</code>, <code>alicuota_iva</code>, <code>stock</code>, <code>proveedor</code>.
                </p>

                <div class="form-group">
                  <label class="form-label">Si el producto ya existe (por Código de Barras o Nombre exacto)</label>
                  <select id="cfg-import-modo" class="form-select">
                    <option value="upsert">Actualizar precios, stock y datos del producto existente</option>
                    <option value="solo_nuevos">Omitir existentes (solo agregar productos nuevos)</option>
                  </select>
                </div>

                <div class="d-flex gap-2" style="flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary" id="btn-importar-productos">
                    📂 Seleccionar Archivo e Importar
                  </button>
                  <button type="button" class="btn btn-secondary" id="btn-exportar-catalogo">
                    📤 Exportar Base de Datos (.xlsx / .csv)
                  </button>
                </div>

                <div id="import-productos-result" class="hidden mt-2" style="padding:12px 14px; border-radius:10px; border:1px solid #cbd5e1; background:var(--bg);">
                  <div class="font-bold" id="import-result-summary" style="margin-bottom:4px;"></div>
                  <div class="text-muted" id="import-result-detail" style="font-size:12.5px;"></div>
                  <ul id="import-result-errors" class="hidden" style="margin:8px 0 0 18px; font-size:12px; color:var(--danger, #dc2626); max-height:130px; overflow-y:auto;"></ul>
                </div>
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
                  <div class="d-flex gap-1">
                    <input type="password" id="cfg-clave-maestra" class="form-input" placeholder="Mínimo 6 caracteres (ej: CLAVE-LOCAL-2026)" autocomplete="off">
                    <button type="button" class="btn btn-secondary" data-toggle-secret="cfg-clave-maestra" title="Mostrar / ocultar clave">
                      ${App.icons.eye}
                    </button>
                  </div>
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
      Toast.error('Error al cargar usuarios: ' + Toast.cleanMessage(e));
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
          <input type="text" id="usr-nombre" class="form-input" maxlength="100" value="${App.escapeHtml(data.nombre_completo)}" placeholder="Ej: Juan Pérez">
        </div>
        <div class="form-row" style="align-items:end;">
          <div class="form-group">
            <label class="form-label">Usuario de Ingreso *</label>
            <input type="text" id="usr-username" class="form-input" maxlength="50" value="${App.escapeHtml(data.username)}" placeholder="Ej: caja1" autocomplete="off">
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
          username: document.getElementById('usr-username').value.replace(/\s+/g, '').trim().toLowerCase(),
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
        if (existing && payload.password && payload.password.length < 4) {
          Toast.warning('La nueva contraseña debe tener al menos 4 caracteres.');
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
          Toast.error(Toast.cleanMessage(err));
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

      const clusterEl = document.getElementById('cfg-cluster-info');
      if (!clusterEl) return;

      clusterEl.textContent =
        `Rol actual: ${terminal.role} | IP Local: ${terminal.localIp} | Servidor Activo: ${terminal.masterTerminal} (${terminal.masterIp})`;
      document.getElementById('cfg-terminal-name').value = terminal.terminalName || '';
      document.getElementById('cfg-pto-vta').value = terminal.ptoVtaArca || 1;

      document.getElementById('cfg-nombre').value = config.nombre_negocio || '';
      document.getElementById('cfg-cuit').value = this.soloDigitos(config.negocio_cuit, 11);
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
      Toast.error('Error al cargar configuración: ' + Toast.cleanMessage(e));
    }
  },

  async init() {
    if (!App.isAdmin()) return;

    await this.loadData();

    if (this._unsubscribeCluster) {
      this._unsubscribeCluster();
      this._unsubscribeCluster = null;
    }
    if (window.api?.cluster?.onDatosActualizados) {
      this._unsubscribeCluster = window.api.cluster.onDatosActualizados((entity) => {
        if (entity === 'usuarios' || entity === 'all') {
          this.loadUsuarios();
        }
      });
    }

    const cuitInput = document.getElementById('cfg-cuit');
    cuitInput?.addEventListener('input', () => {
      const limpio = this.soloDigitos(cuitInput.value, 11);
      if (cuitInput.value !== limpio) cuitInput.value = limpio;
    });

    const ptoVtaInput = document.getElementById('cfg-pto-vta');
    ptoVtaInput?.addEventListener('keydown', (e) => {
      if (['-', '+', '.', ',', 'e', 'E'].includes(e.key)) {
        e.preventDefault();
      }
    });

    document.querySelectorAll('button[data-toggle-secret]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.dataset.toggleSecret);
        if (!target) return;
        target.type = target.type === 'password' ? 'text' : 'password';
      });
    });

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
              Toast.error(Toast.cleanMessage(err));
            }
          },
          'Eliminar'
        );
      }
    });

    const btnSaveTerminal = document.getElementById('btn-save-terminal');
    btnSaveTerminal?.addEventListener('click', async () => {
      const terminalName = document.getElementById('cfg-terminal-name').value.trim();
      const ptoVta = parseInt(document.getElementById('cfg-pto-vta').value, 10);

      if (!terminalName) {
        Toast.warning('Ingresá un nombre para identificar esta caja.');
        document.getElementById('cfg-terminal-name')?.focus();
        return;
      }
      if (!Number.isInteger(ptoVta) || ptoVta < 1 || ptoVta > 99999) {
        Toast.warning('El Punto de Venta ARCA debe ser un número entero entre 1 y 99999.');
        document.getElementById('cfg-pto-vta')?.focus();
        return;
      }

      btnSaveTerminal.disabled = true;
      try {
        const res = await window.api.config.guardarTerminal({
          terminalName,
          ptoVtaArca: ptoVta,
        });
        Toast.success('Datos de esta terminal guardados.');
        await this.loadData();
        if (res.terminal) {
          if (typeof App.updateClusterBadge === 'function') {
            App.updateClusterBadge(res.terminal);
          } else {
            const badge = document.getElementById('cluster-status-badge');
            if (badge) {
              const rolLabel = res.terminal.role === 'MASTER'
                ? 'SERVIDOR PRINCIPAL'
                : `CAJA → ${res.terminal.masterTerminal || 'MASTER'}`;
              badge.textContent = `🟢 ${res.terminal.terminalName} · ${rolLabel}`;
            }
          }
        }
      } catch (e) {
        Toast.error(Toast.cleanMessage(e));
      } finally {
        btnSaveTerminal.disabled = false;
      }
    });

    document.getElementById('btn-cargar-crt')?.addEventListener('click', async () => {
      try {
        const res = await window.api.config.cargarCertificadoArca('crt');
        if (res.ok) {
          Toast.success('Certificado ARCA (.crt) guardado en la base de datos.');
          await this.loadData();
        }
      } catch (e) {
        Toast.error(Toast.cleanMessage(e));
      }
    });

    document.getElementById('btn-cargar-key')?.addEventListener('click', async () => {
      try {
        const res = await window.api.config.cargarCertificadoArca('key');
        if (res.ok) {
          Toast.success('Clave privada ARCA (.key) guardada en la base de datos.');
          await this.loadData();
        }
      } catch (e) {
        Toast.error(Toast.cleanMessage(e));
      }
    });

    const btnSaveNegocio = document.getElementById('btn-save-negocio');
    btnSaveNegocio?.addEventListener('click', async () => {
      const cuitLimpio = this.soloDigitos(document.getElementById('cfg-cuit').value, 11);
      const entorno = document.getElementById('cfg-arca-entorno').value;

      if (cuitLimpio && cuitLimpio.length !== 11) {
        Toast.warning('El CUIT del emisor debe tener exactamente 11 dígitos.');
        cuitInput?.focus();
        return;
      }
      if (entorno === 'produccion' && cuitLimpio.length !== 11) {
        Toast.warning('Para usar ARCA en Producción debés ingresar un CUIT válido de 11 dígitos.');
        cuitInput?.focus();
        return;
      }

      btnSaveNegocio.disabled = true;
      try {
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
        Toast.error(Toast.cleanMessage(e));
      } finally {
        btnSaveNegocio.disabled = false;
      }
    });

    const btnImportar = document.getElementById('btn-importar-productos');
    btnImportar?.addEventListener('click', async () => {
      const modo = document.getElementById('cfg-import-modo')?.value || 'upsert';
      const originalHTML = btnImportar.innerHTML;
      btnImportar.disabled = true;
      btnImportar.innerHTML = '<span class="loading-spinner"></span> Importando...';

      try {
        const res = await window.api.productos.importarArchivo({ modo });
        if (!res || res.canceled) return;

        const box = document.getElementById('import-productos-result');
        const summaryEl = document.getElementById('import-result-summary');
        const detailEl = document.getElementById('import-result-detail');
        const errorsEl = document.getElementById('import-result-errors');

        if (box && summaryEl && detailEl && errorsEl) {
          box.classList.remove('hidden');
          summaryEl.textContent = `✅ Importación finalizada: ${res.archivo || 'Archivo procesado'}`;
          detailEl.textContent = `Nuevos creados: ${res.creados || 0} • Actualizados: ${res.actualizados || 0} • Omitidos: ${res.omitidos || 0}`;

          const errores = Array.isArray(res.errores) ? res.errores : [];
          if (errores.length > 0) {
            errorsEl.innerHTML = errores
              .slice(0, 50)
              .map((errText) => `<li>${App.escapeHtml(errText)}</li>`)
              .join('');
            errorsEl.classList.remove('hidden');
          } else {
            errorsEl.innerHTML = '';
            errorsEl.classList.add('hidden');
          }
        }

        Toast.success(`Importación lista (${res.creados || 0} creados, ${res.actualizados || 0} actualizados).`);
      } catch (e) {
        Toast.error('Error al importar archivo: ' + Toast.cleanMessage(e));
      } finally {
        btnImportar.disabled = false;
        btnImportar.innerHTML = originalHTML;
      }
    });

    const btnExportar = document.getElementById('btn-exportar-catalogo');
    btnExportar?.addEventListener('click', async () => {
      const originalHTML = btnExportar.innerHTML;
      btnExportar.disabled = true;
      btnExportar.innerHTML = '<span class="loading-spinner"></span> Exportando...';
      try {
        const res = await window.api.productos.exportarCatalogo();
        if (res?.ok) {
          const msg = res.total > 0
            ? `Se exportaron ${res.total} productos desde tu base de datos.`
            : 'Se exportó la planilla vacía con los encabezados.';
          Toast.success(msg);
        }
      } catch (e) {
        Toast.error(Toast.cleanMessage(e));
      } finally {
        btnExportar.disabled = false;
        btnExportar.innerHTML = originalHTML;
      }
    });

    const btnSaveSeguridad = document.getElementById('btn-save-seguridad');
    const guardarClaveMaestra = async () => {
      const clave = document.getElementById('cfg-clave-maestra').value.trim();
      if (clave.length < 6) {
        Toast.warning('La clave maestra debe tener al menos 6 caracteres.');
        document.getElementById('cfg-clave-maestra')?.focus();
        return;
      }
      if (btnSaveSeguridad) btnSaveSeguridad.disabled = true;
      try {
        await window.api.config.actualizar('clave_maestra_recuperacion', clave);
        Toast.success('Clave maestra de recuperación guardada.');
        await this.loadData();
      } catch (e) {
        Toast.error(Toast.cleanMessage(e));
      } finally {
        if (btnSaveSeguridad) btnSaveSeguridad.disabled = false;
      }
    };

    btnSaveSeguridad?.addEventListener('click', guardarClaveMaestra);
    document.getElementById('cfg-clave-maestra')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        guardarClaveMaestra();
      }
    });

    document.getElementById('btn-elegir-carpeta')?.addEventListener('click', async () => {
      try {
        const res = await window.api.config.seleccionarCarpeta();
        if (res.ok) {
          document.getElementById('cfg-ruta-backup').value = res.folderPath;
        }
      } catch (e) {
        Toast.error(Toast.cleanMessage(e));
      }
    });

    const btnSaveRuta = document.getElementById('btn-save-ruta');
    btnSaveRuta?.addEventListener('click', async () => {
      btnSaveRuta.disabled = true;
      try {
        await window.api.config.actualizar('ruta_backup', document.getElementById('cfg-ruta-backup').value.trim());
        Toast.success('Ruta de backup guardada.');
      } catch (e) {
        Toast.error(Toast.cleanMessage(e));
      } finally {
        btnSaveRuta.disabled = false;
      }
    });

    document.getElementById('btn-hacer-backup')?.addEventListener('click', async () => {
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
        Toast.error(Toast.cleanMessage(e));
      } finally {
        btn.disabled = false;
        btn.innerHTML = `${App.icons.download} Backup`;
      }
    });
  },

  destroy() {
    if (this._unsubscribeCluster) {
      this._unsubscribeCluster();
      this._unsubscribeCluster = null;
    }
  },
};