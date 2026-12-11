// ============================================================
// src/renderer/js/components/barcode.js
// Captura de input de lector de código de barras físico.
// Los lectores de barras actúan como un teclado: escriben
// los dígitos del código rápidamente y terminan con Enter.
// ============================================================

const BarcodeScanner = {
  _buffer: '',
  _lastKeyTime: 0,
  _callback: null,
  _listening: false,

  // Tiempo máximo entre teclas para considerarlo un scan (ms)
  MAX_INTER_KEY_DELAY: 100,
  // Largo mínimo del código para considerarlo válido
  MIN_CODE_LENGTH: 3,

  start(callback) {
    this._buffer = '';
    this._lastKeyTime = 0;

    if (this._listening) {
      this._callback = callback;
      return;
    }

    this._callback = callback;
    this._listening = true;
    this._handler = this._onKeyDown.bind(this);
    document.addEventListener('keydown', this._handler, true);
  },

  stop() {
    if (!this._listening) return;

    this._listening = false;
    document.removeEventListener('keydown', this._handler, true);
    this._handler = null;
    this._callback = null;
    this._buffer = '';
    this._lastKeyTime = 0;
  },

  _onKeyDown(e) {
    // No interferir si hay un modal abierto
    if (document.querySelector('.modal-overlay.visible')) {
      this._buffer = '';
      return;
    }

    // Ignorar si el foco está en un campo de formulario (el input lo maneja directamente)
    const activeEl = document.activeElement;
    const isTypingInInput = activeEl && (
      activeEl.tagName === 'INPUT' ||
      activeEl.tagName === 'TEXTAREA' ||
      activeEl.tagName === 'SELECT' ||
      activeEl.isContentEditable
    );

    if (isTypingInInput) {
      this._buffer = '';
      return;
    }

    const now = Date.now();

    if (e.key === 'Enter') {
      if (this._buffer.length >= this.MIN_CODE_LENGTH) {
        e.preventDefault();
        e.stopPropagation();
        const code = this._buffer.trim();
        this._buffer = '';
        if (code && this._callback) {
          this._callback(code);
        }
      }
      this._buffer = '';
      return;
    }

    // Solo aceptar caracteres imprimibles
    if (e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey) return;

    // Si pasó mucho tiempo desde la última tecla → reset (es un humano escribiendo)
    if (now - this._lastKeyTime > this.MAX_INTER_KEY_DELAY && this._buffer.length > 0) {
      this._buffer = '';
    }

    this._buffer += e.key;
    this._lastKeyTime = now;
  },
};