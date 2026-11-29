// ============================================================
// src/renderer/js/app.js
// Router principal, estado de autenticación y navegación.
// Debe cargarse DESPUÉS de todos los componentes y páginas.
// ============================================================

const App = {
  // Estado global
  user: null,
  currentPage: null,

  // Referencias DOM
  authView: null,
  appView: null,
  mainContent: null,

  // ── INICIALIZACIÓN ─────────────────────────────────────
  init() {
    this.authView = document.getElementById('auth-view');
    this.appView = document.getElementById('app-view');
    this.mainContent = document.getElementById('main-content');

    // Event listeners de navegación
    this.setupNavigation();

    // Verificar si hay sesión guardada
    const savedUser = sessionStorage.getItem('user');
    if (savedUser) {
      this.user = JSON.parse(savedUser);
      this.showApp();
    } else {
      this.showAuth('login');
    }
  },

  // ── AUTENTICACIÓN ──────────────────────────────────────
  login(userData) {
    this.user = userData;
    sessionStorage.setItem('user', JSON.stringify(userData));
    this.showApp();
  },

  logout() {
    this.user = null;
    this.currentPage = null;
    sessionStorage.removeItem('user');
    this.showAuth('login');
  },

  // ── VISTAS ─────────────────────────────────────────────
  showAuth(page = 'login') {
    this.appView.classList.add('hidden');
    this.authView.classList.remove('hidden');

    if (page === 'recuperar' && window.Pages.recuperar) {
      this.authView.innerHTML = window.Pages.recuperar.render();
      window.Pages.recuperar.init();
    } else if (window.Pages.login) {
      this.authView.innerHTML = window.Pages.login.render();
      window.Pages.login.init();
    }
  },

  showApp() {
    this.authView.classList.add('hidden');
    this.appView.classList.remove('hidden');

    // Actualizar nombre de usuario en sidebar
    const displayName = document.getElementById('user-display-name');
    const avatar = document.getElementById('user-avatar');
    if (displayName && this.user) {
      displayName.textContent = this.user.nombre_completo || this.user.username;
    }
    if (avatar && this.user) {
      avatar.textContent = (this.user.nombre_completo || this.user.username).charAt(0).toUpperCase();
    }

    // Navegar al dashboard
    this.navigate('dashboard');
  },

  // ── NAVEGACIÓN ─────────────────────────────────────────
  navigate(pageName) {
    // Verificar que la página existe
    if (!window.Pages[pageName]) {
      console.error(`Página "${pageName}" no encontrada.`);
      return;
    }

    // Destruir página actual si tiene cleanup
    if (this.currentPage && window.Pages[this.currentPage]?.destroy) {
      window.Pages[this.currentPage].destroy();
    }

    this.currentPage = pageName;

    // Actualizar sidebar activo
    document.querySelectorAll('.sidebar-nav-item').forEach(item => {
      item.classList.toggle('active', item.dataset.page === pageName);
    });

    // Renderizar la nueva página
    this.mainContent.innerHTML = window.Pages[pageName].render();

    // Scroll al top
    this.mainContent.scrollTop = 0;

    // Inicializar la página (cargar datos, event listeners)
    if (window.Pages[pageName].init) {
      window.Pages[pageName].init();
    }
  },

  setupNavigation() {
    // Click en los items del sidebar
    document.querySelectorAll('.sidebar-nav-item[data-page]').forEach(item => {
      item.addEventListener('click', () => {
        const page = item.dataset.page;
        if (page) this.navigate(page);
      });
    });

    // Botón de logout
    document.getElementById('btn-logout')?.addEventListener('click', () => {
      Modal.confirm(
        'Cerrar Sesión',
        '¿Estás seguro de que querés cerrar la sesión?',
        () => this.logout()
      );
    });
  },

  // ── HELPERS ────────────────────────────────────────────
  formatCurrency(amount) {
    const num = parseFloat(amount) || 0;
    return '$ ' + num.toLocaleString('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  },

  formatDate(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  },

  formatDateTime(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  },

  // ── PAGINACIÓN ──────────────────────────────────────────
  // Genera el HTML de controles de paginación (Anterior/Siguiente).
  // `estado` = { pagina, totalPaginas, total } devuelto por los listar() paginados.
  paginationHTML(estado) {
    const { pagina, totalPaginas, total } = estado;
    if (!totalPaginas || totalPaginas <= 1) return '';
    return `
      <div class="pagination">
        <span class="pagination-info">Página ${pagina} de ${totalPaginas} · ${total} registros</span>
        <div class="pagination-controls">
          <button class="btn btn-secondary btn-sm" data-page-action="prev" ${pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
          <button class="btn btn-secondary btn-sm" data-page-action="next" ${pagina >= totalPaginas ? 'disabled' : ''}>Siguiente ›</button>
        </div>
      </div>
    `;
  },

  // Ata los botones Anterior/Siguiente dentro del contenedor indicado.
  bindPagination(containerId, onChange) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.querySelectorAll('[data-page-action]').forEach(btn => {
      btn.addEventListener('click', () => onChange(btn.dataset.pageAction));
    });
  },

  // SVG Icons helper (para uso en pages que generan HTML dinámico)
  icons: {
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    alertTriangle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    database: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  },
};

// Namespace para páginas (cada archivo de página se registra aquí)
window.Pages = window.Pages || {};

// Inicializar cuando el DOM esté listo
document.addEventListener('DOMContentLoaded', () => App.init());
