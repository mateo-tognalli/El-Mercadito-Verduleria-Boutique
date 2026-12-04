// ============================================================
// src/renderer/js/components/modal.js
// Componente de modal reutilizable.
// Uso: Modal.open({ title, body, onSave }), Modal.confirm(...)
// ============================================================

const Modal = {
  overlay: null,

  /**
   * Abre un modal genérico.
   * @param {Object} options
   * @param {string} options.title - Título del modal
   * @param {string} options.body - HTML del cuerpo
   * @param {string} [options.size] - 'lg' para modal grande
   * @param {string} [options.saveText] - Texto del botón guardar (default: 'Guardar')
   * @param {string} [options.saveClass] - Clase CSS del botón guardar
   * @param {Function} [options.onSave] - Callback al hacer click en guardar
   * @param {Function} [options.onOpen] - Callback después de abrir (para bindings)
   */
  open(options) {
    this.close(); // Cerrar cualquier modal previo de forma aislada

    const {
      title = '',
      body = '',
      size = '',
      saveText = 'Guardar',
      saveClass = 'btn-primary',
      onSave = null,
      onOpen = null,
    } = options;

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal ${size === 'lg' ? 'modal-lg' : ''}">
        <div class="modal-header">
          <h3 class="modal-title">${title}</h3>
          <button class="modal-close" id="modal-close-btn">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <div class="modal-body">${body}</div>
        ${onSave ? `
          <div class="modal-footer">
            <button class="btn btn-secondary" id="modal-cancel-btn">Cancelar</button>
            <button class="btn ${saveClass}" id="modal-save-btn">${saveText}</button>
          </div>
        ` : ''}
      </div>
    `;

    document.body.appendChild(overlay);
    this.overlay = overlay;

    // Trigger animation
    requestAnimationFrame(() => overlay.classList.add('visible'));

    // Event listeners
    overlay.querySelector('#modal-close-btn').addEventListener('click', () => this.close());
    overlay.querySelector('#modal-cancel-btn')?.addEventListener('click', () => this.close());

    if (onSave) {
      const saveBtn = overlay.querySelector('#modal-save-btn');
      saveBtn.addEventListener('click', () => {
        if (saveBtn.disabled) return;
        onSave();
      });
    }

    // Cerrar con click fuera del modal
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) this.close();
    });

    // Cerrar con Escape
    this._escHandler = (e) => {
      if (e.key === 'Escape') this.close();
    };
    document.addEventListener('keydown', this._escHandler);

    // Callback después de abrir
    if (onOpen) {
      requestAnimationFrame(() => onOpen(overlay));
    }
  },

  /**
   * Modal de confirmación (tipo confirm dialog).
   */
  confirm(title, message, onConfirm, confirmText = 'Confirmar') {
    this.open({
      title,
      body: `<p style="font-size: 14px; color: var(--text-secondary); line-height: 1.6;">${message}</p>`,
      saveText: confirmText,
      saveClass: 'btn-danger',
      onSave: () => {
        this.close();
        if (onConfirm) onConfirm();
      },
    });
  },

  /**
   * Cierra el modal activo sin afectar a futuros modales.
   */
  close() {
    if (this.overlay) {
      const targetOverlay = this.overlay;
      this.overlay = null;
      targetOverlay.style.pointerEvents = 'none';
      targetOverlay.classList.remove('visible');
      setTimeout(() => {
        targetOverlay.remove();
      }, 250);
    }
    if (this._escHandler) {
      document.removeEventListener('keydown', this._escHandler);
      this._escHandler = null;
    }
  },

  /**
   * Helper: establece loading en el botón guardar.
   */
  setLoading(loading) {
    const btn = this.overlay?.querySelector('#modal-save-btn');
    if (!btn) return;
    btn.disabled = loading;
    if (loading) {
      btn.dataset.originalText = btn.textContent;
      btn.innerHTML = '<span class="loading-spinner"></span>';
    } else {
      btn.textContent = btn.dataset.originalText || 'Guardar';
    }
  },
};