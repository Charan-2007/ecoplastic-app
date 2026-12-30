// EcoPlastic — Firestore-Driven In-App APK Update Checker (Spark $0 Tier)
// Checks for application updates from Firestore (app_config/android) and prompts users
// with a sleek Apple iOS 26 Liquid Glass modal overlay.

import { db, doc, getDoc } from '/js/services/firestore-db.js';

export const CURRENT_APP_VERSION = '1.0.0';
const DEFAULT_APK_URL = 'https://github.com/Charan-2007/ecoplastic-app/releases/latest';
const DISMISS_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours dismissal suppression

/**
 * Safely resolves the active app version from Capacitor native runtime or default.
 * @returns {Promise<string>}
 */
export async function getCurrentAppVersion() {
  try {
    if (typeof window !== 'undefined' && window.Capacitor?.Plugins?.App?.getInfo) {
      const info = await window.Capacitor.Plugins.App.getInfo();
      if (info && info.version) {
        return String(info.version).trim();
      }
    }
  } catch (err) {
    console.warn('[AppUpdater] Failed to read native version, using default:', err);
  }
  return CURRENT_APP_VERSION;
}

/**
 * Native plugin getter with safe fallback.
 */
export async function getNativeAppPlugin() {
  if (typeof window !== 'undefined' && window.Capacitor?.Plugins?.App) {
    return window.Capacitor.Plugins.App;
  }
  return {
    getInfo: async () => ({
      version: CURRENT_APP_VERSION,
      build: '1',
      id: 'org.ecoplastic.app',
      name: 'EcoPlastic'
    })
  };
}

/**
 * Semantic version comparator.
 * @param {string} v1
 * @param {string} v2
 * @returns {number} 1 if v1 > v2, -1 if v1 < v2, 0 if v1 === v2
 */
export function compareVersions(v1, v2) {
  if (!v1 && !v2) return 0;
  if (!v1) return -1;
  if (!v2) return 1;

  const normalize = (val) => {
    return String(val)
      .trim()
      .replace(/^v/i, '')
      .split(/[-+]/)[0]
      .split('.')
      .map(part => {
        const num = parseInt(part, 10);
        return isNaN(num) ? 0 : num;
      });
  };

  const p1 = normalize(v1);
  const p2 = normalize(v2);
  const maxLen = Math.max(p1.length, p2.length);

  for (let i = 0; i < maxLen; i++) {
    const num1 = p1[i] || 0;
    const num2 = p2[i] || 0;
    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }
  return 0;
}

/**
 * HTML Escaper to prevent XSS in release notes.
 */
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Opens APK download target safely via Capacitor Browser or standard window.open.
 * @param {string} url
 */
export function openApkDownload(url) {
  const targetUrl = url || DEFAULT_APK_URL;
  try {
    if (typeof window !== 'undefined' && window.Capacitor?.Plugins?.Browser?.open) {
      window.Capacitor.Plugins.Browser.open({ url: targetUrl });
      return;
    }
  } catch (err) {
    console.warn('[AppUpdater] Capacitor Browser open failed, using window.open:', err);
  }

  if (typeof window !== 'undefined') {
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  }
}

/**
 * Injects sleek Liquid Glass updater styles into document head.
 */
