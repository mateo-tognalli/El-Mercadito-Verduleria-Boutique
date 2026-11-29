// ============================================================
// src/renderer/js/pages/nueva-venta.js
// Punto de Venta (POS) con búsqueda y lector de barras
// ============================================================

window.Pages = window.Pages || {};

window.Pages['nueva-venta'] = {
  cart: [],
  metodoPago: 'Efectivo',
  allProductos: [],
  interesPct: 0,
  descuentoPct: 0,

  render() {
    return `
      <div class="page-container" style="padding-bottom:8px;">
        <div class="page-header" style="margin-bottom:16px;">
          <div class="page-header-left">
            <div class="page-header-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
              </svg>
            </div>
            <div>
              <h1 class="page-title">Nueva Venta</h1>
              <p class="page-subtitle">Escaneá o buscá productos para agregar</p>
            </div>
          </div>
        </div>

        <div class="pos-layout">
          <!-- Lado izquierdo: Búsqueda y lista de productos -->
          <div class="pos-products">
            <div class="pos-search">
              <div class="search-bar" style="max-width:100%;">
                <span class="search-icon">${App.icons.search}</span>
                <input type="text" id="pos-search-input" class="form-input barcode-target"
                       placeholder="🔍 Buscar producto o escanear código de barras..." autofocus>
              </div>
            </div>
            <div class="pos-product-list" id="pos-product-list">
              <div class="table-empty" style="padding:40px;"><p>Cargando productos...</p></div>
            </div>
          </div>

          <!-- Lado derecho: Carrito -->
          <div class="pos-cart">
            <div class="pos-cart-header">
              🛒 Carrito <span id="cart-count" class="badge badge-primary" style="margin-left:8px;">0</span>
            </div>

            <div class="pos-cart-items" id="pos-cart-items">
              <div class="pos-cart-empty">
                <div>
                  <div style="font-size:32px;margin-bottom:8px;">🛒</div>
                  <p>Agregá productos para comenzar</p>
                </div>
              </div>
            </div>

            <div class="pos-cart-footer">
              <!-- ── Sección Totales ── -->
              <div class="pos-totales-section">
                <div class="pos-totales-title">Totales</div>

                <div class="pos-totales-body">
                  <!-- Columna izquierda: inputs de Int. y Desc. -->
                  <div class="pos-totales-inputs">
                    <div class="pos-totales-input-group">
                      <label class="pos-totales-input-label">Int. %</label>
                      <input type="number" id="pos-interes" class="pos-totales-input" value="0.00" min="0" max="100" step="0.01">
                    </div>
                    <div class="pos-totales-input-group">
                      <label class="pos-totales-input-label">Desc. %</label>
                      <input type="number" id="pos-descuento" class="pos-totales-input" value="0.00" min="0" max="100" step="0.01">
                    </div>
                  </div>

                  <!-- Columna derecha: desglose de totales -->
                  <div class="pos-totales-breakdown">
                    <div class="pos-totales-row">
                      <span class="pos-totales-label">SubTotal</span>
                      <span class="pos-totales-value" id="totales-subtotal">$ 0,00</span>
                    </div>
                    <div class="pos-totales-row">
                      <span class="pos-totales-label">Interés</span>
                      <span class="pos-totales-value" id="totales-interes">$ 0</span>
                    </div>
                    <div class="pos-totales-row pos-totales-row-bold">
                      <span class="pos-totales-label">Total</span>
                      <span class="pos-totales-value" id="totales-con-interes">$ 0,00</span>
                    </div>
                    <div class="pos-totales-row">
                      <span class="pos-totales-label">Desc.</span>
                      <span class="pos-totales-value" id="totales-descuento">$ 0</span>
                    </div>
                    <div class="pos-totales-row pos-totales-row-final">
                      <span class="pos-totales-label">Total</span>
                      <span class="pos-totales-value" id="totales-final">$ 0,00</span>
                    </div>
                  </div>
                </div>
              </div>

              <div class="pos-payment-methods">
                <button class="pos-payment-btn selected" data-method="Efectivo" id="pay-efectivo">
                  💵 Efectivo
                </button>
                <button class="pos-payment-btn" data-method="Transferencia" id="pay-transferencia">
                  📱 Transferencia
                </button>
              </div>

              <button class="btn btn-primary btn-block btn-lg" id="btn-cobrar" disabled>
                Realizar Venta
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  async init() {
    this.cart = [];
    this.metodoPago = 'Efectivo';
    this.interesPct = 0;
    this.descuentoPct = 0;

    // Cargar productos
    try {
      this.allProductos = await window.api.productos.listar({});
      this.renderProductList(this.allProductos);
    } catch (e) {
      Toast.error('Error al cargar productos: ' + e.message);
    }

    // Búsqueda
    const searchInput = document.getElementById('pos-search-input');
    let searchTimeout;
    searchInput.addEventListener('input', (e) => {
      clearTimeout(searchTimeout);
      const query = e.target.value.toLowerCase().trim();
      searchTimeout = setTimeout(() => {
        const filtered = this.allProductos.filter(p =>
          p.nombre.toLowerCase().includes(query) ||
          (p.codigo_barras && p.codigo_barras.toLowerCase().includes(query))
        );
        this.renderProductList(filtered);
      }, 200);
    });

    // Enter en búsqueda → buscar por código de barras exacto
    searchInput.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const code = searchInput.value.trim();
        if (!code) return;

        const producto = this.allProductos.find(p => p.codigo_barras === code);
        if (producto) {
          this.addToCart(producto);
          searchInput.value = '';
          this.renderProductList(this.allProductos);
          Toast.success(`${producto.nombre} agregado al carrito.`);
        } else {
          Toast.warning(`Producto con código "${code}" no encontrado.`);
        }
      }
    });

    // Barcode scanner
    BarcodeScanner.start((code) => {
      const producto = this.allProductos.find(p => p.codigo_barras === code);
      if (producto) {
        this.addToCart(producto);
        Toast.success(`${producto.nombre} agregado al carrito.`);
      } else {
        Toast.warning(`Código "${code}" no encontrado.`);
      }
    });

    // Interés y Descuento inputs
    const interesInput = document.getElementById('pos-interes');
    const descuentoInput = document.getElementById('pos-descuento');

    interesInput.addEventListener('input', () => {
      this.interesPct = parseFloat(interesInput.value) || 0;
      this.updateTotales();
    });

    descuentoInput.addEventListener('input', () => {
      this.descuentoPct = parseFloat(descuentoInput.value) || 0;
      this.updateTotales();
    });

    // Métodos de pago
    document.getElementById('pay-efectivo').addEventListener('click', () => this.setPaymentMethod('Efectivo'));
    document.getElementById('pay-transferencia').addEventListener('click', () => this.setPaymentMethod('Transferencia'));

    // Cobrar
    document.getElementById('btn-cobrar').addEventListener('click', () => this.confirmarVenta());
  },

  destroy() {
    BarcodeScanner.stop();
  },

  renderProductList(productos) {
    const container = document.getElementById('pos-product-list');

    if (productos.length === 0) {
      container.innerHTML = '<div class="table-empty" style="padding:40px;"><p>Sin resultados</p></div>';
      return;
    }

    container.innerHTML = productos.map(p => {
      const stock = parseFloat(p.stock);
      const disabled = stock <= 0 ? 'style="opacity:0.5;pointer-events:none;"' : '';

      return `
        <div class="pos-product-item" ${disabled} onclick="Pages['nueva-venta'].addToCart(${JSON.stringify(p).replace(/"/g, '&quot;')})">
          <div class="pos-product-info">
            <div class="pos-product-name">${p.nombre}</div>
            <div class="pos-product-code">${p.codigo_barras || 'Sin código'}</div>
          </div>
          <div class="pos-product-stock ${stock <= 0 ? 'text-danger' : 'text-muted'}">
            Stock: ${stock.toFixed(1)}
          </div>
          <div class="pos-product-price">${App.formatCurrency(p.precio_venta)}</div>
        </div>
      `;
    }).join('');
  },

  addToCart(producto) {
    const existing = this.cart.find(item => item.producto_id === producto.id);

    if (existing) {
      const newQty = existing.cantidad + 1;
      if (newQty > parseFloat(producto.stock)) {
        Toast.warning(`Stock insuficiente para "${producto.nombre}".`);
        return;
      }
      existing.cantidad = newQty;
    } else {
      if (parseFloat(producto.stock) <= 0) {
        Toast.warning(`"${producto.nombre}" no tiene stock.`);
        return;
      }
      this.cart.push({
        producto_id: producto.id,
        nombre: producto.nombre,
        precio_unitario: parseFloat(producto.precio_venta),
        cantidad: 1,
        stock_disponible: parseFloat(producto.stock),
      });
    }

    this.renderCart();
  },

  updateCartQty(productoId, delta) {
    const item = this.cart.find(i => i.producto_id === productoId);
    if (!item) return;

    const newQty = item.cantidad + delta;
    if (newQty <= 0) {
      this.cart = this.cart.filter(i => i.producto_id !== productoId);
    } else if (newQty > item.stock_disponible) {
      Toast.warning('Stock insuficiente.');
      return;
    } else {
      item.cantidad = newQty;
    }

    this.renderCart();
  },

  removeFromCart(productoId) {
    this.cart = this.cart.filter(i => i.producto_id !== productoId);
    this.renderCart();
  },

  /**
   * Calcula los totales del carrito.
   * Devuelve { subtotal, interesAmount, totalConInteres, descuentoAmount, totalFinal }
   */
  calcularTotales() {
    const subtotal = this.cart.reduce((sum, item) => sum + (item.cantidad * item.precio_unitario), 0);
    const interesAmount = subtotal * (this.interesPct / 100);
    const totalConInteres = subtotal + interesAmount;
    const descuentoAmount = totalConInteres * (this.descuentoPct / 100);
    const totalFinal = totalConInteres - descuentoAmount;

    return { subtotal, interesAmount, totalConInteres, descuentoAmount, totalFinal };
  },

  /**
   * Actualiza la sección de Totales en el DOM.
   */
  updateTotales() {
    const { subtotal, interesAmount, totalConInteres, descuentoAmount, totalFinal } = this.calcularTotales();

    const subtotalEl = document.getElementById('totales-subtotal');
    const interesEl = document.getElementById('totales-interes');
    const conInteresEl = document.getElementById('totales-con-interes');
    const descuentoEl = document.getElementById('totales-descuento');
    const finalEl = document.getElementById('totales-final');

    if (subtotalEl) subtotalEl.textContent = App.formatCurrency(subtotal);
    if (interesEl) interesEl.textContent = App.formatCurrency(interesAmount);
    if (conInteresEl) conInteresEl.textContent = App.formatCurrency(totalConInteres);
    if (descuentoEl) descuentoEl.textContent = App.formatCurrency(descuentoAmount);
    if (finalEl) finalEl.textContent = App.formatCurrency(totalFinal);
  },

  renderCart() {
    const container = document.getElementById('pos-cart-items');
    const countEl = document.getElementById('cart-count');
    const cobrarBtn = document.getElementById('btn-cobrar');

    if (this.cart.length === 0) {
      container.innerHTML = `
        <div class="pos-cart-empty">
          <div>
            <div style="font-size:32px;margin-bottom:8px;">🛒</div>
            <p>Agregá productos para comenzar</p>
          </div>
        </div>`;
      countEl.textContent = '0';
      cobrarBtn.disabled = true;
      this.updateTotales();
      return;
    }

    container.innerHTML = this.cart.map(item => {
      const subtotal = item.cantidad * item.precio_unitario;
      return `
        <div class="pos-cart-item">
          <div class="pos-cart-item-info">
            <div class="pos-cart-item-name">${item.nombre}</div>
            <div class="pos-cart-item-price">${App.formatCurrency(item.precio_unitario)} c/u</div>
          </div>
          <div class="pos-cart-qty">
            <button onclick="Pages['nueva-venta'].updateCartQty(${item.producto_id}, -1)">−</button>
            <span>${item.cantidad}</span>
            <button onclick="Pages['nueva-venta'].updateCartQty(${item.producto_id}, 1)">+</button>
          </div>
          <div class="pos-cart-item-subtotal">${App.formatCurrency(subtotal)}</div>
          <button class="pos-cart-item-remove" onclick="Pages['nueva-venta'].removeFromCart(${item.producto_id})">
            ${App.icons.x}
          </button>
        </div>
      `;
    }).join('');

    countEl.textContent = this.cart.length;
    cobrarBtn.disabled = false;
    this.updateTotales();
  },

  setPaymentMethod(method) {
    this.metodoPago = method;
    document.querySelectorAll('.pos-payment-btn').forEach(btn => {
      btn.classList.toggle('selected', btn.dataset.method === method);
    });
  },

  async confirmarVenta() {
    if (this.cart.length === 0) return;

    const { subtotal, interesAmount, totalConInteres, descuentoAmount, totalFinal } = this.calcularTotales();

    // Construir tabla de productos para el modal
    const itemsTableHTML = `
      <table style="width:100%; margin-bottom:12px;">
        <thead>
          <tr>
            <th style="text-align:left;">Producto</th>
            <th style="text-align:right;">Cant.</th>
            <th style="text-align:right;">Precio</th>
            <th style="text-align:right;">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          ${this.cart.map(item => {
            const sub = item.cantidad * item.precio_unitario;
            return `<tr>
              <td>${item.nombre}</td>
              <td style="text-align:right;">${item.cantidad}</td>
              <td style="text-align:right;">${App.formatCurrency(item.precio_unitario)}</td>
              <td style="text-align:right;font-weight:600;">${App.formatCurrency(sub)}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>`;

    // Construir desglose de totales
    let totalesHTML = `
      <div style="border-top:2px solid var(--border); padding-top:10px; margin-top:4px;">
        <div class="pos-modal-totales">
          <div class="pos-modal-totales-row">
            <span>SubTotal</span>
            <span style="font-weight:600;">${App.formatCurrency(subtotal)}</span>
          </div>`;

    if (this.interesPct > 0) {
      totalesHTML += `
          <div class="pos-modal-totales-row">
            <span>Interés (${this.interesPct}%)</span>
            <span>${App.formatCurrency(interesAmount)}</span>
          </div>`;
    }

    if (this.descuentoPct > 0) {
      totalesHTML += `
          <div class="pos-modal-totales-row">
            <span>Descuento (${this.descuentoPct}%)</span>
            <span>- ${App.formatCurrency(descuentoAmount)}</span>
          </div>`;
    }

    totalesHTML += `
          <div class="pos-modal-totales-row" style="border-top:2px solid var(--text); padding-top:8px; margin-top:6px;">
            <span style="font-size:16px;font-weight:800;">TOTAL</span>
            <span style="font-size:18px;font-weight:800;color:var(--primary);">${App.formatCurrency(totalFinal)}</span>
          </div>
        </div>
      </div>`;

    const metodoPagoLabel = this.metodoPago === 'Efectivo' ? '💵 Efectivo' : '📱 Transferencia';

    Modal.open({
      title: 'Confirmar Venta',
      size: 'lg',
      body: `
        <div style="margin-bottom:12px;">
          <span class="badge badge-primary" style="font-size:13px;padding:6px 16px;">
            ${metodoPagoLabel}
          </span>
          <span class="text-muted" style="margin-left:8px;">${this.cart.length} producto(s)</span>
        </div>
        ${itemsTableHTML}
        ${totalesHTML}
      `,
      saveText: 'Realizar Venta',
      saveClass: 'btn-primary',
      onSave: async () => {
        try {
          Modal.setLoading(true);

          const ventaData = {
            cliente_id: null,
            metodo_pago: this.metodoPago,
            subtotal,
            interes_pct: this.interesPct,
            descuento_pct: this.descuentoPct,
            items: this.cart.map(item => ({
              producto_id: item.producto_id,
              cantidad: item.cantidad,
              precio_unitario: item.precio_unitario,
            })),
          };

          const result = await window.api.ventas.crear(ventaData);

          Modal.close();
          Toast.success(`¡Venta #${result.id} registrada! Total: ${App.formatCurrency(result.total)}`);

          // Resetear el carrito y los porcentajes
          this.cart = [];
          this.interesPct = 0;
          this.descuentoPct = 0;
          this.renderCart();

          // Resetear inputs
          const interesInput = document.getElementById('pos-interes');
          const descuentoInput = document.getElementById('pos-descuento');
          if (interesInput) interesInput.value = '0.00';
          if (descuentoInput) descuentoInput.value = '0.00';

          // Recargar productos (stock actualizado)
          this.allProductos = await window.api.productos.listar({});
          this.renderProductList(this.allProductos);

          // Mostrar comprobante automáticamente
          setTimeout(() => this.mostrarComprobante(result.id), 400);

        } catch (error) {
          Modal.setLoading(false);
          Toast.error('Error al registrar la venta: ' + error.message);
        }
      },
    });
  },

  /**
   * Muestra el comprobante de una venta en un modal con opción de imprimir.
   */
  async mostrarComprobante(ventaId) {
    try {
      const data = await window.api.ventas.comprobante(ventaId);
      const { venta, items, nombreNegocio, fechaStr, totales } = data;

      const itemsHTML = items.map((item, i) => `
        <tr>
          <td style="padding:4px 0;border-bottom:1px dashed #ddd;">${i + 1}</td>
          <td style="padding:4px 8px;border-bottom:1px dashed #ddd;">${item.producto_nombre}</td>
          <td style="padding:4px 0;text-align:right;border-bottom:1px dashed #ddd;">${parseFloat(item.cantidad).toFixed(0)}</td>
          <td style="padding:4px 0;text-align:right;border-bottom:1px dashed #ddd;">${App.formatCurrency(item.precio_unitario)}</td>
          <td style="padding:4px 0;text-align:right;border-bottom:1px dashed #ddd;font-weight:600;">${App.formatCurrency(item.subtotal)}</td>
        </tr>
      `).join('');

      let totalesHTML = `
        <div class="comprobante-totales">
          <div class="comprobante-totales-row">
            <span>SubTotal</span>
            <span>${App.formatCurrency(totales.subtotal)}</span>
          </div>`;

      if (totales.interesPct > 0) {
        totalesHTML += `
          <div class="comprobante-totales-row">
            <span>Interés (${totales.interesPct}%)</span>
            <span>${App.formatCurrency(totales.interesAmount)}</span>
          </div>`;
      }

      if (totales.descuentoPct > 0) {
        totalesHTML += `
          <div class="comprobante-totales-row">
            <span>Descuento (${totales.descuentoPct}%)</span>
            <span>- ${App.formatCurrency(totales.descuentoAmount)}</span>
          </div>`;
      }

      totalesHTML += `
          <div class="comprobante-totales-row comprobante-total-final">
            <span>TOTAL</span>
            <span>${App.formatCurrency(totales.totalFinal)}</span>
          </div>
        </div>`;

      const metodoPagoLabel = venta.metodo_pago === 'Efectivo' ? '💵 Efectivo' : '📱 Transferencia';

      const comprobanteInnerHTML = `
        <div class="comprobante">
          <div class="comprobante-header">
            <div class="comprobante-negocio">${nombreNegocio}</div>
            <div class="comprobante-info">
              <span>Comprobante N° <strong>${venta.id}</strong></span>
              <span>${fechaStr}</span>
            </div>
          </div>

          <div class="comprobante-meta">
            <span>Cliente: <strong>${venta.cliente_nombre || 'Consumidor Final'}</strong></span>
            <span>Pago: <strong>${metodoPagoLabel}</strong></span>
          </div>

          <table class="comprobante-table">
            <thead>
              <tr>
                <th style="width:30px;">#</th>
                <th>Producto</th>
                <th style="text-align:right;">Cant.</th>
                <th style="text-align:right;">Precio</th>
                <th style="text-align:right;">Subtotal</th>
              </tr>
            </thead>
            <tbody>${itemsHTML}</tbody>
          </table>

          ${totalesHTML}

          <div class="comprobante-footer">
            ¡Gracias por su compra!
          </div>
        </div>
      `;

      Modal.open({
        title: `Comprobante de Venta #${venta.id}`,
        size: 'lg',
        body: `
          <div id="comprobante-print-area">${comprobanteInnerHTML}</div>

          <div class="comprobante-print-actions" style="display:flex; gap:8px; margin-top:20px; flex-wrap:wrap; justify-content:center;">
            <button class="btn btn-primary" id="btn-print-pdf">📄 Generar PDF</button>
            <button class="btn btn-secondary" id="btn-print-fiscal">🧾 Impresora fiscal</button>
          </div>
        `,
        onOpen: () => {
          const htmlImpresion = this._buildComprobanteImpresionDocumento(venta.id, comprobanteInnerHTML);
          const htmlPDF = this._buildComprobantePDFDocumento(venta, comprobanteInnerHTML);

          document.getElementById('btn-print-pdf')?.addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            try {
              const resultado = await window.api.impresion.generarPDF({
                html: htmlPDF,
                filename: `Comprobante-${venta.id}.pdf`,
              });
              if (resultado.success) {
                Toast.success('PDF generado correctamente.');
              } else if (!resultado.canceled) {
                Toast.error('No se pudo generar el PDF.');
              }
            } catch (error) {
              Toast.error('Error al generar el PDF: ' + error.message);
            } finally {
              btn.disabled = false;
            }
          });

          document.getElementById('btn-print-impresora')?.addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            try {
              const resultado = await window.api.impresion.imprimir({ html: htmlImpresion });
              if (!resultado.success && resultado.error) {
                Toast.error('No se pudo imprimir: ' + resultado.error);
              }
            } catch (error) {
              Toast.error('Error al imprimir: ' + error.message);
            } finally {
              btn.disabled = false;
            }
          });

          document.getElementById('btn-print-fiscal')?.addEventListener('click', () => {
            Toast.info('Controladora fiscal: función en desarrollo. Vas a poder configurarla desde Configuración cuando tengas el equipo disponible.');
          });
        },
      });
    } catch (error) {
      Toast.error('Error al cargar comprobante: ' + error.message);
    }
  },

  /**
   * Documento HTML angosto tipo ticket, usado al enviar a la impresora térmica.
   */
  _buildComprobanteImpresionDocumento(ventaId, innerHTML) {
    return `
      <html>
        <head>
          <meta charset="utf-8">
          <title>Comprobante #${ventaId}</title>
          <style>
            * { margin:0; padding:0; box-sizing:border-box; }
            body { font-family: 'Segoe UI', Arial, sans-serif; font-size:12px; padding:16px; max-width:380px; margin:0 auto; }
            .comprobante-header { text-align:center; margin-bottom:12px; padding-bottom:10px; border-bottom:2px solid #333; }
            .comprobante-negocio { font-size:18px; font-weight:800; margin-bottom:4px; }
            .comprobante-info { display:flex; justify-content:space-between; font-size:11px; color:#666; }
            .comprobante-meta { display:flex; justify-content:space-between; font-size:11px; margin-bottom:10px; padding:6px 0; border-bottom:1px dashed #ccc; }
            table { width:100%; border-collapse:collapse; margin-bottom:10px; }
            thead th { text-align:left; font-size:10px; text-transform:uppercase; letter-spacing:0.5px; padding:4px 0; border-bottom:1px solid #333; color:#666; }
            tbody td { padding:4px 0; border-bottom:1px dashed #ddd; font-size:11px; }
            .comprobante-totales { padding-top:8px; }
            .comprobante-totales-row { display:flex; justify-content:space-between; padding:3px 0; font-size:12px; }
            .comprobante-total-final { border-top:2px solid #333; padding-top:6px; margin-top:4px; font-size:16px; font-weight:800; }
            .comprobante-footer { text-align:center; margin-top:16px; padding-top:10px; border-top:1px dashed #ccc; font-size:11px; color:#666; }
            @media print { body { padding:0; } }
          </style>
        </head>
        <body>${innerHTML}</body>
      </html>
    `;
  },

  /**
   * Documento HTML tipo factura/recibo, pensado para ocupar una hoja A4 completa.
   */
  _buildComprobantePDFDocumento(venta, innerHTML) {
    return `
      <html>
        <head>
          <meta charset="utf-8">
          <title>Comprobante #${venta.id}</title>
          <style>
            * { margin:0; padding:0; box-sizing:border-box; }
            @page { size: A4; margin: 0; }
            html, body { width:210mm; min-height:297mm; }
            body {
              font-family: 'Segoe UI', Arial, sans-serif;
              font-size:14px;
              color:#222;
              padding:22mm 20mm;
            }
            .comprobante {
              max-width:100%;
              border:1px solid #e0e0e0;
              border-radius:14px;
              padding:40px 44px;
              box-shadow:0 2px 14px rgba(0,0,0,0.06);
            }
            .comprobante-header { text-align:center; margin-bottom:28px; padding-bottom:22px; border-bottom:3px solid #1A6B3C; }
            .comprobante-negocio { font-size:30px; font-weight:800; color:#1A6B3C; margin-bottom:8px; letter-spacing:0.3px; }
            .comprobante-info { display:flex; justify-content:space-between; font-size:13px; color:#666; margin-top:8px; }
            .comprobante-meta {
              display:flex; justify-content:space-between; font-size:13px;
              margin-bottom:24px; padding:14px 18px; background:#f6f9f7; border-radius:10px;
            }
            table { width:100%; border-collapse:collapse; margin-bottom:24px; }
            thead th {
              text-align:left; font-size:12px; text-transform:uppercase; letter-spacing:0.5px;
              padding:12px 10px; background:#1A6B3C; color:#fff;
            }
            thead th:first-child { border-radius:8px 0 0 8px; }
            thead th:last-child { border-radius:0 8px 8px 0; }
            tbody td { padding:12px 10px; border-bottom:1px solid #eee; font-size:13px; }
            tbody tr:nth-child(even) { background:#fafafa; }
            .comprobante-totales { padding-top:8px; max-width:320px; margin-left:auto; }
            .comprobante-totales-row { display:flex; justify-content:space-between; padding:7px 0; font-size:14px; }
            .comprobante-total-final {
              border-top:2px solid #1A6B3C; padding-top:14px; margin-top:8px;
              font-size:22px; font-weight:800; color:#1A6B3C;
            }
            .comprobante-footer {
              text-align:center; margin-top:40px; padding-top:22px;
              border-top:1px dashed #ccc; font-size:13px; color:#888;
            }
          </style>
        </head>
        <body>${innerHTML}</body>
      </html>
    `;
  },
};
