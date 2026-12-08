// ============================================================
// src/renderer/js/components/modal.js
// Componente de modal reutilizable con Focus Trap y protección contra cierre accidental
// ============================================================

const Modal = {
  overlay: null,
  _keyHandler: null,
  _onCloseCallback: null,
  _previousFocus: null,

  _getFocusableElements(container) {
    if (!container) return [];
    const selector = [
      'a[href]',
      'button:not([disabled])',
      'input:not([disabled]):not([type="hidden"])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
    ].join(', ');

    return Array.from(container.querySelectorAll(selector)).filter((el) => {
      return el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden';
    });
  },

  open(options) {
    this.close(true); // Cerrar cualquier modal previo sin disparar restauraciones intermedias

    const {
      title = '',
      body = '',
      size = '',
      saveText = 'Guardar',
      saveClass = 'btn-primary',
      onSave = null,
      onOpen = null,
      onClose = null,
    } = options;

    this._previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this._onCloseCallback = typeof onClose === 'function' ? onClose : null;

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal ${size === 'lg' ? 'modal-lg' : ''}" role="dialog" aria-modal="true" tabindex="-1">
        <div class="modal-header">
          <h3 class="modal-title">${title}</h3>
          <button type="button" class="modal-close" id="modal-close-btn" title="Cerrar (Esc)">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <div class="modal-body">${body}</div>
        ${onSave ? `
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" id="modal-cancel-btn">Cancelar</button>
            <button type="button" class="btn ${saveClass}" id="modal-save-btn">${saveText}</button>
          </div>
        ` : ''}
      </div>
    `;

    document.body.appendChild(overlay);
    this.overlay = overlay;
    const modalBox = overlay.querySelector('.modal');

    requestAnimationFrame(() => overlay.classList.add('visible'));

    overlay.querySelector('#modal-close-btn').addEventListener('click', () => this.close());
    overlay.querySelector('#modal-cancel-btn')?.addEventListener('click', () => this.close());

    if (onSave) {
      const saveBtn = overlay.querySelector('#modal-save-btn');
      saveBtn.addEventListener('click', () => {
        if (saveBtn.disabled) return;
        onSave();
      });
    }

    // Cerrar solo si tanto mousedown como mouseup ocurrieron fuera del cuadro del modal
    let startedOutside = false;
    overlay.addEventListener('mousedown', (e) => {
      startedOutside = e.target === overlay;
    });
    overlay.addEventListener('mouseup', (e) => {
      if (startedOutside && e.target === overlay) {
        this.close();
      }
      startedOutside = false;
    });

    // Focus Trap (Tab / Shift+Tab) + cierre con Escape
    this._keyHandler = (e) => {
      if (this.overlay !== overlay) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
        return;
      }

      if (e.key === 'Tab') {
        const focusables = this._getFocusableElements(modalBox);
        if (focusables.length === 0) {
          e.preventDefault();
          modalBox.focus();
          return;
        }

        const firstEl = focusables[0];
        const lastEl = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (!modalBox.contains(active)) {
          e.preventDefault();
          firstEl.focus();
          return;
        }

        if (e.shiftKey) {
          if (active === firstEl || active === modalBox) {
            e.preventDefault();
            lastEl.focus();
          }
        } else {
          if (active === lastEl) {
            e.preventDefault();
            firstEl.focus();
          }
        }
      }
    };
    document.addEventListener('keydown', this._keyHandler, true);

    requestAnimationFrame(() => {
      if (onOpen) {
        onOpen(overlay);
      }
      // Garantizar que el foco quede dentro del modal si onOpen no enfocó ningún elemento
      if (!modalBox.contains(document.activeElement)) {
        const focusables = this._getFocusableElements(modalBox);
        if (focusables.length > 0) {
          focusables[0].focus();
        } else {
          modalBox.focus();
        }
      }
    });
  },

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
      onOpen: (overlay) => {
        overlay.querySelector('#modal-save-btn')?.focus();
      },
    });
  },

  close(silent = false) {
    if (this._keyHandler) {
      document.removeEventListener('keydown', this._keyHandler, true);
      this._keyHandler = null;
    }

    if (this.overlay) {
      const targetOverlay = this.overlay;
      this.overlay = null;
      targetOverlay.style.pointerEvents = 'none';
      targetOverlay.classList.remove('visible');
      setTimeout(() => {
        targetOverlay.remove();
      }, 250);
    }

    const onCloseCb = this._onCloseCallback;
    const prevFocus = this._previousFocus;
    this._onCloseCallback = null;
    this._previousFocus = null;

    if (!silent) {
      if (onCloseCb) {
        onCloseCb();
      } else if (prevFocus && document.body.contains(prevFocus)) {
        prevFocus.focus();
      }
    }
  },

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