function ensureStylesInjected() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('ecoplastic-updater-styles')) return;

  const style = document.createElement('style');
  style.id = 'ecoplastic-updater-styles';
  style.textContent = `
    .ecoplastic-updater-overlay {
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      background: rgba(15, 23, 42, 0.65);
      -webkit-backdrop-filter: blur(16px) saturate(160%);
      backdrop-filter: blur(16px) saturate(160%);
      z-index: 10000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.26s cubic-bezier(0.16, 1, 0.3, 1), visibility 0.26s;
    }
    .ecoplastic-updater-overlay.active {
      opacity: 1;
      visibility: visible;
    }
    .ecoplastic-updater-card {
      position: relative;
      width: 100%;
      max-width: 440px;
      background: linear-gradient(145deg, rgba(255, 255, 255, 0.94) 0%, rgba(246, 248, 250, 0.88) 100%);
      -webkit-backdrop-filter: blur(28px) saturate(180%);
      backdrop-filter: blur(28px) saturate(180%);
      border: 1px solid rgba(255, 255, 255, 0.65);
      border-radius: 20px;
      box-shadow: 0 24px 60px -12px rgba(0, 0, 0, 0.32), inset 0 1px 1.5px rgba(255, 255, 255, 0.8);
      padding: 24px;
      color: #0f172a;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      transform: scale(0.92);
      transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1);
      box-sizing: border-box;
    }
    .ecoplastic-updater-overlay.active .ecoplastic-updater-card {
      transform: scale(1);
    }
    @media (prefers-color-scheme: dark) {
      .ecoplastic-updater-card {
        background: linear-gradient(145deg, rgba(30, 41, 59, 0.94) 0%, rgba(15, 23, 42, 0.90) 100%);
        border: 1px solid rgba(255, 255, 255, 0.12);
        color: #f8fafc;
        box-shadow: 0 24px 60px -12px rgba(0, 0, 0, 0.72), inset 0 1px 1.5px rgba(255, 255, 255, 0.15);
      }
    }
    .ecoplastic-updater-header {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      margin-bottom: 16px;
    }
    .ecoplastic-updater-icon {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.25rem;
      flex-shrink: 0;
    }
    .ecoplastic-updater-icon.normal {
      background: rgba(5, 150, 105, 0.14);
      color: #059669;
      border: 1px solid rgba(5, 150, 105, 0.25);
    }
    .ecoplastic-updater-icon.critical {
      background: rgba(220, 38, 38, 0.14);
      color: #dc2626;
      border: 1px solid rgba(220, 38, 38, 0.25);
    }
    .ecoplastic-updater-title-wrap {
      flex: 1;
    }
    .ecoplastic-updater-title {
      font-size: 1.15rem;
      font-weight: 700;
      margin: 0 0 4px 0;
      line-height: 1.3;
    }
    .ecoplastic-updater-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-family: 'JetBrains Mono', monospace;
      font-weight: 600;
      background: rgba(5, 150, 105, 0.12);
      color: #059669;
      border: 1px solid rgba(5, 150, 105, 0.25);
    }
    .ecoplastic-updater-badge.critical {
      background: rgba(220, 38, 38, 0.12);
      color: #dc2626;
      border-color: rgba(220, 38, 38, 0.25);
    }
    .ecoplastic-updater-notes-wrap {
      background: rgba(0, 0, 0, 0.03);
      border: 1px solid rgba(0, 0, 0, 0.06);
      border-radius: 12px;
      padding: 12px 14px;
      margin: 16px 0;
      max-height: 160px;
      overflow-y: auto;
    }
    @media (prefers-color-scheme: dark) {
      .ecoplastic-updater-notes-wrap {
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.08);
      }
    }
    .ecoplastic-updater-notes-label {
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      opacity: 0.7;
      margin-bottom: 6px;
    }
    .ecoplastic-updater-notes-list {
      margin: 0;
      padding-left: 18px;
      font-size: 0.85rem;
      line-height: 1.45;
    }
    .ecoplastic-updater-notes-list li {
      margin-bottom: 4px;
    }
    .ecoplastic-updater-notes-list li:last-child {
      margin-bottom: 0;
    }
    .ecoplastic-updater-critical-warning {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.78rem;
      color: #dc2626;
      background: rgba(220, 38, 38, 0.08);
      border: 1px solid rgba(220, 38, 38, 0.2);
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 16px;
    }
    .ecoplastic-updater-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
      margin-top: 20px;
    }
    .ecoplastic-updater-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 10px 18px;
      font-size: 0.875rem;
      font-weight: 600;
      border-radius: 10px;
      cursor: pointer;
      text-decoration: none;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      border: none;
      outline: none;
      user-select: none;
    }
    .ecoplastic-updater-btn:active {
      transform: scale(0.97);
    }
    .ecoplastic-updater-btn-download {
      background: linear-gradient(180deg, #059669 0%, #047857 100%);
      color: #ffffff !important;
      border: 1px solid rgba(255, 255, 255, 0.2);
      box-shadow: 0 4px 14px rgba(5, 150, 105, 0.32);
      flex: 1;
    }
    .ecoplastic-updater-btn-download:hover {
      background: linear-gradient(180deg, #10b981 0%, #059669 100%);
      box-shadow: 0 6px 18px rgba(5, 150, 105, 0.42);
    }
    .ecoplastic-updater-btn-later {
      background: transparent;
      color: inherit;
      opacity: 0.75;
      border: 1px solid rgba(120, 120, 120, 0.25);
    }
    .ecoplastic-updater-btn-later:hover {
      opacity: 1;
      background: rgba(120, 120, 120, 0.1);
    }
  `;
  document.head.appendChild(style);
}

