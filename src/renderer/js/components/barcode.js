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
  MAX_INTER_KEY_DELAY: 50,
  // Largo mínimo del código para considerarlo válido
  MIN_CODE_LENGTH: 3,

  /**
   * Inicia la escucha del lector de barras.
   * @param {Function} callback - Se llama con el código escaneado.
   */
  start(callback) {
    if (this._listening) return;

    this._callback = callback;
    this._listening = true;
    this._handler = this._onKeyDown.bind(this);
    document.addEventListener('keydown', this._handler);
  },

  /**
   * Detiene la escucha.
   */
  stop() {
    if (!this._listening) return;

    this._listening = false;
    document.removeEventListener('keydown', this._handler);
    this._handler = null;
    this._callback = null;
    this._buffer = '';
  },

  _onKeyDown(e) {
    // Ignorar si el foco está en un input de texto (el usuario está escribiendo)
    const activeEl = document.activeElement;
    const isTypingInInput = activeEl &&
      (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA') &&
      !activeEl.classList.contains('barcode-target');

    if (isTypingInInput) return;

    const now = Date.now();

    if (e.key === 'Enter') {
      // Si el buffer tiene contenido suficiente y fue escrito rápido → es un scan
      if (this._buffer.length >= this.MIN_CODE_LENGTH) {
        e.preventDefault();
        const code = this._buffer;
        this._buffer = '';
        if (this._callback) {
          this._callback(code);
        }
      }
      this._buffer = '';
      return;
    }

    // Solo aceptar caracteres imprimibles
    if (e.key.length !== 1) return;

    // Si pasó mucho tiempo desde la última tecla → reset (es un humano escribiendo)
    if (now - this._lastKeyTime > this.MAX_INTER_KEY_DELAY && this._buffer.length > 0) {
      this._buffer = '';
    }

    this._buffer += e.key;
    this._lastKeyTime = now;
  },
};
