/**
 * EcoPlastic — Route Protection & Auth Guard Subsystem
 * 
 * Enforces page access rules, role-based page routing, session persistence checks,
 * profile completion verification (username gating), pending partner/business application banners,
 * and offline status indicators.
 */

import { onAuthStateChanged, signOut } from '/js/auth-service.js';

// Route configuration
const PUBLIC_AUTH_PAGES = ['/login.html', '/signup.html'];
const ADMIN_ONLY_PAGES = ['/admin.html'];
const PROTECTED_PAGES = [
  '/dashboard.html',
  '/deposit.html',
  '/pickup.html',
  '/rewards.html',
  '/profile.html',
  '/admin.html',
  '/partner.html',
  '/business.html'
];

/**
 * Initialize Route Protection and UI state
 */
export function initAuthGuard() {
  const currentPath = window.location.pathname.toLowerCase();
  
  // 1. Offline connectivity listener
  setupOfflineBanner();

  // 2. Auth state observer
  onAuthStateChanged((user, profile) => {
    handleRouteAccess(currentPath, user, profile);
    updateHeaderAuthUI(user, profile);
  });
}

/**
 * Evaluates route access rules
 */
function handleRouteAccess(currentPath, user, profile) {
  // If actively logging out, suppress automated route redirection
  if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('ecoplastic_logging_out') === 'true') {
    return;
  }

  const isAuthPage = PUBLIC_AUTH_PAGES.some(p => currentPath.endsWith(p));
  const isProtectedPage = PROTECTED_PAGES.some(p => currentPath.endsWith(p));
  const isAdminPage = ADMIN_ONLY_PAGES.some(p => currentPath.endsWith(p));
  const isCompleteProfilePage = currentPath.endsWith('/complete-profile.html');

  // Case 1: On /complete-profile.html
  if (isCompleteProfilePage) {
    // Unauthenticated visitors must log in first
    if (!user) {
      window.location.replace('/login.html');
      return;
    }
    // Authenticated users who ALREADY have a username should go to their role dashboard
    const hasUsername = Boolean(profile && profile.username && profile.username.trim().length > 0);
    if (hasUsername) {
      const role = profile ? profile.role : 'resident';
      window.location.replace(getRedirectForRole(role));
      return;
    }
    // Authenticated user lacking username: allowed to stay and complete profile setup
    return;
  }

  // Case 2: Authenticated user lacking a unique username -> must complete profile
  if (user) {
    const hasUsername = Boolean(profile && profile.username && profile.username.trim().length > 0);
    if (!hasUsername) {
      if (isProtectedPage || isAuthPage) {
        window.location.replace('/complete-profile.html');
        return;
      }
    }
  }

  // Case 3: On login/signup but already authenticated
  if (isAuthPage && user) {
    const hasUsername = Boolean(profile && profile.username && profile.username.trim().length > 0);
    if (!hasUsername) {
      window.location.replace('/complete-profile.html');
      return;
    }
    const role = profile ? profile.role : 'resident';
    const redirectUrl = getRedirectForRole(role);
    if (!currentPath.endsWith(redirectUrl)) {
      window.location.replace(redirectUrl);
    }
    return;
  }

  // Case 4: On protected page but unauthenticated -> redirect to login
  if (isProtectedPage && !user) {
    const target = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.replace(`/login.html?redirect=${target}`);
    return;
  }

  // Case 5: On admin page but role is not admin -> redirect to resident dashboard
  if (isAdminPage && user) {
    const role = profile ? profile.role : 'resident';
    if (role !== 'admin') {
      console.warn('[AuthGuard] Access denied to admin portal. Role is:', role);
      window.location.replace('/dashboard.html?error=unauthorized_admin');
      return;
    }
  }

  // Case 6: If user has a pending partner/business application -> show pending banner
  if (user && profile && profile.approvalStatus === 'pending') {
    renderPendingApprovalBanner(profile.requestedRole);
  }
}

/**
 * Get target dashboard URL for role
 */
export function getRedirectForRole(role) {
  switch (role) {
    case 'admin': return '/admin.html';
    case 'partner': return '/partner.html';
    case 'business': return '/business.html';
    default: return '/dashboard.html';
  }
}

/**
 * Displays Glisse liquid glass pending approval banner
 */