/**
 * Dismisses the active update modal and records dismissal state.
 * @param {string} version
 */
export function dismissUpdateModal(version) {
  if (typeof document === 'undefined') return;
  const overlay = document.getElementById('ecoplastic-updater-modal');
  if (overlay) {
    overlay.classList.remove('active');
    setTimeout(() => {
      overlay.remove();
    }, 300);
  }

  if (version && typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(`ecoplastic_update_dismissed_${version}`, 'true');
      localStorage.setItem('ecoplastic_update_dismissed_version', version);
      localStorage.setItem('ecoplastic_update_dismissed_time', Date.now().toString());
    } catch (e) {
      // Storage unavailable, ignore
    }
  }
}

/**
 * Renders the Liquid Glass App Update Modal.
 * @param {Object} updateInfo
 * @param {string} updateInfo.currentVersion
 * @param {string} updateInfo.latestVersion
 * @param {string} updateInfo.apkDownloadUrl
 * @param {string|string[]} updateInfo.releaseNotes
 * @param {boolean} updateInfo.isCritical
 */
export function showUpdateModal(updateInfo) {
  if (typeof document === 'undefined') return;
  ensureStylesInjected();

  const {
    currentVersion = CURRENT_APP_VERSION,
    latestVersion = '1.0.0',
    apkDownloadUrl = DEFAULT_APK_URL,
    releaseNotes = [],
    isCritical = false
  } = updateInfo;

  // Remove any existing modal first
  const existing = document.getElementById('ecoplastic-updater-modal');
  if (existing) existing.remove();

  // Format release notes
  let notesHtml = '';
  if (Array.isArray(releaseNotes) && releaseNotes.length > 0) {
    notesHtml = `<ul class="ecoplastic-updater-notes-list">
      ${releaseNotes.map(n => `<li>${escapeHtml(n)}</li>`).join('')}
    </ul>`;
  } else if (typeof releaseNotes === 'string' && releaseNotes.trim()) {
    const lines = releaseNotes.split('\n').map(s => s.trim()).filter(Boolean);
    if (lines.length > 1) {
      notesHtml = `<ul class="ecoplastic-updater-notes-list">
        ${lines.map(n => `<li>${escapeHtml(n.replace(/^[•*-]\s*/, ''))}</li>`).join('')}
      </ul>`;
    } else {
      notesHtml = `<p style="margin: 0; font-size: 0.85rem; line-height: 1.45;">${escapeHtml(releaseNotes)}</p>`;
    }
  } else {
    notesHtml = `<p style="margin: 0; font-size: 0.85rem; color: #64748b;">Performance enhancements and stability updates.</p>`;
  }

  const modalOverlay = document.createElement('div');
  modalOverlay.id = 'ecoplastic-updater-modal';
  modalOverlay.className = 'ecoplastic-updater-overlay';
  modalOverlay.setAttribute('role', 'dialog');
  modalOverlay.setAttribute('aria-modal', 'true');
  modalOverlay.setAttribute('aria-labelledby', 'ecoplastic-updater-title');

  const titleText = isCritical ? 'Critical Update Required' : 'App Update Available';
  const iconClass = isCritical ? 'fa-solid fa-triangle-exclamation' : 'fa-solid fa-cloud-arrow-down';
  const badgeClass = isCritical ? 'ecoplastic-updater-badge critical' : 'ecoplastic-updater-badge';
  const iconStateClass = isCritical ? 'ecoplastic-updater-icon critical' : 'ecoplastic-updater-icon normal';

  modalOverlay.innerHTML = `
    <div class="ecoplastic-updater-card">
      <div class="ecoplastic-updater-header">
        <div class="${iconStateClass}">
          <i class="${iconClass}"></i>
        </div>
        <div class="ecoplastic-updater-title-wrap">
          <h3 id="ecoplastic-updater-title" class="ecoplastic-updater-title">${titleText}</h3>
          <div class="${badgeClass}">
            <span>v${escapeHtml(currentVersion)}</span>
            <span>→</span>
            <span>v${escapeHtml(latestVersion)}</span>
          </div>
        </div>
      </div>

      ${isCritical ? `
        <div class="ecoplastic-updater-critical-warning">
          <i class="fa-solid fa-circle-exclamation"></i>
          <span>This update is mandatory to ensure security and uninterrupted platform service.</span>
        </div>
      ` : ''}

      <div class="ecoplastic-updater-notes-wrap">
        <div class="ecoplastic-updater-notes-label">What's New in v${escapeHtml(latestVersion)}</div>
        ${notesHtml}
      </div>

      <div class="ecoplastic-updater-actions">
        ${!isCritical ? `
          <button type="button" class="ecoplastic-updater-btn ecoplastic-updater-btn-later" id="ecoplastic-updater-later-btn">
            Later
          </button>
        ` : ''}
        <button type="button" class="ecoplastic-updater-btn ecoplastic-updater-btn-download" id="ecoplastic-updater-download-btn">
          <i class="fa-solid fa-download"></i>
          <span>Download Update (APK)</span>
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(modalOverlay);

  // Trigger animation
  requestAnimationFrame(() => {
    modalOverlay.classList.add('active');
  });

  // Attach event handlers
  const downloadBtn = modalOverlay.querySelector('#ecoplastic-updater-download-btn');
  if (downloadBtn) {
    downloadBtn.addEventListener('click', () => {
      openApkDownload(apkDownloadUrl);
    });
  }

  const laterBtn = modalOverlay.querySelector('#ecoplastic-updater-later-btn');
  if (laterBtn && !isCritical) {
    laterBtn.addEventListener('click', () => {
      dismissUpdateModal(latestVersion);
    });
  }

  // Backdrop click dismissal (allowed only if NOT critical)
  if (!isCritical) {
    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) {
        dismissUpdateModal(latestVersion);
      }
    });

    // ESC key dismissal
    const handleKeydown = (e) => {
      if (e.key === 'Escape') {
        dismissUpdateModal(latestVersion);
        document.removeEventListener('keydown', handleKeydown);
      }
    };
    document.addEventListener('keydown', handleKeydown);
  }
}

/**
 * Checks Firestore for Android app updates and triggers modal if available.
 * @param {Object} [options]
 * @param {boolean} [options.forceCheck=false] - Ignore dismissal timestamps and check immediately
 * @param {boolean} [options.quiet=false] - Avoid toast/alerts if up to date
 * @returns {Promise<Object>} Status of the update check
 */
export async function checkForAppUpdates(options = {}) {
  const { forceCheck = false, quiet = true } = options;

  try {
    // 1. Fetch native/current app version
    const currentVersion = await getCurrentAppVersion();

    // 2. Query Firestore document app_config/android
    const configDocRef = doc(db, 'app_config', 'android');
    const docSnap = await getDoc(configDocRef);

    if (!docSnap || !docSnap.exists()) {
      console.log('[AppUpdater] No app_config/android document found; skipping update check.');
      return { hasUpdate: false, reason: 'config_not_found', currentVersion };
    }

    const config = docSnap.data() || {};
    const latestVersion = config.latestVersion ? String(config.latestVersion).trim() : null;
    const minRequiredVersion = config.minRequiredVersion ? String(config.minRequiredVersion).trim() : null;
    const apkDownloadUrl = config.apkDownloadUrl || DEFAULT_APK_URL;
    const releaseNotes = config.releaseNotes || [];
    const forceUpdate = Boolean(config.forceUpdate);

    if (!latestVersion) {
      console.log('[AppUpdater] latestVersion not configured in app_config/android.');
      return { hasUpdate: false, reason: 'no_latest_version', currentVersion };
    }

    // 3. Version comparison
    const hasNewerVersion = compareVersions(latestVersion, currentVersion) > 0;
    const isCritical = forceUpdate || (minRequiredVersion ? compareVersions(currentVersion, minRequiredVersion) < 0 : false);

    if (!hasNewerVersion && !isCritical) {
      if (!quiet) {
        console.log(`[AppUpdater] App is up to date (v${currentVersion}).`);
      }
      return {
        hasUpdate: false,
        currentVersion,
        latestVersion,
        isUpToDate: true
      };
    }

    // 4. Check dismissal caching (only applicable if NOT critical)
    if (!forceCheck && !isCritical && typeof window !== 'undefined') {
      try {
        const sessionDismissed = sessionStorage.getItem(`ecoplastic_update_dismissed_${latestVersion}`);
        const localDismissedVersion = localStorage.getItem('ecoplastic_update_dismissed_version');
        const localDismissedTime = parseInt(localStorage.getItem('ecoplastic_update_dismissed_time') || '0', 10);
        const withinDismissWindow = (Date.now() - localDismissedTime) < DISMISS_EXPIRY_MS;

        if (sessionDismissed || (localDismissedVersion === latestVersion && withinDismissWindow)) {
          console.log(`[AppUpdater] Update v${latestVersion} was previously dismissed by user.`);
          return {
            hasUpdate: true,
            dismissed: true,
            currentVersion,
            latestVersion
          };
        }
      } catch (storageErr) {
        // Storage access issue, proceed to show modal
      }
    }

    // 5. Render Liquid Glass Modal
    showUpdateModal({
      currentVersion,
      latestVersion,
      apkDownloadUrl,
      releaseNotes,
      isCritical
    });

    return {
      hasUpdate: true,
      isCritical,
      currentVersion,
      latestVersion,
      apkDownloadUrl,
      releaseNotes
    };

  } catch (err) {
    // Graceful fallback: fail silently without disrupting the application
    console.warn('[AppUpdater] Update check failed gracefully:', err?.message || err);
    return {
      hasUpdate: false,
      error: err?.message || String(err)
    };
  }
}

/**
 * Initializes automatic background update checks on application launch.
 * @param {Object} [options]
 */
export function initAppUpdater(options = {}) {
  if (typeof window === 'undefined') return;

  // Expose on global window object for console inspection, diagnostics, and UI buttons
  window.EcoAppUpdater = {
    checkForAppUpdates,
    initAppUpdater,
    compareVersions,
    getCurrentAppVersion,
    showUpdateModal,
    dismissUpdateModal
  };

  // Perform background check with a slight delay to ensure smooth initial page render
  const delayMs = options.delayMs || 1500;
  setTimeout(() => {
    checkForAppUpdates({ forceCheck: false, quiet: true }).catch(err => {
      console.warn('[AppUpdater] Automatic check caught error:', err);
    });
  }, delayMs);
}

// Auto-initialize if running in a browser environment
if (typeof window !== 'undefined') {
  initAppUpdater();
}

export default {
  CURRENT_APP_VERSION,
  getCurrentAppVersion,
  getNativeAppPlugin,
  compareVersions,
  openApkDownload,
  showUpdateModal,
  dismissUpdateModal,
  checkForAppUpdates,
  initAppUpdater
};
