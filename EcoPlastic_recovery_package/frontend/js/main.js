// EcoPlastic Master Application Logic (Unslop Grounded Architecture)

// Universal Date Formatter (Prevents ReferenceError on sub-pages)
function formatDate(dateStr) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch (e) {
    return dateStr;
  }
}
window.formatDate = formatDate;

// Initialize Firebase Auth & Firestore Adapter in background
if (typeof window !== 'undefined') {
  window.ecoAuthReady = import('/js/auth-service.js').catch(err => {
    console.warn('[Main] Firebase Auth service deferred:', err.message);
  });
  import('/js/auth-guard.js').catch(err => {
    console.warn('[Main] Auth Guard deferred:', err.message);
  });
  window.ecoAdapterReady = import('/js/services/api-adapter.js').then(module => {
    window.EcoFirestoreAdapter = module;
  }).catch(err => {
    console.warn('[Main] Firestore API adapter deferred:', err.message);
  });
  window.ecoSyncReady = import('/js/services/sync-manager.js').then(module => {
    module.initSyncManager();
    window.EcoSyncManager = module;
  }).catch(err => {
    console.warn('[Main] Offline SyncManager deferred:', err.message);
  });
  window.ecoAppUpdaterReady = import('/js/services/app-updater.js').then(module => {
    window.EcoAppUpdater = module;
    if (typeof module.initAppUpdater === 'function') {
      module.initAppUpdater();
    }
  }).catch(err => {
    console.warn('[Main] App updater deferred:', err.message);
  });
}

// API & Authentication Helpers
var getApiBaseUrl = window.getApiBaseUrl || (() => {
  const savedUrl = localStorage.getItem('ecoplastic_api_url');
  if (savedUrl) return savedUrl;
  
  if (window.location.protocol === 'file:' || window.location.hostname === '') {
    return 'http://10.0.2.2:3001'; // Default Android Emulator forwarding address
  }
  return ''; // Relative path for standard web environments
});
window.getApiBaseUrl = getApiBaseUrl;

