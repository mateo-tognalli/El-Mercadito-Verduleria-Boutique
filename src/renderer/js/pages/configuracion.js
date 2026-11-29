// ============================================================
// src/renderer/js/pages/configuracion.js
// Configuración del sistema + Backup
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
              <p class="page-subtitle">Ajustes del sistema</p>
            </div>
          </div>
        </div>

        <div style="max-width:700px;">
          <!-- Datos del Negocio -->
          <div class="config-section">
            <h3 class="config-section-title">🏪 Datos del Negocio</h3>
            <div class="card">
              <div class="card-body">
                <div class="form-group">
                  <label class="form-label">Nombre del Negocio</label>
                  <input type="text" id="cfg-nombre" class="form-input" placeholder="El Mercadito">
                </div>
                <button class="btn btn-primary" id="btn-save-negocio">Guardar</button>
              </div>
            </div>
          </div>

          <!-- Email SMTP -->
          <div class="config-section">
            <h3 class="config-section-title">📧 Configuración de Email (SMTP)</h3>
            <div class="card">
              <div class="card-body">
                <div class="form-row">
                  <div class="form-group">
                    <label class="form-label">Servidor SMTP</label>
                    <input type="text" id="cfg-smtp-host" class="form-input" placeholder="smtp.gmail.com">
                  </div>
                  <div class="form-group">
                    <label class="form-label">Puerto</label>
                    <input type="number" id="cfg-smtp-port" class="form-input" placeholder="587">
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-group">
                    <label class="form-label">Email</label>
                    <input type="email" id="cfg-smtp-user" class="form-input" placeholder="tu@gmail.com">
                  </div>
                  <div class="form-group">
                    <label class="form-label">Contraseña / App Password</label>
                    <input type="password" id="cfg-smtp-pass" class="form-input" placeholder="••••••••">
                  </div>
                </div>
                <p class="form-hint mb-2">Para Gmail, usá una "Contraseña de aplicación" (no tu contraseña normal).</p>
                <button class="btn btn-primary" id="btn-save-smtp">Guardar Email</button>
              </div>
            </div>
          </div>

          <!-- Backup -->
          <div class="config-section">
            <h3 class="config-section-title">💾 Backup de la Base de Datos</h3>
            <div class="card">
              <div class="card-body">
                <div class="form-group">
                  <label class="form-label">Ruta de la carpeta de backup (Google Drive)</label>
                  <input type="text" id="cfg-ruta-backup" class="form-input"
                         placeholder="Ej: G:\\Mi unidad\\Backups El Mercadito">
                </div>
                <button class="btn btn-secondary mb-2" id="btn-save-ruta">Guardar Ruta</button>
              </div>
            </div>

            <div class="backup-card mt-2">
              <div class="backup-card-icon">
                ${App.icons.database}
              </div>
              <div class="backup-card-info">
                <h3>Hacer Backup</h3>
                <p>Genera un volcado completo de la base de datos y lo guarda en la carpeta configurada.</p>
              </div>
              <button class="btn btn-primary btn-lg" id="btn-hacer-backup">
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

  async init() {
    // Cargar valores actuales
    try {
      const [nombre, smtpHost, smtpPort, smtpUser, smtpPass, rutaBackup] = await Promise.all([
        window.api.config.obtener('nombre_negocio'),
        window.api.config.obtener('email_smtp_host'),
        window.api.config.obtener('email_smtp_port'),
        window.api.config.obtener('email_smtp_user'),
        window.api.config.obtener('email_smtp_pass'),
        window.api.config.obtener('ruta_backup'),
      ]);

      document.getElementById('cfg-nombre').value = nombre || '';
      document.getElementById('cfg-smtp-host').value = smtpHost || '';
      document.getElementById('cfg-smtp-port').value = smtpPort || '';
      document.getElementById('cfg-smtp-user').value = smtpUser || '';
      document.getElementById('cfg-smtp-pass').value = smtpPass || '';
      document.getElementById('cfg-ruta-backup').value = rutaBackup || '';
    } catch (e) {
      Toast.error('Error al cargar configuración: ' + e.message);
    }

    // Guardar nombre del negocio
    document.getElementById('btn-save-negocio').addEventListener('click', async () => {
      try {
        await window.api.config.actualizar('nombre_negocio', document.getElementById('cfg-nombre').value);
        Toast.success('Nombre del negocio actualizado.');
      } catch (e) { Toast.error(e.message); }
    });

    // Guardar SMTP
    document.getElementById('btn-save-smtp').addEventListener('click', async () => {
      try {
        await Promise.all([
          window.api.config.actualizar('email_smtp_host', document.getElementById('cfg-smtp-host').value),
          window.api.config.actualizar('email_smtp_port', document.getElementById('cfg-smtp-port').value),
          window.api.config.actualizar('email_smtp_user', document.getElementById('cfg-smtp-user').value),
          window.api.config.actualizar('email_smtp_pass', document.getElementById('cfg-smtp-pass').value),
        ]);
        Toast.success('Configuración de email guardada.');
      } catch (e) { Toast.error(e.message); }
    });

    // Guardar ruta backup
    document.getElementById('btn-save-ruta').addEventListener('click', async () => {
      try {
        await window.api.config.actualizar('ruta_backup', document.getElementById('cfg-ruta-backup').value);
        Toast.success('Ruta de backup guardada.');
      } catch (e) { Toast.error(e.message); }
    });

    // Hacer backup
    document.getElementById('btn-hacer-backup').addEventListener('click', async () => {
      const btn = document.getElementById('btn-hacer-backup');
      btn.disabled = true;
      btn.innerHTML = '<span class="loading-spinner"></span> Generando...';

      try {
        const result = await window.api.backup.ejecutar();

        document.getElementById('backup-result').classList.remove('hidden');
        document.getElementById('backup-result-file').textContent = result.archivo;
        document.getElementById('backup-result-info').textContent =
          `Tamaño: ${result.tamano} • ${result.fecha}`;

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
