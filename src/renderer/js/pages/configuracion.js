// ============================================================
// src/renderer/js/pages/configuracion.js
// Configuración de Terminal LAN, Negocio/ARCA, Clave Maestra y Backup
// ============================================================

window.Pages = window.Pages || {};

window.Pages.configuracion = {
  render() {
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
              <p class="page-subtitle">Red Multi-Caja LAN, Facturación ARCA, Seguridad y Respaldos</p>
            </div>
          </div>
        </div>

        <div style="max-width:760px;">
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

  async loadData() {
    try {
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
    await this.loadData();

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