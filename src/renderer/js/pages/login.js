// ============================================================
// src/renderer/js/pages/login.js
// Página de Login
// ============================================================

window.Pages = window.Pages || {};

window.Pages.login = {
  render() {
    return `
      <div class="login-container">
        <div class="login-card">
          <div class="login-logo">
            <div class="login-logo-circle"><img src="assets/logo.png" alt="El Mercadito Logo" class="login-logo-img"></div>
            <h2>El Mercadito</h2>
            <p>Verdulería Boutique — Sistema de Ventas</p>
          </div>

          <form class="login-form" id="login-form">
            <div class="form-group">
              <label class="form-label" for="login-user">Usuario</label>
              <input type="text" id="login-user" class="form-input"
                     placeholder="Ingresá tu usuario" autocomplete="off" autofocus>
            </div>

            <div class="form-group">
              <label class="form-label" for="login-pass">Contraseña</label>
              <input type="password" id="login-pass" class="form-input"
                     placeholder="Ingresá tu contraseña">
            </div>

            <div id="login-error" class="form-error" style="text-align:center; margin-bottom: 12px; display:none;"></div>

            <button type="submit" class="btn btn-primary btn-block btn-lg" id="login-submit">
              Iniciar Sesión
            </button>
          </form>

          <div class="login-forgot">
            <a href="#" id="login-forgot-link">¿Olvidaste tu contraseña?</a>
          </div>
        </div>
      </div>
    `;
  },

  init() {
    const form = document.getElementById('login-form');
    const errorDiv = document.getElementById('login-error');
    const submitBtn = document.getElementById('login-submit');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errorDiv.style.display = 'none';

      const username = document.getElementById('login-user').value.trim();
      const password = document.getElementById('login-pass').value;

      if (!username || !password) {
        errorDiv.textContent = 'Completá usuario y contraseña.';
        errorDiv.style.display = 'block';
        return;
      }

      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="loading-spinner"></span>';

      try {
        const user = await window.api.auth.login({ username, password });
        App.login(user);
        Toast.success(`¡Bienvenido, ${user.nombre_completo}!`);
      } catch (err) {
        const cleanMessage = String(err?.message || 'Usuario o contraseña incorrectos.')
          .replace(/^Error invoking remote method '[^']+':\s*/i, '')
          .replace(/^Error:\s*/i, '')
          .trim();
        errorDiv.textContent = cleanMessage || 'Usuario o contraseña incorrectos.';
        errorDiv.style.display = 'block';
        submitBtn.disabled = false;
        submitBtn.textContent = 'Iniciar Sesión';
      }
    });

    // Link de recuperación
    document.getElementById('login-forgot-link').addEventListener('click', (e) => {
      e.preventDefault();
      App.showAuth('recuperar');
    });
  },
};