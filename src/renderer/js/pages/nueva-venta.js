// ============================================================
// src/renderer/js/pages/nueva-venta.js
// Punto de Venta (POS) con lector de código de barras, carrito y ARCA
// ============================================================

window.Pages = window.Pages || {};

window.Pages['nueva-venta'] = {
  cart: [],
  metodoPago: 'Efectivo',
  allProductos: [],
  filteredProductos: [],
  productosPagina: 1,
  productosLimite: 7,
  allClientes: [],
  interesPct: 0,
  descuentoPct: 0,
  uuidOperacionActual: null,
  _lastStockWarnProdId: null,
  _lastStockWarnAt: 0,
  _lastScannedCode: '',
  _lastScannedAt: 0,
  _unsubscribeCluster: null,

  redondearMoneda(valor) {
    const num = Number(valor) || 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
  },

  render() {
    return `
      <style>
        .pos-search,
        .pos-search .search-bar {
          overflow: visible !important;
        }
        #pos-search-input {
          border-radius: 10px !important;
        }
        #pos-search-input:focus {
          outline: none !important;
          border-color: var(--primary, #1a6b3c) !important;
          box-shadow: 0 0 0 3px rgba(26, 107, 60, 0.16) !important;
        }
        .pos-product-item {
          border-bottom: 1px solid #cbd5e1 !important;
        }
        .pos-product-item:last-child {
          border-bottom: none !important;
        }
        .pos-cart-item {
          border-bottom: 1px solid #cbd5e1 !important;
          padding: 10px 14px !important;
        }
        .pos-cart-item:last-child {
          border-bottom: none !important;
        }
        .modal-venta-table th {
          border-bottom: 1px solid #cbd5e1 !important;
          padding: 9px 10px !important;
          font-size: 11.5px !important;
          letter-spacing: 0.04em;
        }
        .modal-venta-table td {
          border-bottom: 1px solid #e2e8f0 !important;
          padding: 9px 10px !important;
          font-size: 13.5px !important;
        }
        .modal-venta-table tbody tr:last-child td {
          border-bottom: none !important;
        }
        .modal-overlay .modal.modal-lg {
          max-height: 92vh !important;
        }
      </style>
      <div class="page-container" style="padding-bottom:8px;">
        <div class="page-header" style="margin-bottom:14px;">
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
          <!-- Panel izquierdo: Buscador + 7 productos por página -->
          <div class="pos-products" style="display:flex; flex-direction:column; justify-content:space-between; overflow:hidden;">
            <div>
              <div class="pos-search" style="padding:12px 14px; border-bottom:1px solid #cbd5e1;">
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
            <div id="pos-products-pagination"></div>
          </div>

          <!-- Panel derecho: Carrito ampliado + Total limpio + Botón Realizar Venta -->
          <div class="pos-cart" style="display:flex; flex-direction:column; overflow:hidden;">
            <div class="pos-cart-header" style="display:flex; align-items:center; justify-content:space-between; gap:8px; border-bottom:1px solid #cbd5e1; flex-shrink:0;">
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

            <div class="pos-cart-items" id="pos-cart-items" style="flex:1 1 auto; overflow-y:auto; min-height:0;">
              <div class="pos-cart-empty">
                <div>
                  <div style="font-size:32px;margin-bottom:8px;">🛒</div>
                  <p>Agregá productos para comenzar</p>
                </div>
              </div>
            </div>

            <div class="pos-cart-footer" style="border-top:2px solid #cbd5e1; padding:14px 16px; flex-shrink:0; background:var(--surface, #fff);">
              <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px;">
                <span style="font-size:16px; font-weight:700; color:var(--text);">Total</span>
                <span id="cart-total-display" style="font-size:24px; font-weight:800; color:var(--primary, #1a6b3c);">$ 0,00</span>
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

  procesarEscaneoCodigo(rawCode, limpiarBuscador = false) {
    if (document.querySelector('.modal-overlay.visible')) return;

    const code = String(rawCode || '').trim();
    if (!code) return;

    const ahora = Date.now();
    if (this._lastScannedCode === code && ahora - this._lastScannedAt < 250) {
      return;
    }
    this._lastScannedCode = code;
    this._lastScannedAt = ahora;

    const searchInput = document.getElementById('pos-search-input');
    const producto = this.buscarProductoPorCodigo(code);

    if (producto) {
      const agregado = this.addToCart(producto);
      if (limpiarBuscador && searchInput) {
        searchInput.value = '';
        this.productosPagina = 1;
        this.filteredProductos = [...this.allProductos];
        this.renderProductList();
      }
      if (agregado) {
        Toast.success(`${producto.nombre} agregado al carrito.`);
      }
      searchInput?.focus();
    } else {
      Toast.warning(`Producto con código "${code}" no encontrado.`);
      if (limpiarBuscador && searchInput) {
        searchInput.select();
      }
    }
  },

  async init() {
    this.cart = [];
    this.metodoPago = 'Efectivo';
    this.interesPct = 0;
    this.descuentoPct = 0;
    this.productosPagina = 1;
    this.uuidOperacionActual = crypto.randomUUID();
    this._lastStockWarnProdId = null;
    this._lastStockWarnAt = 0;
    this._lastScannedCode = '';
    this._lastScannedAt = 0;

    await Promise.all([
      this.refreshProductosSilencioso(),
      this.refreshClientesSilencioso(),
    ]);

    if (this._unsubscribeCluster) {
      this._unsubscribeCluster();
      this._unsubscribeCluster = null;
    }
    if (window.api?.cluster?.onDatosActualizados) {
      this._unsubscribeCluster = window.api.cluster.onDatosActualizados((entity) => {
        if (['productos', 'ventas', 'compras', 'all'].includes(entity)) {
          this.refreshProductosSilencioso();
        }
        if (['clientes', 'all'].includes(entity)) {
          this.refreshClientesSilencioso();
        }
      });
    }

    const searchInput = document.getElementById('pos-search-input');
    this._searchTimeout = null;
    searchInput.addEventListener('input', (e) => {
      clearTimeout(this._searchTimeout);
      const query = e.target.value.toLowerCase().trim();
      this._searchTimeout = setTimeout(() => {
        this.productosPagina = 1;
        this.filteredProductos = this.allProductos.filter(
          (p) =>
            p.nombre.toLowerCase().includes(query) ||
            (p.codigo_barras && p.codigo_barras.toLowerCase().includes(query))
        );
        this.renderProductList();
      }, 150);
    });

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (typeof BarcodeScanner !== 'undefined') BarcodeScanner._buffer = '';
        this.procesarEscaneoCodigo(searchInput.value, true);
      }
    });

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

    cartContainer.addEventListener('keydown', (e) => {
      const input = e.target.closest('input.pos-cart-qty-input');
      if (!input) return;
      if (['-', '+', 'e', 'E'].includes(e.key)) {
        e.preventDefault();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        input.blur();
        document.getElementById('pos-search-input')?.focus();
      }
    });

    cartContainer.addEventListener('change', (e) => {
      const input = e.target.closest('input.pos-cart-qty-input');
      if (!input) return;
      const prodId = Number(input.dataset.id);
      this.setCartQty(prodId, parseFloat(String(input.value).replace(',', '.')));
    });

    if (typeof BarcodeScanner !== 'undefined') {
      BarcodeScanner.start((code) => {
        const isSearchFocused = document.activeElement === searchInput;
        this.procesarEscaneoCodigo(code, isSearchFocused);
      });
    }

    document.getElementById('btn-cobrar').addEventListener('click', () => this.confirmarVenta());

    searchInput?.focus();
  },

  buscarProductoPorCodigo(rawCode) {
    const code = String(rawCode || '').trim().toLowerCase();
    if (!code) return null;

    let prod = this.allProductos.find(
      (p) => (p.codigo_barras || '').trim().toLowerCase() === code
    );
    if (prod) return prod;

    if (/^\d{12,13}$/.test(code)) {
      const sinCeroInicial = code.replace(/^0+/, '');
      prod = this.allProductos.find((p) => {
        const dbCode = (p.codigo_barras || '').trim();
        return /^\d{12,13}$/.test(dbCode) && dbCode.replace(/^0+/, '') === sinCeroInicial;
      });
    }
    return prod || null;
  },

  sincronizarCarritoConCatalogo() {
    if (this.cart.length === 0) return;

    let huboCambios = false;
    const nuevoCarrito = [];

    for (const item of this.cart) {
      const liveProd = this.allProductos.find((p) => p.id === item.producto_id);
      if (!liveProd) {
        huboCambios = true;
        continue;
      }

      const stockLive = parseFloat(liveProd.stock) || 0;
      const precioLive = this.redondearMoneda(parseFloat(liveProd.precio_venta));

      if (stockLive <= 0) {
        huboCambios = true;
        Toast.warning(`"${liveProd.nombre}" se quedó sin stock en otra caja y fue quitado del carrito.`);
        continue;
      }

      if (item.stock_disponible !== stockLive || item.precio_unitario !== precioLive || item.nombre !== liveProd.nombre) {
        huboCambios = true;
        item.stock_disponible = stockLive;
        item.precio_unitario = precioLive;
        item.nombre = liveProd.nombre;
        if (item.cantidad > stockLive) {
          item.cantidad = stockLive;
          Toast.warning(`Stock actualizado para "${liveProd.nombre}": máximo ${App.formatQty(stockLive)}.`);
        }
      }

      nuevoCarrito.push(item);
    }

    if (huboCambios) {
      this.cart = nuevoCarrito;
      if (document.getElementById('pos-cart-items')) {
        this.renderCart();
      }
    }
  },

  async refreshProductosSilencioso() {
    try {
      const res = await window.api.productos.listar({});
      this.allProductos = res.items || res || [];
      const query = document.getElementById('pos-search-input')?.value?.toLowerCase().trim() || '';
      this.filteredProductos = query
        ? this.allProductos.filter(
          (p) =>
            p.nombre.toLowerCase().includes(query) ||
            (p.codigo_barras && p.codigo_barras.toLowerCase().includes(query))
        )
        : [...this.allProductos];
      this.renderProductList();
      this.sincronizarCarritoConCatalogo();
    } catch (e) {
      Toast.error('Error al cargar productos: ' + Toast.cleanMessage(e));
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
    if (this._unsubscribeCluster) {
      this._unsubscribeCluster();
      this._unsubscribeCluster = null;
    }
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

  renderProductList() {
    const container = document.getElementById('pos-product-list');
    const pagContainer = document.getElementById('pos-products-pagination');
    if (!container) return;

    const total = this.filteredProductos.length;

    if (total === 0) {
      container.innerHTML = '<div class="table-empty" style="padding:40px;"><p>Sin resultados</p></div>';
      if (pagContainer) pagContainer.innerHTML = '';
      return;
    }

    const limite = this.productosLimite;
    const totalPaginas = Math.max(1, Math.ceil(total / limite));
    if (this.productosPagina > totalPaginas) this.productosPagina = totalPaginas;
    if (this.productosPagina < 1) this.productosPagina = 1;

    const inicio = (this.productosPagina - 1) * limite;
    const fin = Math.min(inicio + limite, total);
    const slice = this.filteredProductos.slice(inicio, fin);

    container.innerHTML = slice
      .map((p) => {
        const stock = parseFloat(p.stock) || 0;
        const stockMinimo = parseFloat(p.stock_minimo) || 0;
        const sinStock = stock <= 0;
        const stockBajo = !sinStock && stock <= stockMinimo;

        const itemStyle = sinStock
          ? 'display:flex; align-items:center; justify-content:space-between; gap:14px; padding:11px 14px; opacity:0.55; pointer-events:none;'
          : 'display:flex; align-items:center; justify-content:space-between; gap:14px; padding:11px 14px; cursor:pointer;';

        const codeBadgeStyle = p.codigo_barras
          ? 'display:inline-flex; align-items:center; gap:4px; width:fit-content; padding:2px 8px; border-radius:7px; font-family:monospace; font-size:11.5px; font-weight:600; letter-spacing:0.3px; background:rgba(37, 99, 235, 0.08); color:#1d4ed8; border:1px solid rgba(37, 99, 235, 0.22);'
          : 'display:inline-flex; align-items:center; width:fit-content; padding:2px 8px; border-radius:7px; font-size:11px; font-weight:500; background:rgba(100, 116, 139, 0.09); color:#64748b; border:1px solid rgba(100, 116, 139, 0.2);';

        let stockBadgeStyle =
          'display:inline-flex; align-items:center; gap:4px; padding:4px 10px; border-radius:8px; font-size:12px; white-space:nowrap; flex-shrink:0; margin-right:6px; ';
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
            <div class="pos-product-info" style="flex:1; min-width:0; display:flex; flex-direction:column; gap:5px;">
              <div class="pos-product-name" style="font-weight:700; font-size:15px; line-height:1.25; color:var(--text); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                ${App.escapeHtml(p.nombre)}
              </div>
              <div class="pos-product-code" style="${codeBadgeStyle}">
                ${codigoTexto}
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:10px; flex-shrink:0;">
              <span class="pos-product-stock" style="${stockBadgeStyle}">
                <strong>Stock:</strong> ${App.formatQty(stock)}
              </span>
              <div class="pos-product-price" style="font-weight:800; font-size:15px; min-width:86px; text-align:right; white-space:nowrap;">
                ${App.formatCurrency(p.precio_venta)}
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    if (pagContainer) {
      if (totalPaginas > 1) {
        pagContainer.innerHTML = `
          <div style="display:flex; align-items:center; justify-content:center; gap:8px; padding:10px 14px; border-top:1px solid #cbd5e1; background:var(--bg); flex-shrink:0;">
            <button type="button" class="btn btn-secondary btn-sm" id="pos-prod-prev"
                    ${this.productosPagina <= 1 ? 'disabled' : ''}
                    style="padding:4px 12px; font-size:12px;">
              ‹ Anterior
            </button>
            <span style="font-size:12px; font-weight:700; padding:4px 11px; border-radius:6px; background:var(--surface, #fff); border:1px solid #cbd5e1; color:var(--text);">
              ${this.productosPagina} / ${totalPaginas}
            </span>
            <button type="button" class="btn btn-secondary btn-sm" id="pos-prod-next"
                    ${this.productosPagina >= totalPaginas ? 'disabled' : ''}
                    style="padding:4px 12px; font-size:12px;">
              Siguiente ›
            </button>
          </div>
        `;

        document.getElementById('pos-prod-prev')?.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.productosPagina > 1) {
            this.productosPagina--;
            this.renderProductList();
          }
        });

        document.getElementById('pos-prod-next')?.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.productosPagina < totalPaginas) {
            this.productosPagina++;
            this.renderProductList();
          }
        });
      } else {
        pagContainer.innerHTML = '';
      }
    }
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
        precio_unitario: this.redondearMoneda(parseFloat(liveProd.precio_venta)),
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
    const subtotal = this.redondearMoneda(
      this.cart.reduce((sum, item) => {
        const lineSubtotal = this.redondearMoneda(item.cantidad * item.precio_unitario);
        return sum + lineSubtotal;
      }, 0)
    );
    const interesPct = Math.max(0, Math.min(100, Number(this.interesPct) || 0));
    const descuentoPct = Math.max(0, Math.min(100, Number(this.descuentoPct) || 0));

    const interesAmount = this.redondearMoneda(subtotal * (interesPct / 100));
    const descuentoAmount = this.redondearMoneda(subtotal * (descuentoPct / 100));
    const totalConInteres = this.redondearMoneda(subtotal + interesAmount);
    const totalFinal = this.redondearMoneda(Math.max(0, subtotal + interesAmount - descuentoAmount));

    return {
      subtotal,
      interesPct,
      interesAmount,
      totalConInteres,
      descuentoPct,
      descuentoAmount,
      totalFinal,
    };
  },

  renderCart() {
    const container = document.getElementById('pos-cart-items');
    const countEl = document.getElementById('cart-count');
    const cobrarBtn = document.getElementById('btn-cobrar');
    const clearBtn = document.getElementById('btn-vaciar-carrito');
    const totalDisplay = document.getElementById('cart-total-display');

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
      if (totalDisplay) totalDisplay.textContent = App.formatCurrency(0);
      return;
    }

    if (clearBtn) clearBtn.style.display = 'inline-flex';

    container.innerHTML = this.cart
      .map((item) => {
        const subtotal = this.redondearMoneda(item.cantidad * item.precio_unitario);
        return `
          <div class="pos-cart-item">
            <div class="pos-cart-item-info">
              <div class="pos-cart-item-name" style="font-size:14px; font-weight:700;">${App.escapeHtml(item.nombre)}</div>
              <div class="pos-cart-item-price" style="font-size:12.5px;">${App.formatCurrency(item.precio_unitario)} c/u</div>
            </div>
            <div class="pos-cart-qty">
              <button type="button" data-cart-action="remove" data-id="${item.producto_id}" title="Quitar producto" style="color:var(--danger, #dc2626);">✕</button>
              <button type="button" data-cart-action="dec" data-id="${item.producto_id}" title="Disminuir cantidad">−</button>
              <input type="number" class="pos-cart-qty-input no-spin" data-id="${item.producto_id}"
                     value="${item.cantidad}" min="0.001" max="${item.stock_disponible}" step="any"
                     style="width:54px; text-align:center; border:1px solid #94a3b8; border-radius:6px; padding:2px 4px; font-size:13px; font-weight:700;">
              <button type="button" data-cart-action="inc" data-id="${item.producto_id}" title="Aumentar cantidad">+</button>
            </div>
            <div class="pos-cart-item-subtotal" style="font-weight:700;">${App.formatCurrency(subtotal)}</div>
          </div>
        `;
      })
      .join('');

    const subtotalCarrito = this.redondearMoneda(
      this.cart.reduce((sum, item) => sum + this.redondearMoneda(item.cantidad * item.precio_unitario), 0)
    );

    countEl.textContent = this.cart.length;
    cobrarBtn.disabled = false;
    if (totalDisplay) totalDisplay.textContent = App.formatCurrency(subtotalCarrito);
  },

  async confirmarVenta() {
    if (this.cart.length === 0) return;

    this.metodoPago = 'Efectivo';
    this.interesPct = 0;
    this.descuentoPct = 0;

    await this.refreshClientesSilencioso();
    const { subtotal, totalFinal } = this.calcularTotales();

    const clientesOptions = this.allClientes
      .map((c) => {
        const doc = c.cuit_dni || c.cuit || c.dni || c.documento || '';
        const label = doc ? `${c.nombre} (${doc})` : c.nombre;
        return `<option value="${c.id}">${App.escapeHtml(label)}</option>`;
      })
      .join('');

    const itemsTableHTML = `
      <div style="max-height:265px; overflow-y:auto; border:1px solid #cbd5e1; border-radius:10px; margin-bottom:16px; background:var(--surface, #fff);">
        <table class="modal-venta-table" style="width:100%; border-collapse:collapse;">
          <thead style="background:var(--bg); position:sticky; top:0; z-index:1;">
            <tr>
              <th style="text-align:left; width:56%;">PRODUCTO</th>
              <th style="text-align:left; width:20%;">CANTIDAD</th>
              <th style="text-align:right; width:24%;">IMPORTE</th>
            </tr>
          </thead>
          <tbody>
            ${this.cart
        .map((item) => {
          const importe = this.redondearMoneda(item.cantidad * item.precio_unitario);
          const detalleUnitario =
            item.cantidad !== 1
              ? `<div class="text-muted" style="font-size:11.5px; font-weight:400;">${App.formatQty(item.cantidad)} × ${App.formatCurrency(item.precio_unitario)}</div>`
              : '';
          return `<tr>
                  <td style="font-weight:600; text-align:left;">${App.escapeHtml(item.nombre)}</td>
                  <td style="text-align:left; font-weight:600;">${App.formatQty(item.cantidad)}</td>
                  <td style="text-align:right; font-weight:700;">
                    ${App.formatCurrency(importe)}
                    ${detalleUnitario}
                  </td>
                </tr>`;
        })
        .join('')}
          </tbody>
        </table>
      </div>`;

    Modal.open({
      title: `Confirmar Venta (${this.cart.length} producto${this.cart.length === 1 ? '' : 's'})`,
      size: 'lg',
      body: `
        <div style="display:flex; flex-direction:column; gap:2px; padding:2px 0;">
          ${itemsTableHTML}

          <!-- Bloque 1: Pago, Ajustes y Totales -->
          <div style="display:grid; grid-template-columns:1.15fr 1fr; gap:16px; padding:14px 16px; border-radius:10px; border:1px solid #cbd5e1; background:var(--bg); margin-bottom:12px;">
            <div style="display:flex; flex-direction:column; gap:12px;">
              <div>
                <label class="form-label" style="margin-bottom:6px; display:block;">Medio de Pago</label>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                  <button type="button" class="pos-payment-btn selected" data-modal-method="Efectivo" id="modal-pay-efectivo" style="padding:10px 8px; font-weight:700;">
                    💵 Efectivo
                  </button>
                  <button type="button" class="pos-payment-btn" data-modal-method="Transferencia" id="modal-pay-transferencia" style="padding:10px 8px; font-weight:700;">
                    📱 Transferencia
                  </button>
                </div>
              </div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label">Interés (%)</label>
                  <input type="number" id="modal-interes" class="form-input no-spin" value="0" min="0" max="100" step="1" inputmode="decimal">
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label">Descuento (%)</label>
                  <input type="number" id="modal-descuento" class="form-input no-spin" value="0" min="0" max="100" step="1" inputmode="decimal">
                </div>
              </div>
            </div>

            <div style="display:flex; flex-direction:column; justify-content:space-between; padding-left:14px; border-left:1px solid #cbd5e1;">
              <div style="display:flex; flex-direction:column; gap:7px; font-size:13.5px;">
                <div style="display:flex; justify-content:space-between;">
                  <span class="text-muted">SubTotal</span>
                  <span id="modal-tot-subtotal" style="font-weight:700;">${App.formatCurrency(subtotal)}</span>
                </div>
                <div style="display:flex; justify-content:space-between;">
                  <span class="text-muted">Interés (<span id="modal-lbl-int">0</span>%)</span>
                  <span id="modal-tot-interes" style="font-weight:600;">$ 0,00</span>
                </div>
                <div style="display:flex; justify-content:space-between;">
                  <span class="text-muted">Descuento (<span id="modal-lbl-desc">0</span>%)</span>
                  <span id="modal-tot-descuento" style="font-weight:600;">- $ 0,00</span>
                </div>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; border-top:1.5px solid #94a3b8; padding-top:10px; margin-top:10px;">
                <span style="font-size:15px; font-weight:800;">TOTAL A COBRAR</span>
                <span id="modal-tot-final" style="font-size:21px; font-weight:800; color:var(--primary, #1a6b3c);">${App.formatCurrency(totalFinal)}</span>
              </div>
            </div>
          </div>

          <!-- Bloque 2: Facturación ARCA + Datos opcionales de Cliente colapsados por defecto -->
          <div style="padding:12px 16px; border-radius:10px; border:1px solid #cbd5e1; background:var(--bg); display:flex; flex-direction:column; gap:12px;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
              <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-weight:700; font-size:13.5px;">
                <input type="checkbox" id="modal-emitir-arca"> Emitir Factura Electrónica ARCA
              </label>
              <button type="button" id="btn-toggle-cliente-arca" class="btn btn-secondary btn-sm" style="font-weight:600;">
                + Agregar cliente / CUIT (Opcional)
              </button>
            </div>

            <div id="bloque-cliente-arca" class="hidden" style="padding-top:10px; border-top:1px dashed #cbd5e1;">
              <div style="display:grid; grid-template-columns:1.2fr 0.8fr 1fr; gap:10px;">
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label">Cliente (Opcional)</label>
                  <select id="modal-cliente-id" class="form-select">
                    <option value="">Consumidor Final</option>
                    ${clientesOptions}
                  </select>
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label">CUIT / DNI (ARCA)</label>
                  <input type="text" id="modal-doc-nro" class="form-input" placeholder="0 = Cons. Final" inputmode="numeric" maxlength="11">
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label">Condición IVA</label>
                  <select id="modal-condicion-iva" class="form-select">
                    <option value="5">Consumidor Final (5)</option>
                    <option value="6">Monotributo (6)</option>
                    <option value="1">Resp. Inscripto (1)</option>
                    <option value="4">Sujeto Exento (4)</option>
                    <option value="13">Monotrib. Social (13)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>
      `,
      saveText: 'Confirmar y Cobrar',
      saveClass: 'btn-primary',
      onOpen: (overlay) => {
        const btnEfectivo = overlay.querySelector('#modal-pay-efectivo');
        const btnTransf = overlay.querySelector('#modal-pay-transferencia');
        const inputInteres = overlay.querySelector('#modal-interes');
        const inputDescuento = overlay.querySelector('#modal-descuento');
        const btnToggleCliente = overlay.querySelector('#btn-toggle-cliente-arca');
        const bloqueCliente = overlay.querySelector('#bloque-cliente-arca');
        const selectCliente = overlay.querySelector('#modal-cliente-id');
        const inputDoc = overlay.querySelector('#modal-doc-nro');
        const selectCondIva = overlay.querySelector('#modal-condicion-iva');

        const setPanelClienteAbierto = (abierto) => {
          if (!bloqueCliente || !btnToggleCliente) return;
          bloqueCliente.classList.toggle('hidden', !abierto);
          btnToggleCliente.textContent = abierto
            ? '− Ocultar datos de cliente'
            : '+ Agregar cliente / CUIT (Opcional)';

          if (!abierto) {
            if (selectCliente) selectCliente.value = '';
            if (inputDoc) inputDoc.value = '';
            if (selectCondIva) selectCondIva.value = '5';
          }
        };

        btnToggleCliente?.addEventListener('click', () => {
          const estaCerrado = bloqueCliente?.classList.contains('hidden');
          setPanelClienteAbierto(Boolean(estaCerrado));
          if (estaCerrado) {
            inputDoc?.focus();
          }
        });

        const actualizarDesgloseModal = () => {
          const t = this.calcularTotales();
          overlay.querySelector('#modal-tot-subtotal').textContent = App.formatCurrency(t.subtotal);
          overlay.querySelector('#modal-lbl-int').textContent = t.interesPct;
          overlay.querySelector('#modal-tot-interes').textContent = App.formatCurrency(t.interesAmount);
          overlay.querySelector('#modal-lbl-desc').textContent = t.descuentoPct;
          overlay.querySelector('#modal-tot-descuento').textContent = `- ${App.formatCurrency(t.descuentoAmount)}`;
          overlay.querySelector('#modal-tot-final').textContent = App.formatCurrency(t.totalFinal);
        };

        const setModalMetodo = (metodo) => {
          this.metodoPago = metodo;
          btnEfectivo?.classList.toggle('selected', metodo === 'Efectivo');
          btnTransf?.classList.toggle('selected', metodo === 'Transferencia');
        };

        btnEfectivo?.addEventListener('click', () => setModalMetodo('Efectivo'));
        btnTransf?.addEventListener('click', () => setModalMetodo('Transferencia'));

        [inputInteres, inputDescuento].forEach((inp) => {
          inp?.addEventListener('keydown', (e) => {
            if (e.key === '-' || e.key === 'e' || e.key === 'E') e.preventDefault();
          });
        });

        inputInteres?.addEventListener('input', () => {
          let val = parseFloat(inputInteres.value);
          if (!Number.isFinite(val) || val < 0) val = 0;
          if (val > 100) {
            val = 100;
            inputInteres.value = '100';
          }
          this.interesPct = val;
          actualizarDesgloseModal();
        });

        inputDescuento?.addEventListener('input', () => {
          let val = parseFloat(inputDescuento.value);
          if (!Number.isFinite(val) || val < 0) val = 0;
          if (val > 100) {
            val = 100;
            inputDescuento.value = '100';
          }
          this.descuentoPct = val;
          actualizarDesgloseModal();
        });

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
          e.target.value = e.target.value.replace(/\D/g, '').slice(0, 11);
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
          const docCliente = cli ? (cli.cuit_dni || cli.cuit || cli.dni || cli.documento || '') : '';
          if (inputDoc) {
            inputDoc.value = String(docCliente).replace(/\D/g, '').slice(0, 11);
            sincronizarCondicionDesdeDoc(inputDoc.value);
          }
          const condCli = Number(cli?.condicion_iva);
          if (selectCondIva && [1, 4, 5, 6, 13].includes(condCli)) {
            selectCondIva.value = String(condCli);
          }
        });
      },
      onSave: async () => {
        try {
          const totalesConfirmados = this.calcularTotales();
          const clienteIdRaw = document.getElementById('modal-cliente-id')?.value || '';
          const clienteId = clienteIdRaw ? Number(clienteIdRaw) : null;
          const docNroRaw = (document.getElementById('modal-doc-nro')?.value || '').replace(/\D/g, '');
          const emitirArca = Boolean(document.getElementById('modal-emitir-arca')?.checked);

          if (emitirArca && totalesConfirmados.totalFinal >= 10000000 && (!docNroRaw || docNroRaw === '0')) {
            const bloqueCliente = document.getElementById('bloque-cliente-arca');
            const btnToggle = document.getElementById('btn-toggle-cliente-arca');
            if (bloqueCliente?.classList.contains('hidden')) {
              bloqueCliente.classList.remove('hidden');
              if (btnToggle) btnToggle.textContent = '− Ocultar datos de cliente';
            }
            document.getElementById('modal-doc-nro')?.focus();
            Toast.warning('Para facturas ARCA de $10.000.000 o más es obligatorio ingresar DNI o CUIT.');
            return;
          }

          if (docNroRaw && docNroRaw !== '0' && docNroRaw.length !== 7 && docNroRaw.length !== 8 && docNroRaw.length !== 11) {
            Toast.warning('El DNI debe tener 7 u 8 dígitos, o el CUIT/CUIL 11 dígitos (o dejalo vacío / 0 para Consumidor Final).');
            return;
          }

          let docTipo = 99;
          if (docNroRaw.length === 11) docTipo = 80;
          else if (docNroRaw.length >= 7) docTipo = 96;

          const condicionIvaSeleccionada =
            Number(document.getElementById('modal-condicion-iva')?.value) ||
            (docTipo === 80 ? 6 : 5);

          if (emitirArca && [1, 6, 13].includes(condicionIvaSeleccionada) && docNroRaw.length !== 11) {
            Toast.warning('Para facturar en ARCA a Responsable Inscripto o Monotributo debés ingresar un CUIT válido de 11 dígitos.');
            return;
          }

          Modal.setLoading(true);

          const ventaData = {
            uuid_operacion: this.uuidOperacionActual,
            cliente_id: clienteId,
            cliente_doc_tipo: docTipo,
            cliente_doc_nro: docNroRaw || '0',
            cliente_condicion_iva: condicionIvaSeleccionada,
            metodo_pago: this.metodoPago,
            subtotal: totalesConfirmados.subtotal,
            interes_pct: totalesConfirmados.interesPct,
            descuento_pct: totalesConfirmados.descuentoPct,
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
          this.metodoPago = 'Efectivo';
          this.interesPct = 0;
          this.descuentoPct = 0;
          this.uuidOperacionActual = crypto.randomUUID();
          this._lastStockWarnProdId = null;
          this.renderCart();

          await this.refreshProductosSilencioso();
          await Comprobante.mostrar(result.id, {
            onClose: () => document.getElementById('pos-search-input')?.focus(),
          });
        } catch (error) {
          Modal.setLoading(false);
          Toast.error('Error al registrar la venta: ' + Toast.cleanMessage(error));
        }
      },
    });
  },
};