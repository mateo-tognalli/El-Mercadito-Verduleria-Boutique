// ============================================================
// src/renderer/js/pages/recuperar.js
// Flujo de recuperación de contraseña (3 pasos)
// ============================================================

window.Pages = window.Pages || {};

window.Pages.recuperar = {
  step: 1,
  email: '',
  codigoId: null,
  usuarioId: null,

  render() {
    return `
      <div class="login-container">
        <div class="login-card">
          <div class="login-logo">
            <div class="login-logo-circle">🔑</div>
            <h2>Recuperar Contraseña</h2>
            <p>Seguí los pasos para restablecer tu acceso</p>
          </div>

          <div class="recovery-steps">
            <div class="recovery-step active" id="step-indicator-1">1</div>
            <div class="recovery-step-line" id="step-line-1"></div>
            <div class="recovery-step" id="step-indicator-2">2</div>
            <div class="recovery-step-line" id="step-line-2"></div>
            <div class="recovery-step" id="step-indicator-3">3</div>
          </div>

          <!-- Paso 1: Email -->
          <div id="recovery-step-1">
            <div class="form-group">
              <label class="form-label">Email registrado</label>
              <input type="email" id="recovery-email" class="form-input"
                     placeholder="tu@email.com" autofocus>
            </div>
            <div id="recovery-error-1" class="form-error text-center mb-2" style="display:none;"></div>
            <button class="btn btn-primary btn-block btn-lg" id="recovery-send-btn">
              Enviar Código
            </button>
            <div class="text-center mt-2">
              <a href="#" id="recovery-master-link" style="font-size:13px; color:var(--primary);">Usar Clave Maestra (sin email)</a>
            </div>
          </div>

          <!-- Paso alternativo: Clave Maestra -->
          <div id="recovery-step-master" class="hidden">
            <div class="form-group">
              <label class="form-label">Clave Maestra de Recuperación</label>
              <input type="password" id="recovery-master-key" class="form-input" placeholder="Ingresá la clave maestra">
            </div>
            <div class="form-group">
              <label class="form-label">Nueva contraseña (Admin)</label>
              <input type="password" id="recovery-master-pass" class="form-input" placeholder="Mínimo 6 caracteres">
            </div>
            <div id="recovery-error-master" class="form-error text-center mb-2" style="display:none;"></div>
            <button class="btn btn-primary btn-block btn-lg" id="recovery-master-btn">
              Restablecer con Clave Maestra
            </button>
            <div class="text-center mt-2">
              <a href="#" id="recovery-email-link" style="font-size:13px; color:var(--primary);">← Recuperar por Email</a>
            </div>
          </div>

          <!-- Paso 2: Código -->
          <div id="recovery-step-2" class="hidden">
            <p class="text-center text-muted mb-2">
              Ingresá el código de 6 dígitos enviado a tu email
            </p>
            <div class="code-inputs" id="code-inputs">
              <input type="text" maxlength="1" data-index="0">
              <input type="text" maxlength="1" data-index="1">
              <input type="text" maxlength="1" data-index="2">
              <input type="text" maxlength="1" data-index="3">
              <input type="text" maxlength="1" data-index="4">
              <input type="text" maxlength="1" data-index="5">
            </div>
            <div id="recovery-error-2" class="form-error text-center mb-2" style="display:none;"></div>
            <button class="btn btn-primary btn-block btn-lg" id="recovery-verify-btn">
              Verificar Código
            </button>
          </div>

          <!-- Paso 3: Nueva contraseña -->
          <div id="recovery-step-3" class="hidden">
            <div class="form-group">
              <label class="form-label">Nueva contraseña</label>
              <input type="password" id="recovery-new-pass" class="form-input"
                     placeholder="Mínimo 6 caracteres">
            </div>
            <div class="form-group">
              <label class="form-label">Confirmar contraseña</label>
              <input type="password" id="recovery-confirm-pass" class="form-input"
                     placeholder="Repetí la contraseña">
            </div>
            <div id="recovery-error-3" class="form-error text-center mb-2" style="display:none;"></div>
            <button class="btn btn-primary btn-block btn-lg" id="recovery-change-btn">
              Cambiar Contraseña
            </button>
          </div>

          <div class="login-forgot mt-2">
            <a href="#" id="recovery-back-link">← Volver al login</a>
          </div>
        </div>
      </div>
    `;
  },

  init() {
    this.step = 1;

    // Paso 1: Enviar código
    document.getElementById('recovery-send-btn').addEventListener('click', async () => {
      const email = document.getElementById('recovery-email').value.trim();
      const errorDiv = document.getElementById('recovery-error-1');
      errorDiv.style.display = 'none';

      if (!email) {
        errorDiv.textContent = 'Ingresá tu email.';
        errorDiv.style.display = 'block';
        return;
      }

      this.email = email;
      const btn = document.getElementById('recovery-send-btn');
      btn.disabled = true;
      btn.innerHTML = '<span class="loading-spinner"></span>';

      try {
        await window.api.auth.enviarCodigo(email);
        this.goToStep(2);
        Toast.info('Si el email está registrado, recibirás un código.');
      } catch (err) {
        errorDiv.textContent = err.message;
        errorDiv.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Enviar Código';
      }
    });

    // Paso 2: Inputs del código (auto-focus al siguiente)
    const codeInputs = document.querySelectorAll('#code-inputs input');
    codeInputs.forEach((input, i) => {
      input.addEventListener('input', (e) => {
        const val = e.target.value;
        if (val && i < 5) {
          codeInputs[i + 1].focus();
        }
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !e.target.value && i > 0) {
          codeInputs[i - 1].focus();
        }
      });
      // Permitir pegar el código completo
      input.addEventListener('paste', (e) => {
        e.preventDefault();
        const paste = (e.clipboardData || window.clipboardData).getData('text').trim();
        if (paste.length === 6 && /^\d+$/.test(paste)) {
          codeInputs.forEach((inp, j) => { inp.value = paste[j]; });
          codeInputs[5].focus();
        }
      });
    });

    document.getElementById('recovery-verify-btn').addEventListener('click', async () => {
      const codigo = Array.from(codeInputs).map(i => i.value).join('');
      const errorDiv = document.getElementById('recovery-error-2');
      errorDiv.style.display = 'none';

      if (codigo.length !== 6) {
        errorDiv.textContent = 'Ingresá el código completo de 6 dígitos.';
        errorDiv.style.display = 'block';
        return;
      }

      try {
        const result = await window.api.auth.validarCodigo({ email: this.email, codigo });
        this.codigoId = result.codigo_id;
        this.usuarioId = result.usuario_id;
        this.goToStep(3);
      } catch (err) {
        errorDiv.textContent = err.message;
        errorDiv.style.display = 'block';
      }
    });

    // Paso 3: Cambiar contraseña
    document.getElementById('recovery-change-btn').addEventListener('click', async () => {
      const newPass = document.getElementById('recovery-new-pass').value;
      const confirmPass = document.getElementById('recovery-confirm-pass').value;
      const errorDiv = document.getElementById('recovery-error-3');
      errorDiv.style.display = 'none';

      if (!newPass || newPass.length < 6) {
        errorDiv.textContent = 'La contraseña debe tener al menos 6 caracteres.';
        errorDiv.style.display = 'block';
        return;
      }

      if (newPass !== confirmPass) {
        errorDiv.textContent = 'Las contraseñas no coinciden.';
        errorDiv.style.display = 'block';
        return;
      }

      try {
        await window.api.auth.cambiarPassword({
          codigo_id: this.codigoId,
          usuario_id: this.usuarioId,
          nueva_password: newPass,
        });
        Toast.success('¡Contraseña actualizada! Ya podés iniciar sesión.');
        App.showAuth('login');
      } catch (err) {
        errorDiv.textContent = err.message;
        errorDiv.style.display = 'block';
      }
    });

    // Volver al login
    document.getElementById('recovery-back-link').addEventListener('click', (e) => {
      e.preventDefault();
      App.showAuth('login');
    });

    // Alternar a Clave Maestra
    document.getElementById('recovery-master-link').addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById('recovery-step-1').classList.add('hidden');
      document.getElementById('recovery-step-master').classList.remove('hidden');
      document.getElementById('recovery-master-key')?.focus();
    });

    document.getElementById('recovery-email-link').addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById('recovery-step-master').classList.add('hidden');
      document.getElementById('recovery-step-1').classList.remove('hidden');
    });

    document.getElementById('recovery-master-btn').addEventListener('click', async () => {
      const claveMaestra = document.getElementById('recovery-master-key').value;
      const nuevaPassword = document.getElementById('recovery-master-pass').value;
      const errorDiv = document.getElementById('recovery-error-master');
      errorDiv.style.display = 'none';

      if (!claveMaestra || !nuevaPassword || nuevaPassword.length < 6) {
        errorDiv.textContent = 'Ingresá la clave maestra y una contraseña de al menos 6 caracteres.';
        errorDiv.style.display = 'block';
        return;
      }

      try {
        await window.api.auth.recuperarMaestro({ claveMaestra, nuevaPassword });
        Toast.success('¡Contraseña restablecida! Ya podés iniciar sesión.');
        App.showAuth('login');
      } catch (err) {
        errorDiv.textContent = err.message;
        errorDiv.style.display = 'block';
      }
    });
  },

  goToStep(step) {
    this.step = step;

    // Ocultar todos los steps
    for (let i = 1; i <= 3; i++) {
      document.getElementById(`recovery-step-${i}`).classList.toggle('hidden', i !== step);
    }

    // Actualizar indicadores
    for (let i = 1; i <= 3; i++) {
      const indicator = document.getElementById(`step-indicator-${i}`);
      indicator.classList.remove('active', 'done');
      if (i === step) indicator.classList.add('active');
      if (i < step) indicator.classList.add('done');
    }

    for (let i = 1; i <= 2; i++) {
      const line = document.getElementById(`step-line-${i}`);
      line.classList.toggle('done', i < step);
    }

    // Auto-focus
    if (step === 2) {
      document.querySelector('#code-inputs input')?.focus();
    }
    if (step === 3) {
      document.getElementById('recovery-new-pass')?.focus();
    }
  },
};
