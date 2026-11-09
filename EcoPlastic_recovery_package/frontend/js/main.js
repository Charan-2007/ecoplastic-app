// EcoPlastic Master Application Logic

// API & Authentication Helpers
const getApiBaseUrl = () => {
  const savedUrl = localStorage.getItem('ecoplastic_api_url');
  if (savedUrl) return savedUrl;
  
  if (window.location.protocol === 'file:' || window.location.hostname === '') {
    return 'http://10.0.2.2:3001'; // Default Android Emulator forwarding address
  }
  return ''; // Relative path for standard web environments
};

async function fetchAPI(endpoint, options = {}) {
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
    
    const data = await response.json();
    if (!response.ok) {
      showToast(data.message || 'API request failed', 'error');
      return data;
    }
    return data;
  } catch (error) {
    console.error('API Error:', error);
    showToast('Cannot connect to server. Running in offline/demo mode.', 'info');
    return null;
  }
}

async function checkAuth(allowedRoles = []) {
  const data = await fetchAPI('/api/auth/me');
  
  if (data && data.success && data.user) {
    const user = data.user;
    localStorage.setItem('ecoplastic_user', JSON.stringify(user));
    
    // Update local state to sync with database
    EcoState.user.points = user.residentProfile ? user.residentProfile.points : user.points || 0;
    EcoState.user.co2ReducedKg = user.residentProfile ? user.residentProfile.co2ReducedKg : 0;
    EcoState.user.name = user.name;
    EcoState.user.role = user.role;
    EcoState.saveUser();
    
    if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      showToast('Access denied for your role. Redirecting...', 'error');
      setTimeout(() => {
        if (user.role === 'admin') window.location.href = '/admin.html';
        else if (user.role === 'partner') window.location.href = '/partner.html';
        else if (user.role === 'business') window.location.href = '/business.html';
        else window.location.href = '/dashboard.html';
      }, 1000);
      return null;
    }
    return user;
  } else {
    // Check if current page is public
    const publicPages = ['/login.html', '/signup.html', '/about.html', '/centers.html', '/index.html', '/'];
    const path = window.location.pathname;
    const isPublic = publicPages.some(p => path === p || path.endsWith(p));
    
    if (!isPublic) {
      localStorage.removeItem('ecoplastic_user');
      window.location.href = '/login.html';
      return null;
    }
    return null;
  }
}

async function logClientAction(action) {
  // 1. Save locally in activity history
  const localHistory = JSON.parse(localStorage.getItem('ecoplastic_activity_history')) || [];
  const log = { action, timestamp: new Date().toISOString() };
  localHistory.unshift(log);
  localStorage.setItem('ecoplastic_activity_history', JSON.stringify(localHistory.slice(0, 50)));
  
  // 2. Post to backend if logged in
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
      { name: 'Admin Console', url: '/admin.html', icon: 'fa-lock' },
      { name: 'Centers', url: '/centers.html', icon: 'fa-map-location-dot' },
      { name: 'Profile', url: '/profile.html', icon: 'fa-user' }
    ];
  } else if (role === 'partner') {
    return [
      { name: 'Partner Console', url: '/partner.html', icon: 'fa-handshake' },
      { name: 'Centers', url: '/centers.html', icon: 'fa-map-location-dot' },
      { name: 'Profile', url: '/profile.html', icon: 'fa-user' }
    ];
  } else if (role === 'business') {
    return [
      { name: 'Sponsor Console', url: '/business.html', icon: 'fa-store' },
      { name: 'Profile', url: '/profile.html', icon: 'fa-user' }
    ];
  } else if (role === 'resident') {
    return [
      { name: 'Dashboard', url: '/dashboard.html', icon: 'fa-chart-pie' },
      { name: 'Centers', url: '/centers.html', icon: 'fa-map-location-dot' },
      { name: 'Deposit', url: '/deposit.html', icon: 'fa-plus-circle' },
      { name: 'Rewards', url: '/rewards.html', icon: 'fa-gift' },
      { name: 'Pickup', url: '/pickup.html', icon: 'fa-truck-ramp-box' },
      { name: 'Events', url: '/events.html', icon: 'fa-calendar-days' },
      { name: 'Profile', url: '/profile.html', icon: 'fa-user' }
    ];
  } else {
    return [
      { name: 'Home', url: '/index.html', icon: 'fa-home' },
      { name: 'Centers', url: '/centers.html', icon: 'fa-map-location-dot' },
      { name: 'About Us', url: '/about.html', icon: 'fa-info-circle' },
      { name: 'Log In', url: '/login.html', icon: 'fa-sign-in-alt' }
    ];
  }
};