async function fetchAPI(endpoint, options = {}) {
  // Await adapter initialization if in progress
  if (window.ecoAdapterReady) {
    try { await window.ecoAdapterReady; } catch (e) {}
  }

  // Intercept via Firestore Service Adapter if available
  if (window.EcoFirestoreAdapter && window.EcoFirestoreAdapter.handleApiRequest) {
    try {
      const adapterResult = await window.EcoFirestoreAdapter.handleApiRequest(endpoint, options);
      if (adapterResult !== null) {
        if (adapterResult.status >= 400 && adapterResult.data && !adapterResult.data.success) {
          if (!endpoint.includes('log-action') && !endpoint.startsWith('/api/rewards')) {
            showToast(adapterResult.data.message || 'API request failed', 'error');
          }
        }
        return adapterResult.data;
      }
    } catch (adapterErr) {
      console.warn('[FetchAPI] Firestore adapter fallback to network:', adapterErr.message);
    }
  }

  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${endpoint}`;
  
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };
  
  const config = {
    ...options,
    headers,
    credentials: 'include' // include session cookies for requests
  };
  
  try {
    const response = await fetch(url, config);
    
    if (response.status === 401) {
      const isAuthRoute = endpoint.includes('/api/auth/login') || endpoint.includes('/api/auth/register') || endpoint.includes('/api/auth/me');
      if (!isAuthRoute) {
        localStorage.removeItem('ecoplastic_user');
        showToast('Session expired. Please log in again.', 'error');
        setTimeout(() => {
          window.location.href = '/login.html';
        }, 1500);
        return null;
      }
    }
    
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return null;
    }

    const data = await response.json();
    if (!response.ok) {
      if (!endpoint.includes('log-action') && !endpoint.startsWith('/api/rewards')) {
        showToast(data.message || 'API request failed', 'error');
      }
      return data;
    }
    return data;
  } catch (error) {
    console.error('API Error:', error);
    if (!endpoint.includes('log-action') && !endpoint.startsWith('/api/rewards')) {
      showToast('Cannot connect to server. Running in offline/demo mode.', 'info');
    }
    return null;
  }
}

async function checkAuth(allowedRoles = []) {
  if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('ecoplastic_logging_out') === 'true') {
    return null;
  }

  if (window.ecoAuthReady) {
    try {
      await window.ecoAuthReady;
    } catch (e) {}
  }

  // Real Firebase Authentication verification
  if (window.EcoAuth && window.EcoAuth.auth) {
    const auth = window.EcoAuth.auth;
    
    // Await Firebase auth state resolution
    const authState = await new Promise((resolve) => {
      const unsub = window.EcoAuth.onAuthStateChanged((u, profile) => {
        unsub();
        resolve(u ? { user: u, profile } : null);
      });
    });

    if (authState && authState.user) {
      const u = authState.user;
      const profile = authState.profile || { role: 'resident', approvalStatus: 'approved' };
      const effectiveRole = profile.role || 'resident';

      if (allowedRoles.length > 0 && !allowedRoles.includes(effectiveRole)) {
        showToast('Access restricted for your role. Redirecting...', 'error');
        setTimeout(() => {
          if (effectiveRole === 'admin') window.location.href = '/admin.html';
          else if (effectiveRole === 'partner') window.location.href = '/partner.html';
          else if (effectiveRole === 'business') window.location.href = '/business.html';
          else window.location.href = '/dashboard.html';
        }, 800);
        return null;
      }

      // Sync into EcoState
      EcoState.user.name = profile.displayName || u.displayName || u.email.split('@')[0];
      EcoState.user.role = effectiveRole;
      EcoState.user.email = u.email;
      EcoState.user.points = profile?.residentProfile?.points || 0;
      EcoState.saveUser();

      return {
        _id: u.uid,
        uid: u.uid,
        name: profile.displayName || u.displayName || u.email.split('@')[0],
        email: u.email,
        role: effectiveRole,
        approvalStatus: profile.approvalStatus || 'approved',
        residentProfile: profile.residentProfile || { points: 0, totalRecycledKg: 0, co2ReducedKg: 0, badges: [] }
      };
    } else {
      // Unauthenticated state in Firebase
      if (allowedRoles.length > 0) {
        if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('ecoplastic_logging_out') === 'true') {
          return null;
        }
        const isAuthPage = window.location.pathname.includes('login.html') || window.location.pathname.includes('signup.html');
        if (!isAuthPage) {
          const target = encodeURIComponent(window.location.pathname + window.location.search);
          window.location.replace(`/login.html?redirect=${target}`);
        }
      }
      return null;
    }
  }

  return null;
}

// Universal Global Sign-Out Helper (prevents redirect loops and lands cleanly on login.html)
window.logout = async function() {
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem('ecoplastic_logging_out', 'true');
  }
  try {
    if (window.EcoAuth && typeof window.EcoAuth.signOut === 'function') {
      await window.EcoAuth.signOut();
    } else {
      const authMod = await import('/js/auth-service.js');
      await authMod.signOut();
    }
  } catch (err) {
    console.warn('[Main] Universal logout error:', err);
  } finally {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('ecoplastic_user');
      localStorage.removeItem('ecoplastic_token');
      localStorage.removeItem('ecoplastic_role');
      localStorage.removeItem('ecoplastic_activity_history');
    }
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem('ecoplastic_logging_out');
    }
    window.location.replace('/login.html');
  }
};

async function logClientAction(action) {
  const localHistory = JSON.parse(localStorage.getItem('ecoplastic_activity_history')) || [];
  const log = { action, timestamp: new Date().toISOString() };
  localHistory.unshift(log);
  localStorage.setItem('ecoplastic_activity_history', JSON.stringify(localHistory.slice(0, 50)));
  
  const user = JSON.parse(localStorage.getItem('ecoplastic_user'));
  if (user) {
    await fetchAPI('/api/auth/log-action', {
      method: 'POST',
      body: JSON.stringify({ action })
    });
  }
}

const getNavLinks = (role) => {
  if (role === 'admin') {
    return [
      { name: 'Console', url: '/admin.html', icon: 'fa-shield-halved' },
      { name: 'Centers', url: '/centers.html', icon: 'fa-location-dot' },
      { name: 'Glass Lab', url: '/glass-lab.html', icon: 'fa-flask' },
      { name: 'Profile', url: '/profile.html', icon: 'fa-user' }
    ];
  } else if (role === 'partner') {
    return [
      { name: 'Console', url: '/partner.html', icon: 'fa-truck-ramp-box' },
      { name: 'Centers', url: '/centers.html', icon: 'fa-location-dot' },
      { name: 'Glass Lab', url: '/glass-lab.html', icon: 'fa-flask' },
      { name: 'Profile', url: '/profile.html', icon: 'fa-user' }
    ];
  } else if (role === 'business') {
    return [
      { name: 'Sponsor Console', url: '/business.html', icon: 'fa-store' },
      { name: 'Glass Lab', url: '/glass-lab.html', icon: 'fa-flask' },
      { name: 'Profile', url: '/profile.html', icon: 'fa-user' }
    ];
  } else if (role === 'resident') {
    return [
      { name: 'Dashboard', url: '/dashboard.html', icon: 'fa-chart-pie' },
      { name: 'Recycle Hub', url: '/deposit.html', icon: 'fa-recycle' },
      { name: 'Rewards', url: '/rewards.html', icon: 'fa-gift' },
      { name: 'Events', url: '/events.html', icon: 'fa-calendar-days' },
      { name: 'Glass Lab', url: '/glass-lab.html', icon: 'fa-flask' },
      { name: 'Profile', url: '/profile.html', icon: 'fa-user' }
    ];
  } else {
    return [
      { name: 'Home', url: '/index.html', icon: 'fa-house' },
      { name: 'Centers', url: '/centers.html', icon: 'fa-location-dot' },
      { name: 'About', url: '/about.html', icon: 'fa-circle-info' },
      { name: 'Glass Lab', url: '/glass-lab.html', icon: 'fa-flask' },
      { name: 'Log In', url: '/login.html', icon: 'fa-arrow-right-to-bracket' }
    ];
  }
};

function injectNavigation() {
  const header = document.getElementById('main-header');
  const mobileNav = document.getElementById('mobile-nav');
  
  const user = JSON.parse(localStorage.getItem('ecoplastic_user'));
  const currentPath = window.location.pathname;

  // 1. Mount Official Glisse Liquid Glass Navigation on Desktop
  if (header) {
    if (window.Glisse && window.Glisse.mountNavigation) {
      window.Glisse.mountNavigation(header, { user, currentPath });
    }
  }

  // 2. Mount Official Glisse Liquid Glass Floating Mobile Dock
  if (mobileNav) {
    if (window.Glisse && window.Glisse.mountMobileNav) {
      window.Glisse.mountMobileNav(mobileNav, { user, currentPath });
    }
  }
}

function initPageGlisseComponents() {
  if (!window.Glisse) return;

  // 1. Recycle Hub Subnavigation (deposit.html, pickup.html, centers.html only)
  const subnavEl = document.getElementById('recycle-hub-subnav');
  if (subnavEl) {
    window.Glisse.mountRecycleHubSubnav(subnavEl, { activeRoute: window.location.pathname });
  }

  // 2. Signup Role Selector (signup.html)
  const roleMount = document.getElementById('role-selector-mount');
  if (roleMount) {
    window.Glisse.mountRoleSegmentedControl(roleMount, {
      onRoleChange: (role) => {
        const roleInput = document.getElementById('signup-role');
        if (roleInput) roleInput.value = role;

        document.querySelectorAll('.role-fields').forEach(f => f.style.display = 'none');
        const activeFields = document.getElementById(`fields-${role}`);
        if (activeFields) activeFields.style.display = 'block';
      }
    });
  }

  // 3. Apple Settings Panel (profile.html)
  const settingsMount = document.getElementById('apple-settings-mount');
  if (settingsMount) {
    window.Glisse.mountAppleSettings(settingsMount);
  }

  // 4. Rewards Category Filter (rewards.html)
  const rewardsFilterMount = document.getElementById('rewards-category-filter');
  if (rewardsFilterMount && window.Glisse) {
    if (window.Glisse.mountRewardsCategory) {
      window.Glisse.mountRewardsCategory(rewardsFilterMount, {
        onCategoryChange: (cat) => {
          if (typeof window.filterRewardsByCategory === 'function') {
            window.filterRewardsByCategory(cat);
          }
        }
      });
    }
  }

  // 5. Centers Search Field (centers.html)
  const centerSearchMount = document.getElementById('center-search-mount');
  if (centerSearchMount && typeof window.filterCenters === 'function') {
    window.Glisse.mountSearchField(centerSearchMount, {
      placeholder: 'Search depot by name, district, or polymer type...',
      onValueChange: (q) => window.filterCenters(q)
    });
  }

  // 6. Admin Panel Navigation (admin.html)
  const adminNavMount = document.getElementById('admin-nav-mount');
  if (adminNavMount) {
    window.Glisse.mountTabBar(adminNavMount, {
      defaultValue: 'panel-pickups',
      items: [
        { value: 'panel-pickups', label: 'Pickups', icon: React.createElement('i', { className: 'fa-solid fa-truck-ramp-box' }) },
        { value: 'panel-users', label: 'Users', icon: React.createElement('i', { className: 'fa-solid fa-users-gear' }) },
        { value: 'panel-events', label: 'Drives', icon: React.createElement('i', { className: 'fa-solid fa-calendar-plus' }) },
        { value: 'panel-centers', label: 'Centers', icon: React.createElement('i', { className: 'fa-solid fa-location-dot' }) },
        { value: 'panel-logs', label: 'Audit Logs', icon: React.createElement('i', { className: 'fa-solid fa-list-check' }) }
      ],
      onValueChange: (panelId) => {
        document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
        const target = document.getElementById(panelId);
        if (target) target.classList.add('active');
      }
    });
  }
}

// Local State & Persistence
const EcoState = {
  user: JSON.parse(localStorage.getItem('ecoplastic_user')) || {
    name: 'Eco Warrior',
    role: 'resident',
    points: 380,
    totalBagsSaved: 42,
    totalBottlesSaved: 28,
    co2ReducedKg: 18.5,
    streakDays: 5,
    joinedChallenges: ['c1'],
    pledgedSwaps: ['s1', 's2']
  },
  
  dailyLogs: JSON.parse(localStorage.getItem('ecoplastic_logs')) || [
    { date: 'Mon', bags: 2, bottles: 1, cups: 0, packaging: 1 },
    { date: 'Tue', bags: 1, bottles: 0, cups: 1, packaging: 0 },
    { date: 'Wed', bags: 0, bottles: 1, cups: 0, packaging: 1 },
    { date: 'Thu', bags: 3, bottles: 2, cups: 1, packaging: 2 },
    { date: 'Fri', bags: 1, bottles: 0, cups: 0, packaging: 0 },
    { date: 'Sat', bags: 0, bottles: 0, cups: 0, packaging: 1 },
    { date: 'Sun', bags: 0, bottles: 0, cups: 0, packaging: 0 }
  ],

  reports: JSON.parse(localStorage.getItem('ecoplastic_reports')) || [
    { id: 101, title: 'Plastic Dumping near River Bank', location: 'Green Park, North Ave', severity: 'High', status: 'In Review', date: '2 hours ago', img: 'https://images.unsplash.com/photo-1621451537084-482c73073a0f?auto=format&fit=crop&q=80&w=400' },
    { id: 102, title: 'Single-Use Cups in Market Street', location: 'Central Market', severity: 'Medium', status: 'Cleaned', date: '1 day ago', img: 'https://images.unsplash.com/photo-1530587191325-3db32d826c18?auto=format&fit=crop&q=80&w=400' }
  ],

  saveUser() {
    localStorage.setItem('ecoplastic_user', JSON.stringify(this.user));
    this.updateUserUI();
  },

  saveLogs() {
    localStorage.setItem('ecoplastic_logs', JSON.stringify(this.dailyLogs));
  },

  saveReports() {
    localStorage.setItem('ecoplastic_reports', JSON.stringify(this.reports));
  },

  updateUserUI() {
    const pointsEl = document.getElementById('userPointsDisplay');
    const nameEl = document.getElementById('userNameDisplay');
    const co2El = document.getElementById('userCo2Display');
    const streakEl = document.getElementById('userStreakDisplay');
    
    if (pointsEl) pointsEl.textContent = `${this.user.points} pts`;
    if (nameEl) nameEl.textContent = this.user.name;
    if (co2El) co2El.textContent = `${this.user.co2ReducedKg} kg`;
    if (streakEl) streakEl.textContent = `${this.user.streakDays} Days`;
  }
};

// Global Initialization
document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  injectNavigation();
  initPageGlisseComponents();
  initAndroidBackButton();
  
  const authUser = await checkAuth();
  if (authUser) {
    injectNavigation();
    initPageGlisseComponents();
  }
  
  await logClientAction(`Visited: ${document.title}`);

  EcoState.updateUserUI();
  initTabNavigation();
  initTrackerFeature();
  initAlternativesFeature();
  initRefillCentersFeature();
  initRewardsFeature();
  initChallengesFeature();
  initSegregationFeature();
  initPollutionReportFeature();
  initLearningHubFeature();

  if ('serviceWorker' in navigator) {
    // In local development preview, unregister stale service worker caches to guarantee live asset reloading
    navigator.serviceWorker.getRegistrations().then(regs => {
      for (const reg of regs) {
        reg.unregister();
      }
    });
    if ('caches' in window) {
      caches.keys().then(keys => {
        for (const k of keys) caches.delete(k);
      });
    }
  }
});

// Native Android Hardware Back Button Handling for Capacitor
function initAndroidBackButton() {
  if (typeof window === 'undefined') return;

  if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
    try {
      const App = window.Capacitor.Plugins?.App;
      if (App && typeof App.addListener === 'function') {
        App.addListener('backButton', ({ canGoBack }) => {
          const path = window.location.pathname;
          const isHome = path === '/' || path.endsWith('/index.html') || path.endsWith('/dashboard.html');
          if (isHome) {
            App.exitApp();
          } else if (canGoBack) {
            window.history.back();
          } else {
            window.location.href = '/dashboard.html';
          }
        });
        console.info('[Android] Hardware back button listener attached');
      }
    } catch (e) {
      console.warn('[Android] Back button handler failed to bind:', e.message);
    }
  }
}

// Theme Switcher
function initTheme() {
  const isDark = localStorage.getItem('ecoplastic_theme') === 'dark';
  if (isDark) {
    document.body.classList.add('dark-theme');
  }
  
  const themeToggle = document.getElementById('themeToggleBtn');
  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      document.body.classList.toggle('dark-theme');
      const activeDark = document.body.classList.contains('dark-theme');
      localStorage.setItem('ecoplastic_theme', activeDark ? 'dark' : 'light');
      showToast(activeDark ? 'Switched to Dark theme' : 'Switched to Light theme', 'info');
      logClientAction(`Theme toggled to ${activeDark ? 'dark' : 'light'}`);
    });
  }
}

// Toast Notifications (Quiet, Hairline, Semantic, Stack Controlled)
const activeToastMessages = new Set();

function showToast(message, type = 'success') {
  if (!message || activeToastMessages.has(message)) return;
  activeToastMessages.add(message);
  setTimeout(() => activeToastMessages.delete(message), 2500);

  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  // Cap at 3 visible toasts
  while (container.children.length >= 3) {
    container.removeChild(container.firstChild);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  const icon = type === 'success' ? 'fa-circle-check' : type === 'error' ? 'fa-triangle-exclamation' : 'fa-circle-info';
  toast.innerHTML = `
    <div style="display: flex; align-items: center; gap: 8px;">
      <i class="fa-solid ${icon}"></i> 
      <span>${message}</span>
    </div>
    <button class="toast-close" title="Dismiss" aria-label="Dismiss">&times;</button>
  `;

  const closeBtn = toast.querySelector('.toast-close');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-6px)';
      setTimeout(() => toast.remove(), 200);
    });
  }

  container.appendChild(toast);
  setTimeout(() => {
    if (toast.parentElement) {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-6px)';
      setTimeout(() => toast.remove(), 250);
    }
  }, 4000);
}

// Universal Apple Liquid Glass Modal Controllers
window.openModal = function(id) {
  const m = document.getElementById(id);
  if (m) {
    document.querySelectorAll('.modal, .modal-overlay').forEach(other => {
      if (other.id !== id) other.classList.remove('active');
    });
    m.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
};

window.closeModal = function(id) {
  const m = document.getElementById(id);
  if (m) {
    m.classList.remove('active');
    if (!document.querySelector('.modal.active, .modal-overlay.active')) {
      document.body.style.overflow = '';
    }
  }
};

// Dismiss modal when clicking backdrop or pressing Escape
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal') || e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('active');
    if (!document.querySelector('.modal.active, .modal-overlay.active')) {
      document.body.style.overflow = '';
    }
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal.active, .modal-overlay.active').forEach(m => m.classList.remove('active'));
    document.body.style.overflow = '';
  }
});

// Tab Switching Mechanism (Fluid Liquid Glass Sliding Lens - Image 1 & 2)
function initTabNavigation() {
  const container = document.getElementById('featureTabsContainer');
  if (!container) return;
  
  const tabBtns = container.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  // Insert fluid liquid glass sliding thumb behind tab buttons if missing
  let thumb = container.querySelector('.subnav-tabs-liquid-thumb');
  if (!thumb) {
    thumb = document.createElement('div');
    thumb.className = 'subnav-tabs-liquid-thumb';
    container.insertBefore(thumb, container.firstChild);
  }

  function updateSubnavThumb(activeBtn) {
    if (!activeBtn || !thumb) return;
    const containerRect = container.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    const left = btnRect.left - containerRect.left + container.scrollLeft;
    const width = btnRect.width;
    thumb.style.transform = `translateX(${left}px)`;
    thumb.style.width = `${width}px`;
    thumb.style.opacity = '1';
  }

  const initialActive = container.querySelector('.tab-btn.active') || tabBtns[0];
  if (initialActive) {
    setTimeout(() => updateSubnavThumb(initialActive), 40);
  }

  window.addEventListener('resize', () => {
    const curActive = container.querySelector('.tab-btn.active');
    if (curActive) updateSubnavThumb(curActive);
  });

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-tab');
      tabBtns.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));

      btn.classList.add('active');
      updateSubnavThumb(btn);

      const targetEl = document.getElementById(`tab-${targetTab}`);
      if (targetEl) {
        targetEl.classList.add('active');
        if (targetTab === 'tracker') renderTrackerChart();
      }
    });
  });
}

// FEATURE 1: Plastic Usage Tracker
function initTrackerFeature() {
  const itemCounters = {
    bags: 0,
    bottles: 0,
    cups: 0,
    packaging: 0
  };

  const qtyBtns = document.querySelectorAll('.tracker-qty-btn');
  qtyBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const type = btn.getAttribute('data-type');
      const action = btn.getAttribute('data-action');
      const valueEl = document.getElementById(`qty-${type}`);
      
      if (action === 'plus') {
        itemCounters[type]++;
      } else if (action === 'minus' && itemCounters[type] > 0) {
        itemCounters[type]--;
      }

      if (valueEl) valueEl.textContent = itemCounters[type];
    });
  });

  const saveLogBtn = document.getElementById('saveDailyLogBtn');
  if (saveLogBtn) {
    saveLogBtn.addEventListener('click', () => {
      const totalItems = itemCounters.bags + itemCounters.bottles + itemCounters.cups + itemCounters.packaging;
      if (totalItems === 0) {
        showToast('Zero plastic logged today. Excellent milestone.', 'success');
        EcoState.user.points += 20;
        EcoState.user.co2ReducedKg = parseFloat((EcoState.user.co2ReducedKg + 0.5).toFixed(1));
      } else {
        showToast(`Logged ${totalItems} plastic items. Keep tracking.`, 'info');
        EcoState.user.points += 5;
      }
      
      const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const today = days[new Date().getDay()];
      EcoState.dailyLogs.push({ date: today, ...itemCounters });
      if (EcoState.dailyLogs.length > 7) EcoState.dailyLogs.shift();

      EcoState.saveLogs();
      EcoState.saveUser();
      renderTrackerChart();
      
      Object.keys(itemCounters).forEach(k => {
        itemCounters[k] = 0;
        const el = document.getElementById(`qty-${k}`);
        if (el) el.textContent = '0';
      });
    });
  }

  renderTrackerChart();
}

function renderTrackerChart() {
  const chartSvg = document.getElementById('trackerChartSvg');
  if (!chartSvg) return;

  const logs = EcoState.dailyLogs || [];
  
  if (logs.length === 0) {
    chartSvg.innerHTML = `<text x="300" y="90" font-size="14" fill="#64748B" text-anchor="middle" font-family="var(--font-mono)">No tracking data logged yet.</text>`;
    return;
  }

  const valArray = logs.map(l => (l.bags || 0) + (l.bottles || 0) + (l.cups || 0) + (l.packaging || 0));
  const maxVal = valArray.length > 0 ? Math.max(...valArray, 5) : 5;
  
  const width = 600;
  const height = 180;
  const stepX = logs.length > 1 ? width / (logs.length - 1) : width;

  const points = logs.map((log, i) => {
    const total = (log.bags || 0) + (log.bottles || 0) + (log.cups || 0) + (log.packaging || 0);
    const x = logs.length > 1 ? i * stepX : width / 2;
    const y = height - (total / maxVal) * (height - 30) - 20;
    return `${x},${y}`;
  });

  const pointsStr = points.join(' ');
  const areaPoints = logs.length > 1 
    ? `0,${height} ${pointsStr} ${width},${height}` 
    : `${width/2},${height} ${pointsStr} ${width/2},${height}`;

  let circlesAndLabels = '';
  logs.forEach((l, i) => {
    const total = (l.bags || 0) + (l.bottles || 0) + (l.cups || 0) + (l.packaging || 0);
    const x = logs.length > 1 ? i * stepX : width / 2;
    const y = height - (total / maxVal) * (height - 30) - 20;
    const dateLabel = l.date || '';
    
    circlesAndLabels += `
      <circle cx="${x}" cy="${y}" r="4" fill="var(--accent)" stroke="var(--surface)" stroke-width="2" />
      <text x="${x}" y="${y - 10}" font-size="10" font-weight="600" fill="var(--accent)" text-anchor="middle" font-family="var(--font-mono)">${total}</text>
      <text x="${x}" y="${height - 5}" font-size="11" fill="#64748B" text-anchor="middle" font-family="var(--font-mono)">${dateLabel}</text>
    `;
  });

  chartSvg.innerHTML = `
    <defs>
      <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.15"/>
        <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.0"/>
      </linearGradient>
    </defs>
    ${logs.length > 1 ? `<polygon points="${areaPoints}" fill="url(#chartGrad)" />` : ''}
    ${logs.length > 1 ? `<polyline points="${pointsStr}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` : ''}
    ${circlesAndLabels}
  `;
}

// FEATURE 2: Eco-Friendly Alternatives
function initAlternativesFeature() {
  const pledges = document.querySelectorAll('.swap-pledge-btn');
  pledges.forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.classList.contains('pledged')) {
        btn.classList.remove('pledged', 'btn-primary');
        btn.classList.add('btn-secondary');
        btn.innerHTML = `<i class="fa-solid fa-plus"></i> Pledge Swap`;
        showToast('Pledge removed', 'info');
      } else {
        btn.classList.add('pledged', 'btn-primary');
        btn.classList.remove('btn-secondary');
        btn.innerHTML = `<i class="fa-solid fa-check"></i> Swapped (+15 pts)`;
        EcoState.user.points += 15;
        EcoState.user.totalBagsSaved += 10;
        EcoState.saveUser();
        showToast('Eco swap pledged. 15 Eco Points awarded.', 'success');
      }
    });
  });
}

// FEATURE 3: Nearby Refill & Recycling Hubs
function initRefillCentersFeature() {
  const filterBtns = document.querySelectorAll('.hub-filter-btn');
  const hubCards = document.querySelectorAll('.hub-card');

  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const filter = btn.getAttribute('data-filter');
      
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      hubCards.forEach(card => {
        const type = card.getAttribute('data-type');
        if (filter === 'all' || type === filter) {
          card.style.display = 'block';
        } else {
          card.style.display = 'none';
        }
      });
    });
  });
}

// FEATURE 4: Rewards System
function initRewardsFeature() {
  const redeemBtns = document.querySelectorAll('.redeem-reward-btn');
  redeemBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const cost = parseInt(btn.getAttribute('data-cost') || '100', 10);
      const title = btn.getAttribute('data-title') || 'Discount Voucher';

      if (EcoState.user.points < cost) {
        showToast(`Insufficient Eco Points. You need ${cost} pts.`, 'error');
        return;
      }

      EcoState.user.points -= cost;
      EcoState.saveUser();
      
      const code = 'ECO-' + Math.random().toString(36).substr(2, 6).toUpperCase();
      alert(`Voucher Redeemed: ${title}\nCode: ${code}\nPresent this code at partner locations to claim.`);
      showToast(`Redeemed ${title}. Voucher code generated.`, 'success');
    });
  });
}

// FEATURE 5: Community Challenges
function initChallengesFeature() {
  const joinBtns = document.querySelectorAll('.join-challenge-btn');
  joinBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.classList.contains('joined')) {
        showToast('You are already registered for this challenge.', 'info');
      } else {
        btn.classList.add('joined', 'btn-secondary');
        btn.classList.remove('btn-primary');
        btn.innerHTML = `<i class="fa-solid fa-check"></i> Joined`;
        EcoState.user.points += 25;
        EcoState.saveUser();
        showToast('Challenge joined. 25 Eco Points awarded.', 'success');
      }
    });
  });
}

// FEATURE 6: Waste Segregation Guide
function initSegregationFeature() {
  const searchInput = document.getElementById('segregationSearch');
  const resultArea = document.getElementById('segregationResult');

  const database = [
    { name: 'Banana Peel / Food Scraps', category: 'Wet / Organic Waste', bin: 'Green Bin', desc: 'Compostable. Place in green bin for organic recycling.' },
    { name: 'Plastic Water Bottle', category: 'Dry / Recyclable Waste', bin: 'Blue Bin', desc: 'Rinse and crush before placing in the blue recycling bin.' },
    { name: 'Batteries / E-waste', category: 'Hazardous / E-Waste', bin: 'Hazardous Bin', desc: 'Contains toxic components. Deliver to designated e-waste drop points.' },
    { name: 'Cardboard Box / Paper', category: 'Dry Recyclable', bin: 'Blue Bin', desc: 'Ensure dry and flattened before depositing in paper recycling.' },
    { name: 'Glass Container / Jar', category: 'Dry Recyclable', bin: 'Blue Bin', desc: 'Rinse thoroughly. Infinitely recyclable.' }
  ];

  if (searchInput && resultArea) {
    searchInput.addEventListener('input', (e) => {
      const query = e.target.value.toLowerCase().trim();
      if (!query) {
        resultArea.style.display = 'none';
        return;
      }

      const matches = database.filter(item => item.name.toLowerCase().includes(query));
      if (matches.length > 0) {
        resultArea.style.display = 'block';
        resultArea.innerHTML = matches.map(m => `
          <div class="card" style="margin-top: 12px; border-left: 3px solid var(--accent); padding: 14px 18px;">
            <h4 style="font-size: 1rem; margin-bottom: 4px;">${m.name}</h4>
            <div style="font-weight: 500; font-size: 0.8125rem; color: var(--accent); margin-bottom: 4px;">${m.bin} • ${m.category}</div>
            <p style="font-size: 0.8125rem; color: var(--text-muted); margin: 0;">${m.desc}</p>
          </div>
        `).join('');
      } else {
        resultArea.style.display = 'block';
        resultArea.innerHTML = `
          <div class="card" style="margin-top: 12px; border-left: 3px solid var(--warning); padding: 14px 18px;">
            <h4 style="font-size: 1rem; margin-bottom: 4px;">Item not in index</h4>
            <p style="font-size: 0.8125rem; color: var(--text-muted); margin: 0;">If clean, dry, and non-organic, place in the <strong>Blue Recycling Bin</strong>.</p>
          </div>
        `;
      }
    });
  }

  // AI Segregation Assistant
  const aiInput = document.getElementById('aiItemInput');
  const aiAnalyzeBtn = document.getElementById('runAiAnalysisBtn');
  const aiPulse = document.getElementById('aiScanningPulse');
  const aiResult = document.getElementById('aiAnalysisResult');

  window.selectSampleWaste = function(item) {
    if (aiInput) {
      aiInput.value = item;
      runAIAnalysis(item);
    }
  };

  if (aiAnalyzeBtn) {
    aiAnalyzeBtn.addEventListener('click', () => {
      const item = aiInput.value.trim();
      if (!item) {
        showToast('Enter an item description or select a sample item.', 'error');
        return;
      }
      runAIAnalysis(item);
    });
  }

  async function runAIAnalysis(item) {
    if (!aiPulse || !aiResult) return;
    
    aiResult.style.display = 'none';
    aiPulse.style.display = 'block';
    
    setTimeout(async () => {
      const data = await fetchAPI('/api/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({ item })
      });
      
      aiPulse.style.display = 'none';
      
      if (data && data.success && data.analysis) {
        const a = data.analysis;
        aiResult.style.display = 'block';
        
        aiResult.innerHTML = `
          <div class="card" style="border-left: 3px solid var(--accent); padding: var(--space-4); margin-top: var(--space-3);">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-2);">
              <span class="material-stamp">[AI CLASSIFIED // ${a.confidence}% CONFIDENCE]</span>
              <span class="num text-muted" style="font-size: 0.75rem;">${formatDate(a.verifiedAt)}</span>
            </div>
            <h4 style="font-size: 1.125rem; margin-bottom: var(--space-2);">${a.item}</h4>
            <p style="font-size: 0.875rem; color: var(--text-secondary); margin-bottom: var(--space-3);">${a.instructions}</p>
            <div style="display: flex; gap: var(--space-2); flex-wrap: wrap;">
              <span class="badge badge-success"><i class="fa-solid fa-trash-can"></i> ${a.bin}</span>
              <span class="badge badge-secondary"><i class="fa-solid fa-cube"></i> ${a.composition}</span>
            </div>
          </div>
        `;
        
        await logClientAction(`Waste analyzed: ${item}`);
      } else {
        aiResult.style.display = 'block';
        aiResult.innerHTML = `
          <div class="card" style="border-left: 3px solid var(--danger); padding: var(--space-3); margin-top: var(--space-3);">
            <p style="color: var(--danger); font-size: 0.875rem; margin: 0;">Analysis unavailable. Verify session connectivity.</p>
          </div>
        `;
      }
    }, 600);
  }
}

// FEATURE 7: Report Plastic Pollution
function initPollutionReportFeature() {
  const form = document.getElementById('pollutionReportForm');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = document.getElementById('reportTitle').value;
      const location = document.getElementById('reportLocation').value;
      const severity = document.getElementById('reportSeverity').value;

      const newReport = {
        id: Date.now(),
        title,
        location,
        severity,
        status: 'In Review',
        date: 'Just now',
        img: 'https://images.unsplash.com/photo-1621451537084-482c73073a0f?auto=format&fit=crop&q=80&w=400'
      };

      EcoState.reports.unshift(newReport);
      EcoState.saveReports();

      EcoState.user.points += 50;
      EcoState.saveUser();

      showToast('Pollution report submitted. 50 Eco Points awarded.', 'success');
      form.reset();
      renderReportsList();
    });
  }

  renderReportsList();
}

function renderReportsList() {
  const container = document.getElementById('reportsListContainer');
  if (!container) return;

  container.innerHTML = EcoState.reports.map(r => `
    <div class="card" style="display: flex; gap: var(--space-4); align-items: center; margin-bottom: var(--space-3); padding: var(--space-3);">
      <img src="${r.img}" style="width: 64px; height: 64px; object-fit: cover; border-radius: var(--radius-sm);" alt="Pollution record">
      <div style="flex: 1;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <h4 style="font-size: 0.9375rem;">${r.title}</h4>
          <span class="badge ${r.status === 'Cleaned' ? 'badge-success' : 'badge-warning'}">${r.status}</span>
        </div>
        <div style="font-size: 0.8125rem; color: var(--text-muted); margin-top: 2px;">
          <i class="fa-solid fa-location-dot"></i> ${r.location} • ${r.date}
        </div>
      </div>
    </div>
  `).join('');
}

// FEATURE 8: Learning Hub & Quizzes
function initLearningHubFeature() {
  const quizOptions = document.querySelectorAll('.quiz-option');
  quizOptions.forEach(opt => {
    opt.addEventListener('click', () => {
      const isCorrect = opt.getAttribute('data-correct') === 'true';
      const parent = opt.closest('.quiz-card');
      
      parent.querySelectorAll('.quiz-option').forEach(o => {
        o.disabled = true;
        if (o.getAttribute('data-correct') === 'true') {
          o.classList.add('correct');
        }
      });

      if (isCorrect) {
        opt.classList.add('correct');
        EcoState.user.points += 30;
        EcoState.saveUser();
        showToast('Correct answer. 30 Eco Points awarded.', 'success');
      } else {
        opt.classList.add('wrong');
        showToast('Incorrect. Check the waste guide and try again.', 'info');
      }
    });
  });
}
