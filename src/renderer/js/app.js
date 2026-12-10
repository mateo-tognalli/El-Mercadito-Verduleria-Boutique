const App = {
  user: null,
  currentPage: null,
  theme: 'light',
  _unsubCluster: null,
  _unsubDatos: null,
  _refreshTimer: null,
  ADMIN_ONLY_PAGES: ['compras', 'proveedores', 'reportes', 'configuracion'],

  authView: null,
  appView: null,
  mainContent: null,

  async init() {
    this.authView = document.getElementById('auth-view');
    this.appView = document.getElementById('app-view');
    this.mainContent = document.getElementById('main-content');

    this.initTheme();
    this.setupNavigation();
    this.setupClusterListeners();

    const savedUser = sessionStorage.getItem('user');
    if (savedUser) {
      try {
        const parsed = JSON.parse(savedUser);
        if (window.api?.auth?.syncSession) {
          const verifiedUser = await window.api.auth.syncSession(parsed.id);
          if (!verifiedUser) {
            sessionStorage.removeItem('user');
            this.showAuth('login');
            return;
          }
          this.user = verifiedUser;
          sessionStorage.setItem('user', JSON.stringify(verifiedUser));
        } else {
          this.user = parsed;
        }
        this.showApp();
      } catch {
        sessionStorage.removeItem('user');
        this.showAuth('login');
      }
    } else {
      this.showAuth('login');
    }
  },

  initTheme() {
    let initial = document.documentElement.getAttribute('data-theme');
    if (initial !== 'dark' && initial !== 'light') {
      try {
        const saved = localStorage.getItem('mercadito_theme');
        if (saved === 'dark' || saved === 'light') {
          initial = saved;
        } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
          initial = 'dark';
        } else {
          initial = 'light';
        }
      } catch {
        initial = 'light';
      }
    }
    this.setTheme(initial, false);
    this.bindThemeSwitches();
  },

  setTheme(theme, persist = true) {
    const validTheme = theme === 'dark' ? 'dark' : 'light';
    this.theme = validTheme;
    document.documentElement.setAttribute('data-theme', validTheme);

    if (persist) {
      try {
        localStorage.setItem('mercadito_theme', validTheme);
      } catch { }
    }

    const isDark = validTheme === 'dark';
    document.querySelectorAll('.theme-switch').forEach((btn) => {
      btn.classList.toggle('is-dark', isDark);
      btn.setAttribute('aria-checked', String(isDark));
      btn.setAttribute('title', isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    });

    window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: validTheme } }));
  },

  toggleTheme() {
    this.setTheme(this.theme === 'dark' ? 'light' : 'dark', true);
  },

  renderThemeSwitchHTML(id = 'theme-toggle-auth', extraClass = '') {
    const isDark = this.theme === 'dark';
    return `
      <button type="button" class="theme-switch ${extraClass} ${isDark ? 'is-dark' : ''}" id="${id}"
        role="switch" aria-checked="${isDark}"
        title="${isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}"
        aria-label="Alternar modo oscuro y claro">
        <span class="theme-switch-track">
          <span class="theme-switch-icon sun" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="4" />
              <line x1="12" y1="2" x2="12" y2="4" />
              <line x1="12" y1="20" x2="12" y2="22" />
              <line x1="4.93" y1="4.93" x2="6.34" y2="6.34" />
              <line x1="17.66" y1="17.66" x2="19.07" y2="19.07" />
              <line x1="2" y1="12" x2="4" y2="12" />
              <line x1="20" y1="12" x2="22" y2="12" />
              <line x1="4.93" y1="19.07" x2="6.34" y2="17.66" />
              <line x1="17.66" y1="6.34" x2="19.07" y2="4.93" />
            </svg>
          </span>
          <span class="theme-switch-icon moon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          </span>
          <span class="theme-switch-thumb"></span>
        </span>
      </button>
    `;
  },

  bindThemeSwitches() {
    document.querySelectorAll('.theme-switch').forEach((btn) => {
      if (btn.dataset.themeBound === '1') return;
      btn.dataset.themeBound = '1';
      btn.addEventListener('click', () => this.toggleTheme());
    });
  },

  isAdmin() {
    return this.user?.rol === 'admin';
  },

  applyRolePermissions() {
    const admin = this.isAdmin();
    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
      sidebar.classList.toggle('sidebar-empleado', !admin);
    }

    document.querySelectorAll('.sidebar-nav-item[data-page]').forEach((item) => {
      const page = item.dataset.page;
      const restricted = !admin && this.ADMIN_ONLY_PAGES.includes(page);
      item.classList.toggle('hidden', restricted);
    });

    // Ocultar encabezados de sección que queden sin ítems visibles
    document.querySelectorAll('.sidebar-nav-section').forEach((section) => {
      const items = Array.from(section.querySelectorAll('.sidebar-nav-item[data-page]'));
      if (items.length === 0) return;
      const hasVisible = items.some((el) => !el.classList.contains('hidden'));
      section.classList.toggle('hidden', !hasVisible);
    });
  },

  updateClusterBadge(status) {
    const badge = document.getElementById('cluster-status-badge');
    if (!badge || !status) return;
    if (status.role === 'MASTER') {
      badge.textContent = `🟢 ${status.terminalName} · SERVIDOR PRINCIPAL`;
    } else if (status.role === 'SLAVE') {
      badge.textContent = `🟢 ${status.terminalName} · CAJA (${status.masterTerminal})`;
    } else if (status.role === 'ELECTION') {
      badge.textContent = `🟡 ${status.terminalName} · SINCRONIZANDO RED...`;
    } else {
      badge.textContent = `⚪ ${status.terminalName} · INICIANDO...`;
    }
  },

  async setupClusterListeners() {
    if (!window.api?.cluster) return;

    if (this._unsubCluster) { this._unsubCluster(); this._unsubCluster = null; }
    if (this._unsubDatos) { this._unsubDatos(); this._unsubDatos = null; }

    try {
      const initialStatus = await window.api.cluster.estado();
      this.updateClusterBadge(initialStatus);
    } catch { }

    this._unsubCluster = window.api.cluster.onCambioCluster((status) => {
      this.updateClusterBadge(status);
      Toast.info(`Red LAN actualizada: ${status.terminalName} (${status.role})`);
    });

    this._unsubDatos = window.api.cluster.onDatosActualizados((_entity) => {
      clearTimeout(this._refreshTimer);
      this._refreshTimer = setTimeout(() => {
        const pageObj = this.currentPage ? window.Pages[this.currentPage] : null;
        if (!pageObj) return;

        // nueva-venta e historial gestionan su propia suscripción en tiempo real
        if (this.currentPage === 'nueva-venta' || this.currentPage === 'historial') {
          return;
        }

        if (this.currentPage === 'dashboard') {
          if (typeof pageObj.loadData === 'function') pageObj.loadData();
          else if (typeof pageObj.init === 'function') pageObj.init();
        } else if (
          ['productos', 'clientes', 'proveedores', 'reportes', 'compras', 'configuracion'].includes(this.currentPage) &&
          typeof pageObj.loadData === 'function'
        ) {
          pageObj.loadData();
        }
      }, 150);
    });
  },

  login(userData) {
    this.user = userData;
    sessionStorage.setItem('user', JSON.stringify(userData));
    this.showApp();
  },

  async logout() {
    if (this.currentPage && window.Pages[this.currentPage]?.destroy) {
      window.Pages[this.currentPage].destroy();
    }
    try {
      await window.api?.auth?.logout?.();
    } catch { }
    this.user = null;
    this.currentPage = null;
    sessionStorage.removeItem('user');
    this.showAuth('login');
  },

  showAuth(page = 'login') {
    this.appView.classList.add('hidden');
    this.authView.classList.remove('hidden');

    const floatingSwitch = this.renderThemeSwitchHTML('theme-toggle-auth', 'theme-switch-floating');

    if (page === 'recuperar' && window.Pages.recuperar) {
      this.authView.innerHTML = floatingSwitch + window.Pages.recuperar.render();
      this.bindThemeSwitches();
      window.Pages.recuperar.init();
    } else if (window.Pages.login) {
      this.authView.innerHTML = floatingSwitch + window.Pages.login.render();
      this.bindThemeSwitches();
      window.Pages.login.init();
    }
  },

  showApp() {
    this.authView.classList.add('hidden');
    this.appView.classList.remove('hidden');

    const displayName = document.getElementById('user-display-name');
    const avatar = document.getElementById('user-avatar');
    const roleEl = document.querySelector('.sidebar-user-role');
    if (displayName && this.user) {
      displayName.textContent = this.user.nombre_completo || this.user.username;
    }
    if (avatar && this.user) {
      avatar.textContent = (this.user.nombre_completo || this.user.username).charAt(0).toUpperCase();
    }
    if (roleEl && this.user) {
      roleEl.textContent = this.isAdmin() ? 'Administrador' : 'Empleado';
    }

    this.bindThemeSwitches();
    this.applyRolePermissions();
    this.navigate('dashboard');
  },

  navigate(pageName) {
    if (!window.Pages[pageName]) {
      console.error(`Página "${pageName}" no encontrada.`);
      return;
    }

    if (!this.isAdmin() && this.ADMIN_ONLY_PAGES.includes(pageName)) {
      Toast.warning('Acceso restringido: solo administradores pueden ingresar a esta sección.');
      if (this.currentPage !== 'dashboard') {
        this.navigate('dashboard');
      }
      return;
    }

    if (this.currentPage && window.Pages[this.currentPage]?.destroy) {
      window.Pages[this.currentPage].destroy();
    }

    this.currentPage = pageName;

    document.querySelectorAll('.sidebar-nav-item').forEach((item) => {
      item.classList.toggle('active', item.dataset.page === pageName);
    });

    this.mainContent.innerHTML = window.Pages[pageName].render();
    this.mainContent.scrollTop = 0;

    if (window.Pages[pageName].init) {
      window.Pages[pageName].init();
    }
  },

  setupNavigation() {
    document.querySelectorAll('.sidebar-nav-item[data-page]').forEach((item) => {
      item.addEventListener('click', () => {
        const page = item.dataset.page;
        if (page) this.navigate(page);
      });
    });

    document.getElementById('btn-logout')?.addEventListener('click', () => {
      Modal.confirm(
        'Cerrar Sesión',
        '¿Estás seguro de que querés cerrar la sesión?',
        () => this.logout()
      );
    });
  },

  formatCurrency(amount) {
    const num = parseFloat(amount) || 0;
    return '$ ' + num.toLocaleString('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  },

  formatQty(qty) {
    const num = parseFloat(qty) || 0;
    return Number(num.toFixed(3)).toLocaleString('es-AR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 3,
    });
  },

  escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  toLocalDateInput(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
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

  bindPagination(containerId, onChange) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.querySelectorAll('[data-page-action]').forEach((btn) => {
      btn.addEventListener('click', () => onChange(btn.dataset.pageAction));
    });
  },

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

window.Pages = window.Pages || {};
document.addEventListener('DOMContentLoaded', () => App.init());