function injectNavigation() {
  const header = document.getElementById('main-header');
  const mobileNav = document.getElementById('mobile-nav');
  
  const user = JSON.parse(localStorage.getItem('ecoplastic_user'));
  const role = user ? user.role : 'guest';
  const links = getNavLinks(role);
  const currentPath = window.location.pathname;

  if (header) {
    let linksHtml = '';
    links.forEach(l => {
      if (l.url === '/login.html' && role !== 'guest') return;
      const activeClass = (currentPath === l.url || currentPath.endsWith(l.url)) ? 'active' : '';
      linksHtml += `<a href="${l.url}" class="nav-link ${activeClass}"><i class="fa-solid ${l.icon}"></i> ${l.name}</a>`;
    });

    header.innerHTML = `
      <nav class="navbar">
        <div class="brand-logo" onclick="window.location.href='/index.html'" style="cursor:pointer">
          <i class="fa-solid fa-leaf"></i>
          <span>EcoPlastic</span>
        </div>
        
        <div class="nav-links">
          ${linksHtml}
        </div>

        <div class="nav-actions">
          <a href="/apk-generator.html" class="btn btn-primary" style="padding: 6px 14px; font-size: 0.85rem;" title="Download Android APK">
            <i class="fa-solid fa-mobile-screen-button"></i> Get APK
          </a>
          
          <div class="user-points-pill" id="header-user-points" style="display: ${user && user.role === 'resident' ? 'flex' : 'none'}">
            <i class="fa-solid fa-coins"></i>
            <span>${user && user.residentProfile ? user.residentProfile.points : 0} pts</span>
          </div>

          <button class="theme-toggle" id="themeToggleBtn" title="Toggle Light/Dark Theme">
            <i class="fa-solid fa-moon"></i>
          </button>

          <div class="user-badge" id="header-user-badge" style="display: ${user ? 'flex' : 'none'}" onclick="window.location.href='/profile.html'">
            <div class="user-badge-avatar">${user ? user.name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2) : 'EW'}</div>
            <span style="font-weight: 600; font-size: 0.9rem;" id="header-username-val">${user ? user.name : 'Eco Warrior'}</span>
          </div>
          
          <a href="/login.html" class="btn btn-secondary" id="header-login-btn" style="padding: 6px 14px; font-size: 0.85rem; display: ${!user ? 'inline-flex' : 'none'}">
            Log In
          </a>
        </div>
      </nav>
    `;
    
    // Wire up theme toggle in newly injected header
    const toggle = header.querySelector('#themeToggleBtn');
    if (toggle) {
      toggle.addEventListener('click', () => {
        document.body.classList.toggle('dark-theme');
        const isDark = document.body.classList.contains('dark-theme');
        localStorage.setItem('ecoplastic_theme', isDark ? 'dark' : 'light');
        showToast(isDark ? '🌙 Switched to Dark Mode' : '☀️ Switched to Light Mode', 'info');
        logClientAction(`Toggled display theme to ${isDark ? 'dark' : 'light'} mode`);
      });
    }
  }

  if (mobileNav) {
    let mobileHtml = '';
    // Limit to max 5 items on mobile bottom nav
    const mobileLinks = links.slice(0, 5);
    mobileLinks.forEach(l => {
      const activeClass = (currentPath === l.url || currentPath.endsWith(l.url)) ? 'active' : '';
      mobileHtml += `
        <a href="${l.url}" class="mobile-nav-item ${activeClass}">
          <i class="fa-solid ${l.icon}"></i>
          <span>${l.name.split(' ')[0]}</span>
        </a>
      `;
    });
    mobileNav.innerHTML = mobileHtml;
  }
}

