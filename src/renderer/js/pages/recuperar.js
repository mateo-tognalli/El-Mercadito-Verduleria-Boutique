// ============================================================
// src/renderer/js/pages/recuperar.js
// Recuperación local de contraseña mediante Clave Maestra
// ============================================================

window.Pages = window.Pages || {};

window.Pages.recuperar = {
  _cleanError(err) {
    return String(err?.message || 'Ocurrió un error al restablecer la contraseña.')
      .replace(/^Error invoking remote method '[^']+':\s*/i, '')
      .replace(/^Error:\s*/i, '')
      .trim();
  },

  render() {
    return `
      <div class="login-container">
        <div class="login-card">
          <div class="login-logo">
            <div class="login-logo-circle">🔑</div>
            <h2>Recuperar Contraseña</h2>
            <p>Ingresá la Clave Maestra del comercio para restablecer el acceso</p>
          </div>

          <form id="recovery-master-form" autocomplete="off">
            <div class="form-group">
              <label class="form-label" for="recovery-master-key">Clave Maestra de Recuperación</label>
              <input type="password" id="recovery-master-key" class="form-input"
                     placeholder="Ingresá la clave maestra" autofocus>
            </div>

            <div class="form-group">
              <label class="form-label" for="recovery-master-pass">Nueva contraseña (Administrador)</label>
              <input type="password" id="recovery-master-pass" class="form-input"
                     placeholder="Mínimo 6 caracteres">
            </div>

            <div class="form-group">
              <label class="form-label" for="recovery-master-confirm">Confirmar nueva contraseña</label>
              <input type="password" id="recovery-master-confirm" class="form-input"
                     placeholder="Repetí la nueva contraseña">
            </div>

            <div id="recovery-error-master" class="form-error text-center mb-2" style="display:none;"></div>

            <button type="submit" class="btn btn-primary btn-block btn-lg" id="recovery-master-btn">
              Restablecer Contraseña
            </button>
          </form>

          <div class="login-forgot mt-2">
            <a href="#" id="recovery-back-link">← Volver al login</a>
          </div>
        </div>
      </div>
    `;
  },

  init() {
    const form = document.getElementById('recovery-master-form');
    const errorDiv = document.getElementById('recovery-error-master');
    const masterBtn = document.getElementById('recovery-master-btn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errorDiv.style.display = 'none';

      const claveMaestra = document.getElementById('recovery-master-key').value.trim();
      const nuevaPassword = document.getElementById('recovery-master-pass').value;
      const confirmarPassword = document.getElementById('recovery-master-confirm').value;

      if (!claveMaestra) {
        errorDiv.textContent = 'Ingresá la clave maestra configurada en el sistema.';
        errorDiv.style.display = 'block';
        return;
      }

      if (!nuevaPassword || nuevaPassword.length < 6) {
        errorDiv.textContent = 'La nueva contraseña debe tener al menos 6 caracteres.';
        errorDiv.style.display = 'block';
        return;
      }

      if (nuevaPassword !== confirmarPassword) {
        errorDiv.textContent = 'Las contraseñas no coinciden.';
        errorDiv.style.display = 'block';
        return;
      }

      masterBtn.disabled = true;
      masterBtn.innerHTML = '<span class="loading-spinner"></span>';

      try {
        await window.api.auth.recuperarMaestro({ claveMaestra, nuevaPassword });
        Toast.success('¡Contraseña restablecida! Ya podés iniciar sesión.');
        App.showAuth('login');
      } catch (err) {
        errorDiv.textContent = this._cleanError(err);
        errorDiv.style.display = 'block';
        masterBtn.disabled = false;
        masterBtn.textContent = 'Restablecer Contraseña';
      }
    });

    document.getElementById('recovery-back-link').addEventListener('click', (e) => {
      e.preventDefault();
      App.showAuth('login');
    });
  },
};