function renderPendingApprovalBanner(requestedRole) {
  if (document.getElementById('pending-approval-banner')) return;

  const roleLabels = {
    partner: 'Depot Collection Partner',
    business: 'Corporate Sponsor'
  };
  const label = roleLabels[requestedRole] || requestedRole;

  const banner = document.createElement('div');
  banner.id = 'pending-approval-banner';
  banner.style.cssText = `
    background: linear-gradient(135deg, rgba(245, 158, 11, 0.18) 0%, rgba(217, 119, 6, 0.12) 100%);
    border: 1px solid rgba(245, 158, 11, 0.4);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.15);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    color: #FBBF24;
    padding: 10px 18px;
    border-radius: 14px;
    font-size: 13px;
    margin: 16px auto;
    max-width: 960px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  `;
  banner.innerHTML = `
    <div style="display: flex; align-items: center; gap: 10px;">
      <i class="fa-solid fa-hourglass-half" style="font-size: 16px;"></i>
      <span><strong>Application Under Review:</strong> Your application for <strong>${label}</strong> is pending review by the depot administrator. You currently have full resident access.</span>
    </div>
    <button onclick="this.parentElement.remove()" style="background: transparent; border: none; color: #FBBF24; cursor: pointer; padding: 4px; font-size: 14px;">
      <i class="fa-solid fa-xmark"></i>
    </button>
  `;

  const container = document.querySelector('.main-wrapper') || document.body;
  container.prepend(banner);
}

/**
 * Native offline banner management
 */
function setupOfflineBanner() {
  const updateOnlineStatus = () => {
    let pill = document.getElementById('network-offline-pill');
    if (!navigator.onLine) {
      if (!pill) {
        pill = document.createElement('div');
        pill.id = 'network-offline-pill';
        pill.style.cssText = `
          position: fixed;
          bottom: 20px;
          right: 20px;
          z-index: 99999;
          background: rgba(239, 68, 68, 0.85);
          color: #FFFFFF;
          padding: 8px 16px;
          border-radius: 9999px;
          font-size: 12.5px;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 8px;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: 1px solid rgba(255, 255, 255, 0.2);
          animation: fadeInTab 0.3s ease;
        `;
        pill.innerHTML = `<i class="fa-solid fa-wifi-slash"></i> <span>Offline — Reconnecting...</span>`;
        document.body.appendChild(pill);
      }
    } else {
      if (pill) pill.remove();
    }
  };

  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);
  updateOnlineStatus();
}

/**
 * Update header user navigation and logout button
 */
function updateHeaderAuthUI(user, profile) {
  const headerRight = document.querySelector('.navbar .navbar-right') || document.querySelector('.navbar .nav-right');
  if (!headerRight) return;

  let authContainer = document.getElementById('header-auth-status');
  if (!authContainer) {
    authContainer = document.createElement('div');
    authContainer.id = 'header-auth-status';
    authContainer.style.cssText = `
      display: inline-flex;
      align-items: center;
      gap: 10px;
      margin-left: 12px;
    `;
    headerRight.appendChild(authContainer);
  }

  if (user) {
    const handle = profile?.username ? `@${profile.username}` : (profile?.displayName || user.displayName || user.email.split('@')[0]);
    const roleBadge = profile?.role === 'admin' ? '<span class="badge badge-success" style="font-size: 10px; margin-left: 4px;">ADMIN</span>' : '';
    authContainer.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        <span style="font-size: 12.5px; font-weight: 500; color: rgba(255, 255, 255, 0.85);">${handle}${roleBadge}</span>
        <button id="btn-header-logout" class="btn btn-secondary lg-button" style="padding: 4px 10px; font-size: 11px; height: 28px; border-radius: 9999px;">
          <i class="fa-solid fa-arrow-right-from-bracket"></i>
          <span>Log Out</span>
        </button>
      </div>
    `;

    const logoutBtn = document.getElementById('btn-header-logout');
    if (logoutBtn) {
      logoutBtn.onclick = async (e) => {
        e.preventDefault();
        logoutBtn.disabled = true;
        if (typeof window.logout === 'function') {
          await window.logout();
        } else {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem('ecoplastic_logging_out', 'true');
          }
          try {
            await signOut();
          } catch (err) {
            console.warn('[AuthGuard] signOut error:', err);
          } finally {
            if (typeof sessionStorage !== 'undefined') {
              sessionStorage.removeItem('ecoplastic_logging_out');
            }
            window.location.replace('/login.html');
          }
        }
      };
    }
  } else {
    // If on public page and unauthenticated
    if (!window.location.pathname.endsWith('login.html') && !window.location.pathname.endsWith('signup.html') && !window.location.pathname.endsWith('complete-profile.html')) {
      authContainer.innerHTML = `
        <a href="/login.html" class="btn btn-primary lg-button" style="padding: 5px 14px; font-size: 12px; height: 30px; border-radius: 9999px; text-decoration: none;">
          <i class="fa-solid fa-lock"></i>
          <span>Log In</span>
        </a>
      `;
    } else {
      authContainer.innerHTML = '';
    }
  }
}

// Auto-run on page load
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAuthGuard);
  } else {
    initAuthGuard();
  }
}

export default initAuthGuard;