// Local State & Persistence
const EcoState = {
  user: JSON.parse(localStorage.getItem('ecoplastic_user')) || {
    name: 'Eco Warrior',
    role: 'resident', // resident, student, household, shopkeeper, vendor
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
  // Setup theme
  initTheme();
  
  // Inject navigations first
  injectNavigation();
  
  // Verify authentication profile
  const authUser = await checkAuth();
  if (authUser) {
    injectNavigation(); // Re-inject with actual user details if logged in
  }
  
  // Log page visit
  await logClientAction(`Visited page: ${document.title}`);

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
    navigator.serviceWorker.register('/sw.js').catch(err => console.log('SW registration skipped', err));
  }
});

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
      showToast(activeDark ? '🌙 Switched to Dark Mode' : '☀️ Switched to Light Mode', 'info');
      logClientAction(`Toggled display theme to ${activeDark ? 'dark' : 'light'} mode`);
    });
  }
}

// Toast Notifications
function showToast(message, type = 'success') {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  const icon = type === 'success' ? 'fa-circle-check' : type === 'error' ? 'fa-triangle-exclamation' : 'fa-circle-info';
  toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${message}</span>`;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    setTimeout(() => toast.remove(), 400);
  }, 3500);
}

// Tab Switching Mechanism with Gooey Liquid Morph Effect
function initTabNavigation() {
  const container = document.getElementById('featureTabsContainer');
  const mainBubble = document.getElementById('gooeyBubbleMain');
  const targetBubble = document.getElementById('gooeyBubbleTarget');
  const bridge = document.getElementById('gooeyBubbleBridge');
  
  if (!container || !mainBubble) return;
  
  const tabBtns = container.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  // Helper to position liquid bubble relative to container
  function getRelativeCoords(btn) {
    const cRect = container.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    return {
      left: bRect.left - cRect.left,
      top: bRect.top - cRect.top,
      width: bRect.width,
      height: bRect.height,
      centerX: (bRect.left - cRect.left) + bRect.width / 2,
      centerY: (bRect.top - cRect.top) + bRect.height / 2
    };
  }

  function setBubbleStyle(el, coords) {
    el.style.left = `${coords.left}px`;
    el.style.top = `${coords.top}px`;
    el.style.width = `${coords.width}px`;
    el.style.height = `${coords.height}px`;
  }

  // Initial setup for active tab
  let activeBtn = document.querySelector('.tab-btn.active') || tabBtns[0];
  if (activeBtn) {
    setBubbleStyle(mainBubble, getRelativeCoords(activeBtn));
  }

  window.addEventListener('resize', () => {
    const currentActive = document.querySelector('.tab-btn.active');
    if (currentActive) {
      setBubbleStyle(mainBubble, getRelativeCoords(currentActive));
    }
  });

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const currentActive = document.querySelector('.tab-btn.active');
      if (currentActive === btn) return;

      const targetTab = btn.getAttribute('data-tab');
      const sourceCoords = getRelativeCoords(currentActive || btn);
      const targetCoords = getRelativeCoords(btn);

      // Liquid Lava Lamp Stretch Physics Calculation
      const deltaX = targetCoords.centerX - sourceCoords.centerX;
      const deltaY = targetCoords.centerY - sourceCoords.centerY;
      const distance = Math.hypot(deltaX, deltaY);
      const angle = Math.atan2(deltaY, deltaX) * (180 / Math.PI);

      // Position target bubble & liquid bridge neck
      setBubbleStyle(targetBubble, targetCoords);
      targetBubble.style.opacity = '1';
      targetBubble.style.transform = 'scale(0.85)';

      const bridgeWidth = distance;
      const bridgeHeight = Math.min(sourceCoords.height, targetCoords.height) * 0.72;
      const bridgeLeft = sourceCoords.centerX;
      const bridgeTop = sourceCoords.centerY - bridgeHeight / 2;

      bridge.style.left = `${bridgeLeft}px`;
      bridge.style.top = `${bridgeTop}px`;
      bridge.style.width = `${bridgeWidth}px`;
      bridge.style.height = `${bridgeHeight}px`;
      bridge.style.transformOrigin = '0% 50%';
      bridge.style.transform = `rotate(${angle}deg) scaleY(0.9)`;
      bridge.style.opacity = '1';

      mainBubble.style.transform = `scale(0.85)`;

      // Step B: Stretch, Snap & Merge Liquid Drops into Target
      setTimeout(() => {
        setBubbleStyle(mainBubble, targetCoords);
        mainBubble.style.transform = 'scale(1.06)';
        targetBubble.style.transform = 'scale(1)';
        bridge.style.opacity = '0';
      }, 160);

      // Step C: Final Settle & Tab Visibility Switch
      setTimeout(() => {
        mainBubble.style.transform = 'scale(1)';
        targetBubble.style.opacity = '0';
        
        tabBtns.forEach(b => b.classList.remove('active'));
        tabContents.forEach(c => c.classList.remove('active'));

        btn.classList.add('active');
        const targetEl = document.getElementById(`tab-${targetTab}`);
        if (targetEl) {
          targetEl.classList.add('active');
          if (targetTab === 'tracker') renderTrackerChart();
        }
      }, 320);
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
        showToast('🎉 Zero plastic logged today! Outstanding effort!', 'success');
        EcoState.user.points += 20;
        EcoState.user.co2ReducedKg = parseFloat((EcoState.user.co2ReducedKg + 0.5).toFixed(1));
      } else {
        showToast(`Logged ${totalItems} plastic items. Keep aiming for zero!`, 'info');
        EcoState.user.points += 5;
      }
      
      // Push to daily logs
      const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const today = days[new Date().getDay()];
      EcoState.dailyLogs.push({ date: today, ...itemCounters });
      if (EcoState.dailyLogs.length > 7) EcoState.dailyLogs.shift();

      EcoState.saveLogs();
      EcoState.saveUser();
      renderTrackerChart();
      
      // Reset counters UI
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
    chartSvg.innerHTML = `<text x="300" y="90" font-size="16" fill="#64748B" text-anchor="middle">No tracking data logged yet. Add logs below!</text>`;
    return;
  }

  // Safely calculate max value, ensuring it is at least 5 to prevent division by zero
  const valArray = logs.map(l => (l.bags || 0) + (l.bottles || 0) + (l.cups || 0) + (l.packaging || 0));
  const maxVal = valArray.length > 0 ? Math.max(...valArray, 5) : 5;
  
  const width = 600;
  const height = 180;
  
  // Safe stepX calculation
  const stepX = logs.length > 1 ? width / (logs.length - 1) : width;

  const points = logs.map((log, i) => {
    const total = (log.bags || 0) + (log.bottles || 0) + (log.cups || 0) + (log.packaging || 0);
    const x = logs.length > 1 ? i * stepX : width / 2; // center the single point
    const y = height - (total / maxVal) * (height - 30) - 20;
    return `${x},${y}`;
  });

  const pointsStr = points.join(' ');
  
  // Safe polygon/area calculation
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
      <circle cx="${x}" cy="${y}" r="6" fill="#10B981" stroke="#FFFFFF" stroke-width="3" />
      <text x="${x}" y="${y - 12}" font-size="10" font-weight="bold" fill="#10B981" text-anchor="middle">${total}</text>
      <text x="${x}" y="${height - 5}" font-size="12" fill="#64748B" text-anchor="middle">${dateLabel}</text>
    `;
  });

  chartSvg.innerHTML = `
    <defs>
      <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#10B981" stop-opacity="0.4"/>
        <stop offset="100%" stop-color="#10B981" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${logs.length > 1 ? `<polygon points="${areaPoints}" fill="url(#chartGrad)" />` : ''}
    ${logs.length > 1 ? `<polyline points="${pointsStr}" class="chart-line" />` : ''}
    ${circlesAndLabels}
  `;
}

