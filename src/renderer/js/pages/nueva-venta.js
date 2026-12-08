window.Pages = window.Pages || {};

window.Pages['nueva-venta'] = {
  cart: [],
  metodoPago: 'Efectivo',
  allProductos: [],
  allClientes: [],
  interesPct: 0,
  descuentoPct: 0,
  uuidOperacionActual: null,
  _lastStockWarnProdId: null,
  _lastStockWarnAt: 0,

  render() {
    return `
      <style>
        .pos-cart-qty-input::-webkit-outer-spin-button,
        .pos-cart-qty-input::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        .pos-cart-qty-input {
          -moz-appearance: textfield;
          appearance: textfield;
        }
      </style>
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
          <div class="pos-products">
            <div class="pos-search">
              <div class="search-bar" style="max-width:100%;">
                <span class="search-icon">${App.icons.search}</span>
                <input type="text" id="pos-search-input" class="form-input barcode-target"
                       placeholder="Buscar producto o escanear código de barras..." autofocus>
              </div>
            </div>
            <div class="pos-product-list" id="pos-product-list">
              <div class="table-empty" style="padding:40px;"><p>Cargando productos...</p></div>
            </div>
          </div>

          <div class="pos-cart">
            <div class="pos-cart-header" style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
              <div style="display:flex; align-items:center; gap:8px;">
                <span>🛒 Carrito</span>
                <span id="cart-count" class="badge badge-primary">0</span>
              </div>
              <button type="button" id="btn-vaciar-carrito" title="Quitar todos los productos del carrito"
                      style="display:none; align-items:center; gap:5px; padding:5px 10px; font-size:12px; font-weight:600; color:var(--danger, #dc2626); background:rgba(220, 38, 38, 0.08); border:1px solid rgba(220, 38, 38, 0.25); border-radius:8px; cursor:pointer; transition:all 0.15s ease;">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                  <line x1="10" y1="11" x2="10" y2="17"/>
                  <line x1="14" y1="11" x2="14" y2="17"/>
                </svg>
                Vaciar
              </button>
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
              <div class="pos-totales-section">
                <div class="pos-totales-title">Totales</div>

                <div class="pos-totales-body">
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

                  <div class="pos-totales-breakdown">
                    <div class="pos-totales-row">
                      <span class="pos-totales-label">SubTotal</span>
                      <span class="pos-totales-value" id="totales-subtotal">$ 0,00</span>
                    </div>
                    <div class="pos-totales-row">
                      <span class="pos-totales-label">Interés</span>
                      <span class="pos-totales-value" id="totales-interes">$ 0,00</span>
                    </div>
                    <div class="pos-totales-row pos-totales-row-bold">
                      <span class="pos-totales-label">Total</span>
                      <span class="pos-totales-value" id="totales-con-interes">$ 0,00</span>
                    </div>
                    <div class="pos-totales-row">
                      <span class="pos-totales-label">Desc.</span>
                      <span class="pos-totales-value" id="totales-descuento">$ 0,00</span>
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
    this.uuidOperacionActual = crypto.randomUUID();
    this._lastStockWarnProdId = null;
    this._lastStockWarnAt = 0;

    await Promise.all([
      this.refreshProductosSilencioso(),
      this.refreshClientesSilencioso(),
    ]);

    const searchInput = document.getElementById('pos-search-input');
    this._searchTimeout = null;
    searchInput.addEventListener('input', (e) => {
      clearTimeout(this._searchTimeout);
      const query = e.target.value.toLowerCase().trim();
      this._searchTimeout = setTimeout(() => {
        const filtered = this.allProductos.filter(
          (p) =>
            p.nombre.toLowerCase().includes(query) ||
            (p.codigo_barras && p.codigo_barras.toLowerCase().includes(query))
        );
        this.renderProductList(filtered);
      }, 180);
    });

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (typeof BarcodeScanner !== 'undefined') BarcodeScanner._buffer = '';
        const rawCode = searchInput.value.trim();
        if (!rawCode) return;

        const producto = this.buscarProductoPorCodigo(rawCode);
        if (producto) {
          const agregado = this.addToCart(producto);
          searchInput.value = '';
          this.renderProductList(this.allProductos);
          if (agregado) {
            Toast.success(`${producto.nombre} agregado al carrito.`);
          }
          searchInput.focus();
        } else {
          Toast.warning(`Producto con código "${rawCode}" no encontrado.`);
          searchInput.select();
        }
      }
    });

    // Delegación de eventos para agregar productos al carrito
    document.getElementById('pos-product-list').addEventListener('click', (e) => {
      const itemEl = e.target.closest('.pos-product-item[data-product-id]');
      if (!itemEl) return;
      const prodId = Number(itemEl.dataset.productId);
      const producto = this.allProductos.find((p) => p.id === prodId);
      if (producto) {
        this.addToCart(producto);
        searchInput?.focus();
      }
    });

    // Botón para vaciar todo el carrito
    const clearCartBtn = document.getElementById('btn-vaciar-carrito');
    clearCartBtn.addEventListener('mouseenter', () => {
      clearCartBtn.style.background = 'rgba(220, 38, 38, 0.16)';
      clearCartBtn.style.borderColor = 'rgba(220, 38, 38, 0.45)';
    });
    clearCartBtn.addEventListener('mouseleave', () => {
      clearCartBtn.style.background = 'rgba(220, 38, 38, 0.08)';
      clearCartBtn.style.borderColor = 'rgba(220, 38, 38, 0.25)';
    });
    clearCartBtn.addEventListener('click', () => this.clearCart());

    // Delegación de eventos para acciones del carrito (✕, -, +, editar cantidad)
    const cartContainer = document.getElementById('pos-cart-items');
    cartContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-cart-action]');
      if (!btn) return;
      const prodId = Number(btn.dataset.id);
      const action = btn.dataset.cartAction;
      if (action === 'dec') this.updateCartQty(prodId, -1);
      else if (action === 'inc') this.updateCartQty(prodId, 1);
      else if (action === 'remove') this.removeFromCart(prodId);
    });

    cartContainer.addEventListener('change', (e) => {
      const input = e.target.closest('input.pos-cart-qty-input');
      if (!input) return;
      const prodId = Number(input.dataset.id);
      this.setCartQty(prodId, parseFloat(input.value));
    });

    if (typeof BarcodeScanner !== 'undefined') {
      BarcodeScanner.start((code) => {
        const producto = this.buscarProductoPorCodigo(code);
        if (producto) {
          const agregado = this.addToCart(producto);
          if (agregado) {
            Toast.success(`${producto.nombre} agregado al carrito.`);
          }
          document.getElementById('pos-search-input')?.focus();
        } else {
          Toast.warning(`Código "${code}" no encontrado.`);
        }
      });
    }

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

    document.getElementById('pay-efectivo').addEventListener('click', () => this.setPaymentMethod('Efectivo'));
    document.getElementById('pay-transferencia').addEventListener('click', () => this.setPaymentMethod('Transferencia'));
    document.getElementById('btn-cobrar').addEventListener('click', () => this.confirmarVenta());

    searchInput?.focus();
  },

  buscarProductoPorCodigo(rawCode) {
    const code = String(rawCode || '').trim().toLowerCase();
    if (!code) return null;

    // 1. Coincidencia exacta
    let prod = this.allProductos.find(
      (p) => (p.codigo_barras || '').trim().toLowerCase() === code
    );
    if (prod) return prod;

    // 2. Compatibilidad UPC-A (12 dígitos) vs EAN-13 con cero inicial (13 dígitos)
    if (/^\d{12,13}$/.test(code)) {
      const sinCeroInicial = code.replace(/^0+/, '');
      prod = this.allProductos.find((p) => {
        const dbCode = (p.codigo_barras || '').trim();
        return /^\d{12,13}$/.test(dbCode) && dbCode.replace(/^0+/, '') === sinCeroInicial;
      });
    }
    return prod || null;
  },

  async refreshProductosSilencioso() {
    try {
      const res = await window.api.productos.listar({});
      this.allProductos = res.items || res || [];
      const query = document.getElementById('pos-search-input')?.value?.toLowerCase().trim() || '';
      const filtered = query
        ? this.allProductos.filter(
          (p) =>
            p.nombre.toLowerCase().includes(query) ||
            (p.codigo_barras && p.codigo_barras.toLowerCase().includes(query))
        )
        : this.allProductos;
      this.renderProductList(filtered);
    } catch (e) {
      Toast.error('Error al cargar productos: ' + e.message);
    }
  },

  async refreshClientesSilencioso() {
    try {
      if (!window.api?.clientes?.listar) return;
      const res = await window.api.clientes.listar({});
      this.allClientes = res.items || res || [];
    } catch (_e) {
      this.allClientes = [];
    }
  },

  destroy() {
    clearTimeout(this._searchTimeout);
    if (typeof BarcodeScanner !== 'undefined') {
      BarcodeScanner.stop();
    }
  },

  notifyStockInsuficiente(productoId, mensaje) {
    const ahora = Date.now();
    if (this._lastStockWarnProdId === productoId && ahora - this._lastStockWarnAt < 4000) {
      this._lastStockWarnAt = ahora;
      return;
    }
    this._lastStockWarnProdId = productoId;
    this._lastStockWarnAt = ahora;
    Toast.warning(mensaje);
  },

  renderProductList(productos) {
    const container = document.getElementById('pos-product-list');
    if (!container) return;

    if (productos.length === 0) {
      container.innerHTML = '<div class="table-empty" style="padding:40px;"><p>Sin resultados</p></div>';
      return;
    }

    const MAX_RENDER = 150;
    const slice = productos.slice(0, MAX_RENDER);
    const moreNotice = productos.length > MAX_RENDER
      ? `<div class="text-muted text-center" style="padding:10px; font-size:12px;">Mostrando ${MAX_RENDER} de ${productos.length} productos. Escribí para filtrar...</div>`
      : '';

    container.innerHTML = slice
      .map((p) => {
        const stock = parseFloat(p.stock) || 0;
        const stockMinimo = parseFloat(p.stock_minimo) || 0;
        const sinStock = stock <= 0;
        const stockBajo = !sinStock && stock <= stockMinimo;

        const itemStyle = sinStock
          ? 'display:flex; align-items:center; justify-content:space-between; gap:14px; padding:13px 14px; opacity:0.55; pointer-events:none;'
          : 'display:flex; align-items:center; justify-content:space-between; gap:14px; padding:13px 14px;';

        const codeBadgeStyle = p.codigo_barras
          ? 'display:inline-flex; align-items:center; gap:4px; width:fit-content; padding:2px 8px; border-radius:7px; font-family:monospace; font-size:11.5px; font-weight:600; letter-spacing:0.3px; background:rgba(37, 99, 235, 0.08); color:#1d4ed8; border:1px solid rgba(37, 99, 235, 0.22);'
          : 'display:inline-flex; align-items:center; width:fit-content; padding:2px 8px; border-radius:7px; font-size:11px; font-weight:500; background:rgba(100, 116, 139, 0.09); color:#64748b; border:1px solid rgba(100, 116, 139, 0.2);';

        let stockBadgeStyle =
          'display:inline-flex; align-items:center; gap:4px; padding:4px 10px; border-radius:8px; font-size:12px; white-space:nowrap; flex-shrink:0; margin-right:10px; ';
        if (sinStock) {
          stockBadgeStyle += 'background:rgba(220, 38, 38, 0.1); color:#dc2626; border:1px solid rgba(220, 38, 38, 0.28);';
        } else if (stockBajo) {
          stockBadgeStyle += 'background:rgba(217, 119, 6, 0.11); color:#b45309; border:1px solid rgba(217, 119, 6, 0.3);';
        } else {
          stockBadgeStyle += 'background:rgba(22, 163, 74, 0.1); color:#15803d; border:1px solid rgba(22, 163, 74, 0.26);';
        }

        const codigoTexto = p.codigo_barras
          ? `# ${App.escapeHtml(p.codigo_barras)}`
          : 'Sin código';

        return `
          <div class="pos-product-item" data-product-id="${p.id}" style="${itemStyle}">
            <div class="pos-product-info" style="flex:1; min-width:0; display:flex; flex-direction:column; gap:6px;">
              <div class="pos-product-name" style="font-weight:700; font-size:15.5px; line-height:1.3; color:var(--text); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                ${App.escapeHtml(p.nombre)}
              </div>
              <div class="pos-product-code" style="${codeBadgeStyle}">
                ${codigoTexto}
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:12px; flex-shrink:0;">
              <span class="pos-product-stock" style="${stockBadgeStyle}">
                <strong>Stock:</strong> ${App.formatQty(stock)}
              </span>
              <div class="pos-product-price" style="font-weight:800; font-size:15.5px; min-width:88px; text-align:right; white-space:nowrap;">
                ${App.formatCurrency(p.precio_venta)}
              </div>
            </div>
          </div>
        `;
      })
      .join('') + moreNotice;
  },

  addToCart(producto) {
    const liveProd = this.allProductos.find((p) => p.id === producto.id) || producto;
    const stockDisponible = parseFloat(liveProd.stock);
    const existing = this.cart.find((item) => item.producto_id === liveProd.id);

    if (existing) {
      const newQty = Number((existing.cantidad + 1).toFixed(3));
      if (newQty > stockDisponible) {
        this.notifyStockInsuficiente(
          liveProd.id,
          `Stock insuficiente para "${liveProd.nombre}" (máx. ${App.formatQty(stockDisponible)}).`
        );
        return false;
      }
      existing.cantidad = newQty;
      existing.stock_disponible = stockDisponible;
    } else {
      if (stockDisponible <= 0) {
        this.notifyStockInsuficiente(liveProd.id, `"${liveProd.nombre}" no tiene stock.`);
        return false;
      }
      this.cart.push({
        producto_id: liveProd.id,
        nombre: liveProd.nombre,
        precio_unitario: parseFloat(liveProd.precio_venta),
        cantidad: Math.min(1, stockDisponible),
        stock_disponible: stockDisponible,
      });
    }

    if (this._lastStockWarnProdId === liveProd.id) {
      this._lastStockWarnProdId = null;
    }

    this.renderCart();
    return true;
  },

  setCartQty(productoId, newQty) {
    const item = this.cart.find((i) => i.producto_id === productoId);
    if (!item) return;

    if (!Number.isFinite(newQty) || newQty <= 0) {
      this.cart = this.cart.filter((i) => i.producto_id !== productoId);
      if (this._lastStockWarnProdId === productoId) this._lastStockWarnProdId = null;
    } else if (newQty > item.stock_disponible) {
      this.notifyStockInsuficiente(
        productoId,
        `Stock insuficiente. Máximo disponible: ${App.formatQty(item.stock_disponible)}.`
      );
      item.cantidad = item.stock_disponible;
    } else {
      item.cantidad = Number(newQty.toFixed(3));
      if (this._lastStockWarnProdId === productoId) this._lastStockWarnProdId = null;
    }

    this.renderCart();
  },

  updateCartQty(productoId, delta) {
    const item = this.cart.find((i) => i.producto_id === productoId);
    if (!item) return;

    const newQty = Number((item.cantidad + delta).toFixed(3));
    if (newQty <= 0) {
      this.cart = this.cart.filter((i) => i.producto_id !== productoId);
      if (this._lastStockWarnProdId === productoId) this._lastStockWarnProdId = null;
    } else if (newQty > item.stock_disponible) {
      this.notifyStockInsuficiente(
        productoId,
        `Stock insuficiente. Máximo disponible: ${App.formatQty(item.stock_disponible)}.`
      );
      return;
    } else {
      item.cantidad = newQty;
      if (this._lastStockWarnProdId === productoId) this._lastStockWarnProdId = null;
    }

    this.renderCart();
  },

  removeFromCart(productoId) {
    this.cart = this.cart.filter((i) => i.producto_id !== productoId);
    if (this._lastStockWarnProdId === productoId) this._lastStockWarnProdId = null;
    this.renderCart();
  },

  clearCart() {
    if (this.cart.length === 0) return;
    this.cart = [];
    this._lastStockWarnProdId = null;
    this.renderCart();
    Toast.warning('Carrito vaciado.');
    document.getElementById('pos-search-input')?.focus();
  },

  calcularTotales() {
    const subtotal = this.cart.reduce((sum, item) => sum + item.cantidad * item.precio_unitario, 0);
    const interesAmount = subtotal * (this.interesPct / 100);
    const totalConInteres = subtotal + interesAmount;
    const descuentoAmount = totalConInteres * (this.descuentoPct / 100);
    const totalFinal = totalConInteres - descuentoAmount;

    return { subtotal, interesAmount, totalConInteres, descuentoAmount, totalFinal };
  },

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
    const clearBtn = document.getElementById('btn-vaciar-carrito');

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
      if (clearBtn) clearBtn.style.display = 'none';
      this.updateTotales();
      return;
    }

    if (clearBtn) clearBtn.style.display = 'inline-flex';

    container.innerHTML = this.cart
      .map((item) => {
        const subtotal = item.cantidad * item.precio_unitario;
        return `
          <div class="pos-cart-item">
            <div class="pos-cart-item-info">
              <div class="pos-cart-item-name" style="font-size:14px;">${App.escapeHtml(item.nombre)}</div>
              <div class="pos-cart-item-price">${App.formatCurrency(item.precio_unitario)} c/u</div>
            </div>
            <div class="pos-cart-qty">
              <button type="button" data-cart-action="remove" data-id="${item.producto_id}" title="Quitar producto" style="color:var(--danger, #dc2626);">✕</button>
              <button type="button" data-cart-action="dec" data-id="${item.producto_id}" title="Disminuir cantidad">−</button>
              <input type="number" class="pos-cart-qty-input" data-id="${item.producto_id}"
                     value="${item.cantidad}" min="0.001" max="${item.stock_disponible}" step="any"
                     style="width:54px; text-align:center; border:1px solid var(--border); border-radius:6px; padding:2px 4px; font-size:13px; font-weight:600;">
              <button type="button" data-cart-action="inc" data-id="${item.producto_id}" title="Aumentar cantidad">+</button>
            </div>
            <div class="pos-cart-item-subtotal">${App.formatCurrency(subtotal)}</div>
          </div>
        `;
      })
      .join('');

    countEl.textContent = this.cart.length;
    cobrarBtn.disabled = false;
    this.updateTotales();
  },

  setPaymentMethod(method) {
    this.metodoPago = method;
    document.querySelectorAll('.pos-payment-btn').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.method === method);
    });
  },

  async confirmarVenta() {
    if (this.cart.length === 0) return;

    await this.refreshClientesSilencioso();
    const { subtotal, interesAmount, descuentoAmount, totalFinal } = this.calcularTotales();

    const clientesOptions = this.allClientes
      .map((c) => {
        const doc = c.dni_cuit || c.cuit || c.dni || c.documento || '';
        const label = doc ? `${c.nombre} (${doc})` : c.nombre;
        return `<option value="${c.id}">${App.escapeHtml(label)}</option>`;
      })
      .join('');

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
          ${this.cart
        .map((item) => {
          const sub = item.cantidad * item.precio_unitario;
          return `<tr>
                <td>${App.escapeHtml(item.nombre)}</td>
                <td style="text-align:right;">${App.formatQty(item.cantidad)}</td>
                <td style="text-align:right;">${App.formatCurrency(item.precio_unitario)}</td>
                <td style="text-align:right;font-weight:600;">${App.formatCurrency(sub)}</td>
              </tr>`;
        })
        .join('')}
        </tbody>
      </table>`;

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
        <div style="background:var(--bg); padding:12px; border-radius:8px; margin-top:12px; display:flex; flex-direction:column; gap:10px;">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Cliente (Opcional)</label>
            <select id="modal-cliente-id" class="form-select">
              <option value="">Consumidor Final (sin cliente asignado)</option>
              ${clientesOptions}
            </select>
          </div>
          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">CUIT / DNI Receptor (ARCA)</label>
              <input type="text" id="modal-doc-nro" class="form-input" placeholder="0 = Consumidor Final">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Condición IVA Receptor</label>
              <select id="modal-condicion-iva" class="form-select">
                <option value="5">Consumidor Final (5)</option>
                <option value="6">Responsable Monotributo (6)</option>
                <option value="1">IVA Responsable Inscripto (1)</option>
                <option value="4">IVA Sujeto Exento (4)</option>
                <option value="13">Monotributista Social (13)</option>
              </select>
            </div>
          </div>
          <div style="display:flex; align-items:center; padding-top:4px;">
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-weight:600;">
              <input type="checkbox" id="modal-emitir-arca"> Emitir Factura Electrónica ARCA
            </label>
          </div>
        </div>
      `,
      saveText: 'Realizar Venta',
      saveClass: 'btn-primary',
      onOpen: () => {
        const selectCliente = document.getElementById('modal-cliente-id');
        const inputDoc = document.getElementById('modal-doc-nro');
        const selectCondIva = document.getElementById('modal-condicion-iva');

        const sincronizarCondicionDesdeDoc = (rawVal) => {
          const limpio = String(rawVal || '').replace(/\D/g, '');
          if (limpio.length === 11) {
            if (selectCondIva && selectCondIva.value === '5') {
              selectCondIva.value = '6';
            }
          } else if (selectCondIva) {
            selectCondIva.value = '5';
          }
        };

        inputDoc?.addEventListener('input', (e) => {
          sincronizarCondicionDesdeDoc(e.target.value);
        });

        selectCliente?.addEventListener('change', (e) => {
          const cId = Number(e.target.value);
          if (!cId) {
            if (inputDoc) inputDoc.value = '';
            if (selectCondIva) selectCondIva.value = '5';
            return;
          }
          const cli = this.allClientes.find((c) => Number(c.id) === cId);
          const docCliente = cli ? (cli.dni_cuit || cli.cuit || cli.dni || cli.documento || '') : '';
          if (inputDoc) {
            inputDoc.value = String(docCliente).replace(/\D/g, '');
            sincronizarCondicionDesdeDoc(inputDoc.value);
          }
        });
      },
      onSave: async () => {
        try {
          Modal.setLoading(true);

          const clienteIdRaw = document.getElementById('modal-cliente-id')?.value || '';
          const clienteId = clienteIdRaw ? Number(clienteIdRaw) : null;
          const docNroRaw = (document.getElementById('modal-doc-nro')?.value || '').replace(/\D/g, '');
          const emitirArca = Boolean(document.getElementById('modal-emitir-arca')?.checked);

          let docTipo = 99;
          if (docNroRaw.length === 11) docTipo = 80;
          else if (docNroRaw.length >= 7) docTipo = 96;

          const condicionIvaSeleccionada =
            Number(document.getElementById('modal-condicion-iva')?.value) ||
            (docTipo === 80 ? 6 : 5);

          const ventaData = {
            uuid_operacion: this.uuidOperacionActual,
            cliente_id: clienteId,
            cliente_doc_tipo: docTipo,
            cliente_doc_nro: docNroRaw || '0',
            cliente_condicion_iva: condicionIvaSeleccionada,
            metodo_pago: this.metodoPago,
            subtotal,
            interes_pct: this.interesPct,
            descuento_pct: this.descuentoPct,
            items: this.cart.map((item) => ({
              producto_id: item.producto_id,
              cantidad: item.cantidad,
              precio_unitario: item.precio_unitario,
            })),
          };

          const result = await window.api.ventas.crear(ventaData);

          if (emitirArca) {
            const arcaRes = await window.api.arca.emitirFactura({ ventaId: result.id });
            if (!arcaRes.ok) {
              Toast.warning(`Venta #${result.id} guardada, pero ARCA respondió: ${arcaRes.error}`);
            } else {
              Toast.success(`Factura ARCA autorizada (CAE: ${arcaRes.factura.cae})`);
            }
          }

          Modal.close();
          Toast.success(`¡Venta #${result.id} registrada! Total: ${App.formatCurrency(result.total)}`);

          this.cart = [];
          this.interesPct = 0;
          this.descuentoPct = 0;
          this.uuidOperacionActual = crypto.randomUUID();
          this._lastStockWarnProdId = null;
          this.renderCart();

          const interesInput = document.getElementById('pos-interes');
          const descuentoInput = document.getElementById('pos-descuento');
          if (interesInput) interesInput.value = '0.00';
          if (descuentoInput) descuentoInput.value = '0.00';

          await this.refreshProductosSilencioso();
          await this.mostrarComprobante(result.id);
        } catch (error) {
          Modal.setLoading(false);
          Toast.error('Error al registrar la venta: ' + error.message);
        }
      },
    });
  },

  async mostrarComprobante(ventaId) {
    try {
      const data = await window.api.ventas.comprobante(ventaId);
      const { venta, items, nombreNegocio, fechaStr, totales, facturaArca } = data;

      const itemsHTML = items
        .map(
          (item, i) => `
          <tr>
            <td style="padding:4px 0;border-bottom:1px dashed #ddd;">${i + 1}</td>
            <td style="padding:4px 8px;border-bottom:1px dashed #ddd;">${App.escapeHtml(item.producto_nombre)}</td>
            <td style="padding:4px 0;text-align:right;border-bottom:1px dashed #ddd;">${App.formatQty(item.cantidad)}</td>
            <td style="padding:4px 0;text-align:right;border-bottom:1px dashed #ddd;">${App.formatCurrency(item.precio_unitario)}</td>
            <td style="padding:4px 0;text-align:right;border-bottom:1px dashed #ddd;font-weight:600;">${App.formatCurrency(item.subtotal)}</td>
          </tr>
        `
        )
        .join('');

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

      const arcaHTML = facturaArca
        ? `
          <div style="margin-top:14px; padding-top:12px; border-top:1px solid #ccc; display:flex; align-items:center; justify-content:space-between; gap:12px;">
            <div style="font-size:11px; line-height:1.5;">
              <div><strong>FACTURA ELECTRÓNICA ARCA (Cód. ${facturaArca.cbte_tipo})</strong></div>
              <div>PV ${String(facturaArca.pto_vta).padStart(4, '0')} - N° ${String(facturaArca.cbte_nro).padStart(8, '0')}</div>
              <div><strong>CAE:</strong> ${facturaArca.cae}</div>
              <div><strong>Vto. CAE:</strong> ${facturaArca.cae_vto}</div>
            </div>
            <img src="${facturaArca.qr_url}" alt="QR ARCA" style="width:92px; height:92px;" />
          </div>
        `
        : '';

      const metodoPagoLabel = venta.metodo_pago === 'Efectivo' ? '💵 Efectivo' : '📱 Transferencia';

      const comprobanteInnerHTML = `
        <div class="comprobante">
          <div class="comprobante-header">
            <div class="comprobante-negocio">${App.escapeHtml(nombreNegocio)}</div>
            <div class="comprobante-info">
              <span>Comprobante N° <strong>${venta.id}</strong> (${App.escapeHtml(venta.terminal_id || 'CAJA')})</span>
              <span>${fechaStr}</span>
            </div>
          </div>

          <div class="comprobante-meta">
            <span>Cliente: <strong>${App.escapeHtml(venta.cliente_nombre || 'Consumidor Final')}</strong></span>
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
          ${arcaHTML}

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
            <button class="btn btn-secondary" id="btn-print-impresora">🖨️ Imprimir Ticket</button>
            ${!facturaArca ? '<button class="btn btn-success" id="btn-emitir-arca-modal">🧾 Facturar en ARCA</button>' : ''}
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
              if (resultado.success) Toast.success('PDF generado correctamente.');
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

          document.getElementById('btn-emitir-arca-modal')?.addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            btn.textContent = 'Conectando con ARCA...';
            try {
              const res = await window.api.arca.emitirFactura({ ventaId: venta.id });
              if (res.ok) {
                Toast.success(`Factura ARCA autorizada (CAE: ${res.factura.cae})`);
                await this.mostrarComprobante(venta.id);
              } else {
                Toast.error(res.error);
                btn.disabled = false;
                btn.textContent = '🧾 Facturar en ARCA';
              }
            } catch (err) {
              Toast.error(err.message);
              btn.disabled = false;
              btn.textContent = '🧾 Facturar en ARCA';
            }
          });
        },
        onClose: () => {
          document.getElementById('pos-search-input')?.focus();
        },
      });
    } catch (error) {
      Toast.error('Error al cargar comprobante: ' + error.message);
    }
  },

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
            thead th { text-align:left; font-size:10px; text-transform:uppercase; padding:4px 0; border-bottom:1px solid #333; color:#666; }
            tbody td { padding:4px 0; border-bottom:1px dashed #ddd; font-size:11px; }
            .comprobante-totales-row { display:flex; justify-content:space-between; padding:3px 0; font-size:12px; }
            .comprobante-total-final { border-top:2px solid #333; padding-top:6px; margin-top:4px; font-size:16px; font-weight:800; }
            .comprobante-footer { text-align:center; margin-top:16px; padding-top:10px; border-top:1px dashed #ccc; font-size:11px; color:#666; }
          </style>
        </head>
        <body>${innerHTML}</body>
      </html>
    `;
  },

  _buildComprobantePDFDocumento(venta, innerHTML) {
    return `
      <html>
        <head>
          <meta charset="utf-8">
          <title>Comprobante #${venta.id}</title>
          <style>
            * { margin:0; padding:0; box-sizing:border-box; }
            @page { size: A4; margin: 0; }
            body { font-family: 'Segoe UI', Arial, sans-serif; font-size:14px; color:#222; padding:22mm 20mm; }
            .comprobante { border:1px solid #e0e0e0; border-radius:14px; padding:40px 44px; }
            .comprobante-header { text-align:center; margin-bottom:28px; padding-bottom:22px; border-bottom:3px solid #1A6B3C; }
            .comprobante-negocio { font-size:30px; font-weight:800; color:#1A6B3C; margin-bottom:8px; }
            .comprobante-info { display:flex; justify-content:space-between; font-size:13px; color:#666; margin-top:8px; }
            .comprobante-meta { display:flex; justify-content:space-between; font-size:13px; margin-bottom:24px; padding:14px 18px; background:#f6f9f7; border-radius:10px; }
            table { width:100%; border-collapse:collapse; margin-bottom:24px; }
            thead th { text-align:left; font-size:12px; text-transform:uppercase; padding:12px 10px; background:#1A6B3C; color:#fff; }
            tbody td { padding:12px 10px; border-bottom:1px solid #eee; font-size:13px; }
            .comprobante-totales { max-width:320px; margin-left:auto; }
            .comprobante-totales-row { display:flex; justify-content:space-between; padding:7px 0; font-size:14px; }
            .comprobante-total-final { border-top:2px solid #1A6B3C; padding-top:14px; margin-top:8px; font-size:22px; font-weight:800; color:#1A6B3C; }
            .comprobante-footer { text-align:center; margin-top:40px; padding-top:22px; border-top:1px dashed #ccc; font-size:13px; color:#888; }
          </style>
        </head>
        <body>${innerHTML}</body>
      </html>
    `;
  },
};