// FEATURE 2: Eco-Friendly Alternatives
function initAlternativesFeature() {
  const pledges = document.querySelectorAll('.swap-pledge-btn');
  pledges.forEach(btn => {
    btn.addEventListener('click', () => {
      const altId = btn.getAttribute('data-id');
      if (btn.classList.contains('pledged')) {
        btn.classList.remove('pledged', 'btn-primary');
        btn.classList.add('btn-secondary');
        btn.innerHTML = `<i class="fa-solid fa-plus"></i> Pledge Swap`;
        showToast('Pledge removed', 'info');
      } else {
        btn.classList.add('pledged', 'btn-primary');
        btn.classList.remove('btn-secondary');
        btn.innerHTML = `<i class="fa-solid fa-check"></i> Swapped! (+15 Pts)`;
        EcoState.user.points += 15;
        EcoState.user.totalBagsSaved += 10;
        EcoState.saveUser();
        showToast('🌟 You pledged an eco swap! +15 Eco Points awarded!', 'success');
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
        showToast(`Insufficient Eco Points! You need ${cost} pts.`, 'error');
        return;
      }

      EcoState.user.points -= cost;
      EcoState.saveUser();
      
      const code = 'ECO-' + Math.random().toString(36).substr(2, 6).toUpperCase();
      alert(`🎉 Congratulations!\n\nYou redeemed: ${title}\nYour Discount Coupon Code: ${code}\n\nShow this code at partner stores to get your discount!`);
      showToast(`Redeemed ${title}! Coupon code generated.`, 'success');
    });
  });
}

// FEATURE 5: Community Challenges & Leaderboards
function initChallengesFeature() {
  const joinBtns = document.querySelectorAll('.join-challenge-btn');
  joinBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.getAttribute('data-cid');
      if (btn.classList.contains('joined')) {
        showToast('You are already participating in this challenge!', 'info');
      } else {
        btn.classList.add('joined', 'btn-secondary');
        btn.classList.remove('btn-primary');
        btn.innerHTML = `<i class="fa-solid fa-user-check"></i> Challenge Joined`;
        EcoState.user.points += 25;
        EcoState.saveUser();
        showToast('🎯 Challenge Joined! +25 Eco Points awarded!', 'success');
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
    { name: 'Plastic Water Bottle', category: 'Dry / Recyclable Waste', bin: 'Blue Bin', desc: 'Rinse and crush before throwing in the blue recycling bin.' },
    { name: 'Batteries / E-waste', category: 'Hazardous / E-Waste', bin: 'Black/Red Bin', desc: 'Contains toxic chemicals. Hand over to specialized e-waste collection center.' },
    { name: 'Cardboard Box / Paper', category: 'Dry Recyclable', bin: 'Blue Bin', desc: 'Ensure dry and flattened before depositing in paper recycling.' },
    { name: 'Glass Container / Jar', category: 'Dry Recyclable', bin: 'Blue Bin', desc: 'Rinse thoroughly. Recyclable infinitely!' }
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
          <div class="glass-card" style="margin-top: 12px; border-left: 5px solid var(--primary);">
            <h4 style="font-size: 1.1rem; margin-bottom: 4px;">${m.name}</h4>
            <div style="font-weight: 700; color: var(--primary); margin-bottom: 6px;">Recommended: ${m.bin} (${m.category})</div>
            <p style="font-size: 0.9rem; color: var(--text-muted);">${m.desc}</p>
          </div>
        `).join('');
      } else {
        resultArea.style.display = 'block';
        resultArea.innerHTML = `
          <div class="glass-card" style="margin-top: 12px; border-left: 5px solid var(--accent);">
            <h4>Item not in quick index</h4>
            <p style="font-size: 0.9rem; color: var(--text-muted);">Rule of thumb: If it's clean and non-organic plastic/paper/glass, use the <strong>Blue Recycling Bin</strong>!</p>
          </div>
        `;
      }
    });
  }

  // AI Segregation Assistant Handlers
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
        showToast('Please type an item or select a sample above.', 'error');
        return;
      }
      runAIAnalysis(item);
    });
  }

  async function runAIAnalysis(item) {
    if (!aiPulse || !aiResult) return;
    
    aiResult.style.display = 'none';
    aiPulse.style.display = 'block';
    
    // Simulate high-tech scanning delay (800ms)
    setTimeout(async () => {
      const data = await fetchAPI('/api/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({ item })
      });
      
      aiPulse.style.display = 'none';
      
      if (data && data.success && data.analysis) {
        const a = data.analysis;
        aiResult.style.display = 'block';
        
        let borderCol = 'var(--primary)';
        if (a.bin.includes('Blue')) borderCol = '#10B981';
        else if (a.bin.includes('Green')) borderCol = '#06B6D4';
        else if (a.bin.includes('Red') || a.bin.includes('Black/Red')) borderCol = '#EF4444';
        else if (a.bin.includes('Black')) borderCol = '#64748B';
        
        aiResult.innerHTML = `
          <div class="glass-card" style="border-left: 6px solid ${borderCol}; padding: 20px; background: rgba(16, 185, 129, 0.02); margin-top: 15px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;" class="flex-mobile-column">
              <div>
                <span style="font-size: 0.72rem; letter-spacing: 1px; color: var(--primary); font-weight: 700; text-transform: uppercase;"><i class="fa-solid fa-square-check"></i> Verified AI Directive</span>
                <h4 style="font-size: 1.25rem; margin-top: 3px; margin-bottom: 0;">${a.item}</h4>
              </div>
              <div style="font-weight: 800; font-size: 0.85rem; color: var(--text-secondary); background: var(--bg-secondary); padding: 4px 10px; border-radius: var(--radius-sm);">
                Confidence: <span style="color: var(--primary);">${a.confidence}%</span>
              </div>
            </div>
            
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 16px;" class="grid-4">
              <div style="padding: 10px; background: var(--bg-secondary); border-radius: var(--radius-sm);">
                <span class="text-muted" style="font-size: 0.75rem; display: block; margin-bottom: 2px;">DISPOSAL BIN</span>
                <strong style="font-size: 1.05rem; color: ${borderCol};"><i class="fa-solid fa-trash-can"></i> ${a.bin}</strong>
              </div>
              <div style="padding: 10px; background: var(--bg-secondary); border-radius: var(--radius-sm);">
                <span class="text-muted" style="font-size: 0.75rem; display: block; margin-bottom: 2px;">MATERIAL COMPOSITION</span>
                <strong style="font-size: 1.05rem; color: var(--text-primary);"><i class="fa-solid fa-dna"></i> ${a.composition}</strong>
              </div>
            </div>
            
            <div style="margin-bottom: 12px;">
              <span class="text-muted" style="font-size: 0.75rem; display: block; margin-bottom: 2px;">VERIFIED HANDLING DIRECTIONS</span>
              <p style="font-size: 0.88rem; line-height: 1.5; color: var(--text-secondary);">${a.instructions}</p>
            </div>
            
            <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--glass-border); padding-top: 12px; font-size: 0.75rem; color: var(--text-muted);" class="flex-mobile-column">
              <span>Validated by: <strong>${a.verifier}</strong></span>
              <span>Timestamp: ${new Date(a.verifiedAt).toLocaleTimeString()}</span>
            </div>
          </div>
        `;
        
        await logClientAction(`Analyzed waste item: "${item}" using AI`);
      } else {
        aiResult.style.display = 'block';
        aiResult.innerHTML = `
          <div class="glass-card" style="border-left: 5px solid var(--danger); padding: 16px; margin-top: 15px;">
            <p style="color: var(--danger); font-weight: 700; margin-bottom: 0;">AI analysis failed. Please verify that you are logged in to connect to the AI service.</p>
          </div>
        `;
      }
    }, 800);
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

      showToast('🚨 Pollution Report Submitted! +50 Eco Points awarded!', 'success');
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
    <div class="glass-card" style="display: flex; gap: 16px; align-items: center; margin-bottom: 14px;">
      <img src="${r.img}" style="width: 80px; height: 80px; object-fit: cover; border-radius: var(--radius-sm);" alt="Pollution">
      <div style="flex: 1;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <h4 style="font-size: 1.05rem;">${r.title}</h4>
          <span style="font-size: 0.75rem; padding: 3px 10px; border-radius: var(--radius-full); background: ${r.status === 'Cleaned' ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)'}; color: ${r.status === 'Cleaned' ? 'var(--primary)' : 'var(--accent)'}; font-weight: 700;">${r.status}</span>
        </div>
        <div style="font-size: 0.85rem; color: var(--text-muted); margin-top: 4px;"><i class="fa-solid fa-location-dot"></i> ${r.location} • ${r.date}</div>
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
        showToast('🎯 Spot on! Correct Answer! +30 Eco Points!', 'success');
      } else {
        opt.classList.add('wrong');
        showToast('Not quite right. Review the tip above and try next time!', 'info');
      }
    });
  });
}
