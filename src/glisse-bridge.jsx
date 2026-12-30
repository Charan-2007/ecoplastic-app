import React, { useState, useEffect } from 'react';
import * as ReactDOM from 'react-dom/client';
import {
  Button,
  Glass,
  Input,
  SearchField,
  SegmentedControl,
  Slider,
  Switch,
  Menu,
  TabBar
} from 'glisse';

// ============================================================================
// 1. Material Engine & Presets
// ============================================================================
const PRESETS = {
  reference: { name: 'Reference Default', bend: 0.45, dispersion: 0.40, blur: 0, rimShine: 0.13, tint: 'transparent' },
  crystal: { name: 'Crystal', bend: 0.65, dispersion: 0.55, blur: 0, rimShine: 0.25, tint: 'transparent' },
  frosted: { name: 'Frosted', bend: 0.30, dispersion: 0.20, blur: 16, rimShine: 0.10, tint: 'transparent' },
  soft: { name: 'Soft', bend: 0.25, dispersion: 0.15, blur: 6, rimShine: 0.08, tint: 'transparent' },
  liquid: { name: 'Liquid', bend: 0.85, dispersion: 0.60, blur: 0, rimShine: 0.30, tint: 'transparent' },
  eco: { name: 'Eco Emerald', bend: 0.45, dispersion: 0.40, blur: 2, rimShine: 0.18, tint: '#059669' }
};

class MaterialEngine {
  constructor() {
    this.current = this.loadSaved() || { ...PRESETS.reference };
    this.apply(this.current);
  }

  loadSaved() {
    try {
      const saved = localStorage.getItem('ecoplastic_glisse_material');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  }

  save() {
    try {
      localStorage.setItem('ecoplastic_glisse_material', JSON.stringify(this.current));
    } catch (e) {
      console.warn('Could not save material settings:', e);
    }
  }

  apply(config) {
    this.current = { ...this.current, ...config };
    const root = document.documentElement;

    root.style.setProperty('--lg-glass-bend', this.current.bend.toFixed(2));
    root.style.setProperty('--lg-glass-dispersion', this.current.dispersion.toFixed(2));
    root.style.setProperty('--lg-blur', `${this.current.blur}px`);
    root.style.setProperty('--lg-rim-shine', this.current.rimShine.toFixed(2));

    if (this.current.tint && this.current.tint !== 'transparent') {
      root.style.setProperty('--lg-tint', this.current.tint);
    } else {
      root.style.removeProperty('--lg-tint');
    }

    window.dispatchEvent(new CustomEvent('glisse-material-change', { detail: this.current }));
  }

  setPreset(name) {
    if (PRESETS[name]) {
      this.apply(PRESETS[name]);
      this.save();
    }
  }

  reset() {
    this.apply(PRESETS.reference);
    this.save();
  }
}

// ============================================================================
// 2. Settings Manager (Apple Appearance & Accessibility Preferences)
// ============================================================================
class SettingsManager {
  constructor() {
    this.preferences = this.loadPreferences();
    this.applyPreferences();
  }

  loadPreferences() {
    try {
      const saved = localStorage.getItem('ecoplastic_apple_settings');
      return saved ? JSON.parse(saved) : {
        appearance: 'system',
        glassIntensity: 'standard', // subtle, standard, strong
        reduceMotion: false,
        reduceTransparency: false,
        highContrast: false
      };
    } catch {
      return {
        appearance: 'system',
        glassIntensity: 'standard',
        reduceMotion: false,
        reduceTransparency: false,
        highContrast: false
      };
    }
  }

  save() {
    try {
      localStorage.setItem('ecoplastic_apple_settings', JSON.stringify(this.preferences));
    } catch (e) {
      console.warn('Could not save Apple settings:', e);
    }
  }

  set(key, value) {
    this.preferences[key] = value;
    this.applyPreferences();
    this.save();
  }

  applyPreferences() {
    const root = document.documentElement;
    const { appearance, glassIntensity, reduceMotion, reduceTransparency, highContrast } = this.preferences;

    // Appearance
    if (appearance === 'dark') {
      root.setAttribute('data-theme', 'dark');
      document.body.classList.add('dark-theme');
    } else if (appearance === 'light') {
      root.setAttribute('data-theme', 'light');
      document.body.classList.remove('dark-theme');
    } else {
      root.removeAttribute('data-theme');
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        document.body.classList.add('dark-theme');
      } else {
        document.body.classList.remove('dark-theme');
      }
    }

    // Glass Intensity
    if (glassIntensity === 'subtle') {
      root.style.setProperty('--lg-blur', '10px');
      root.style.setProperty('--lg-glass', 'rgba(255, 255, 255, 0.85)');
    } else if (glassIntensity === 'strong') {
      root.style.setProperty('--lg-blur', '0px');
      root.style.setProperty('--lg-glass', 'rgba(255, 255, 255, 0.35)');
    } else {
      root.style.setProperty('--lg-blur', '3px');
      root.style.removeProperty('--lg-glass');
    }

    // Accessibility
    if (reduceMotion) root.classList.add('reduce-motion');
    else root.classList.remove('reduce-motion');

    if (reduceTransparency) root.classList.add('reduce-transparency');
    else root.classList.remove('reduce-transparency');

    if (highContrast) root.classList.add('high-contrast');
    else root.classList.remove('high-contrast');

    window.dispatchEvent(new CustomEvent('ecoplastic-settings-change', { detail: this.preferences }));
  }
}

const materialEngine = new MaterialEngine();
const settingsManager = new SettingsManager();

// ============================================================================
// 3. Real Application Glisse React Components
// ============================================================================

/**
 * Real Apple Liquid Glass Top Navigation Bar with Fluid Sliding Lens (Drag & Click-Based, No Hover Movement)
 */
export function TopNavGlass({ tabs, activeValue }) {
  const [active, setActive] = useState(activeValue);
  const [dragTarget, setDragTarget] = useState(null);
  const [thumbStyle, setThumbStyle] = useState({ transform: 'translateX(0px)', width: '0px', opacity: 0 });
  const navRef = React.useRef(null);
  const thumbRef = React.useRef(null);
  const itemsRef = React.useRef({});
  const dragRef = React.useRef({
    isDragging: false,
    pointerId: null,
    startX: 0,
    startLeft: 0,
    currentLeft: 0,
    moved: false,
    targetTab: null,
    justDragged: false
  });

  const getGeometry = React.useCallback((val) => {
    const nav = navRef.current;
    const item = itemsRef.current[val];
    if (nav && item) {
      const navRect = nav.getBoundingClientRect();
      const itemRect = item.getBoundingClientRect();
      const left = itemRect.left - navRect.left;
      const width = itemRect.width;
      return { left, width, center: left + width / 2 };
    }
    return null;
  }, []);

  const getClosestTab = React.useCallback((centerX) => {
    let closestTab = tabs[0];
    let minDiff = Infinity;
    for (const tab of tabs) {
      const geom = getGeometry(tab.value);
      if (geom) {
        const diff = Math.abs(geom.center - centerX);
        if (diff < minDiff) {
          minDiff = diff;
          closestTab = tab;
        }
      }
    }
    return closestTab;
  }, [tabs, getGeometry]);

  const updateThumb = React.useCallback((val) => {
    const geom = getGeometry(val);
    if (geom) {
      setThumbStyle({
        transform: `translateX(${geom.left}px)`,
        width: `${geom.width}px`,
        opacity: 1
      });
      if (thumbRef.current) {
        thumbRef.current.style.transform = `translateX(${geom.left}px)`;
        thumbRef.current.style.width = `${geom.width}px`;
        thumbRef.current.style.opacity = '1';
      }
    }
  }, [getGeometry]);

  useEffect(() => {
    setActive(activeValue);
    const t = setTimeout(() => updateThumb(activeValue), 30);
    return () => clearTimeout(t);
  }, [activeValue, updateThumb]);

  useEffect(() => {
    const handleResize = () => updateThumb(active);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [active, updateThumb]);

  // Pointer drag handlers for mouse/touch based dragging (Only moves when mouse is held down & dragged)
  const handlePointerDown = (e) => {
    if (e.button !== 0) return; // Only main left click
    const nav = navRef.current;
    if (!nav) return;

    const navRect = nav.getBoundingClientRect();
    const geom = getGeometry(active);
    const startLeft = geom ? geom.left : (e.clientX - navRect.left);

    dragRef.current = {
      isDragging: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startLeft: startLeft,
      currentLeft: startLeft,
      moved: false,
      targetTab: active,
      justDragged: false
    };
  };

  const handlePointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag.isDragging || e.pointerId !== drag.pointerId) return;

    const dx = e.clientX - drag.startX;
    // Only capture pointer and enter drag state if user actually moves the mouse (> 6px)
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true;
      if (navRef.current) {
        navRef.current.classList.add('is-dragging');
        try {
          navRef.current.setPointerCapture(e.pointerId);
        } catch (_) {}
      }
    }

    if (drag.moved) {
      const nav = navRef.current;
      const navRect = nav.getBoundingClientRect();
      const currentVal = drag.targetTab || active;
      const currentGeom = getGeometry(currentVal);
      const thumbWidth = currentGeom ? currentGeom.width : 100;

      const minLeft = 4;
      const maxLeft = Math.max(4, navRect.width - thumbWidth - 4);
      const rawLeft = drag.startLeft + dx;
      const newLeft = Math.max(minLeft, Math.min(maxLeft, rawLeft));
      drag.currentLeft = newLeft;

      const centerX = newLeft + thumbWidth / 2;
      const closest = getClosestTab(centerX);
      drag.targetTab = closest.value;
      setDragTarget(closest.value);

      if (thumbRef.current) {
        thumbRef.current.style.transform = `translateX(${newLeft}px)`;
        const closestGeom = getGeometry(closest.value);
        if (closestGeom) {
          thumbRef.current.style.width = `${closestGeom.width}px`;
        }
      }
    }
  };

  const handlePointerUp = (e) => {
    const drag = dragRef.current;
    if (!drag.isDragging || e.pointerId !== drag.pointerId) return;

    const nav = navRef.current;
    if (nav) {
      try {
        if (nav.hasPointerCapture(e.pointerId)) nav.releasePointerCapture(e.pointerId);
      } catch (_) {}
      nav.classList.remove('is-dragging');
    }

    const wasMoved = drag.moved;
    drag.isDragging = false;

    if (wasMoved) {
      drag.justDragged = true;
      setTimeout(() => { drag.justDragged = false; }, 150);

      const targetVal = drag.targetTab || active;
      const targetTabObj = tabs.find(t => t.value === targetVal);
      setActive(targetVal);
      setDragTarget(null);
      updateThumb(targetVal);

      if (targetTabObj && targetTabObj.href) {
        window.location.href = targetTabObj.href;
      }
    } else {
      setDragTarget(null);
    }
  };

  const handlePointerCancel = (e) => {
    const drag = dragRef.current;
    if (drag.isDragging && e.pointerId === drag.pointerId) {
      drag.isDragging = false;
      if (navRef.current) navRef.current.classList.remove('is-dragging');
      setDragTarget(null);
      updateThumb(active);
    }
  };

  const currentDisplayValue = dragTarget || active;

  return React.createElement(
    'nav',
    {
      ref: navRef,
      className: 'top-nav-glass',
      'aria-label': 'Main Navigation',
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
      onPointerCancel: handlePointerCancel
    },
    // The fluid liquid glass sliding pill!
    React.createElement('div', {
      ref: thumbRef,
      className: 'top-nav-liquid-thumb',
      style: {
        transform: thumbStyle.transform,
        width: thumbStyle.width,
        opacity: thumbStyle.opacity
      }
    }),
    tabs.map((tab) => {
      const isSelected = tab.value === currentDisplayValue;
      return React.createElement(
        'a',
        {
          key: tab.value,
          ref: (el) => { if (el) itemsRef.current[tab.value] = el; },
          href: tab.href,
          className: `nav-tab-item ${isSelected ? 'active' : ''}`,
          'aria-current': tab.value === active ? 'page' : undefined,
          onClick: (e) => {
            if (dragRef.current.justDragged) {
              e.preventDefault();
              return;
            }
            setActive(tab.value);
            setDragTarget(null);
            updateThumb(tab.value);
            if (tab.href) {
              if (window.location.pathname === tab.href || window.location.pathname.endsWith(tab.href)) {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              } else {
                e.preventDefault();
                window.location.href = tab.href;
              }
            }
          }
        },
        React.createElement('span', { className: 'nav-tab-icon' }, tab.icon),
        React.createElement('span', { className: 'nav-tab-label' }, tab.label)
      );
    })
  );
}

/**
 * Real Apple Liquid Glass Navigation Dock for #main-header
 */
export function NavigationDock({ user, currentPath }) {
  const role = user ? user.role : 'guest';
  let tabs = [];

  if (role === 'admin') {
    tabs = [
      { value: 'admin', label: 'Console', href: '/admin.html', icon: React.createElement('i', { className: 'fa-solid fa-shield-halved' }) },
      { value: 'centers', label: 'Centers', href: '/centers.html', icon: React.createElement('i', { className: 'fa-solid fa-location-dot' }) },
      { value: 'profile', label: 'Profile', href: '/profile.html', icon: React.createElement('i', { className: 'fa-solid fa-user' }) }
    ];
  } else if (role === 'partner') {
    tabs = [
      { value: 'partner', label: 'Console', href: '/partner.html', icon: React.createElement('i', { className: 'fa-solid fa-truck-ramp-box' }) },
      { value: 'centers', label: 'Centers', href: '/centers.html', icon: React.createElement('i', { className: 'fa-solid fa-location-dot' }) },
      { value: 'profile', label: 'Profile', href: '/profile.html', icon: React.createElement('i', { className: 'fa-solid fa-user' }) }
    ];
  } else if (role === 'business') {
    tabs = [
      { value: 'business', label: 'Sponsor Console', href: '/business.html', icon: React.createElement('i', { className: 'fa-solid fa-store' }) },
      { value: 'profile', label: 'Profile', href: '/profile.html', icon: React.createElement('i', { className: 'fa-solid fa-user' }) }
    ];
  } else if (role === 'resident') {
    tabs = [
      { value: 'dashboard', label: 'Dashboard', href: '/dashboard.html', icon: React.createElement('i', { className: 'fa-solid fa-chart-pie' }) },
      { value: 'deposit', label: 'Recycle Hub', href: '/deposit.html', icon: React.createElement('i', { className: 'fa-solid fa-recycle' }) },
      { value: 'rewards', label: 'Rewards', href: '/rewards.html', icon: React.createElement('i', { className: 'fa-solid fa-gift' }) },
      { value: 'events', label: 'Events', href: '/events.html', icon: React.createElement('i', { className: 'fa-solid fa-calendar-days' }) },
      { value: 'profile', label: 'Profile', href: '/profile.html', icon: React.createElement('i', { className: 'fa-solid fa-user' }) }
    ];
  } else {
    tabs = [
      { value: 'home', label: 'Home', href: '/index.html', icon: React.createElement('i', { className: 'fa-solid fa-house' }) },
      { value: 'centers', label: 'Centers', href: '/centers.html', icon: React.createElement('i', { className: 'fa-solid fa-location-dot' }) },
      { value: 'about', label: 'About', href: '/about.html', icon: React.createElement('i', { className: 'fa-solid fa-circle-info' }) },
      { value: 'login', label: 'Log In', href: '/login.html', icon: React.createElement('i', { className: 'fa-solid fa-arrow-right-to-bracket' }) }
    ];
  }

  // Determine active tab value based on URL
  let activeValue = tabs[0]?.value;
  for (const t of tabs) {
    if (currentPath === t.href || currentPath.endsWith(t.href)) {
      activeValue = t.value;
      break;
    }
    // Also match sub-routes for Recycle Hub
    if (t.value === 'deposit' && (currentPath.includes('pickup.html') || currentPath.includes('centers.html') || currentPath.includes('deposit.html'))) {
      activeValue = 'deposit';
      break;
    }
  }

  // Profile menu items
  const menuItems = [
    { label: user ? user.name : 'Guest User', icon: React.createElement('i', { className: 'fa-solid fa-user' }) },
    {
      label: 'Appearance: Toggle Theme',
      icon: React.createElement('i', { className: 'fa-solid fa-moon' }),
      onSelect: () => {
        const isDark = document.body.classList.contains('dark-theme');
        settingsManager.set('appearance', isDark ? 'light' : 'dark');
      }
    },
    {
      label: 'Liquid Glass Studio',
      icon: React.createElement('i', { className: 'fa-solid fa-flask' }),
      onSelect: () => { window.location.href = '/glass-lab.html'; }
    },
    'separator',
    {
      label: 'Sign Out Session',
      icon: React.createElement('i', { className: 'fa-solid fa-right-from-bracket' }),
      destructive: true,
      onSelect: async () => {
        if (typeof window !== 'undefined' && typeof window.logout === 'function') {
          await window.logout();
        } else {
          sessionStorage.setItem('ecoplastic_logging_out', 'true');
          try {
            if (window.EcoAuth && typeof window.EcoAuth.signOut === 'function') {
              await window.EcoAuth.signOut();
            } else {
              const authMod = await import('/js/auth-service.js');
              await authMod.signOut();
            }
          } catch (e) {
            console.warn('[GlisseBridge] SignOut error:', e);
          } finally {
            localStorage.removeItem('ecoplastic_user');
            localStorage.removeItem('ecoplastic_token');
            localStorage.removeItem('ecoplastic_role');
            localStorage.removeItem('ecoplastic_activity_history');
            sessionStorage.removeItem('ecoplastic_logging_out');
            window.location.replace('/login.html');
          }
        }
      }
    }
  ];

  const pointsVal = user?.residentProfile?.points || 0;
  const isAuthPage = currentPath.includes('login.html') || currentPath.includes('signup.html');
  const [isDark, setIsDark] = useState(() => document.body.classList.contains('dark-theme'));

  useEffect(() => {
    const syncTheme = () => setIsDark(document.body.classList.contains('dark-theme'));
    window.addEventListener('ecoplastic-settings-change', syncTheme);
    return () => window.removeEventListener('ecoplastic-settings-change', syncTheme);
  }, []);

  const brandLeafSvg = React.createElement(
    'svg',
    {
      viewBox: '0 0 24 24',
      width: '18',
      height: '18',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: '2.2',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true'
    },
    React.createElement('path', { d: 'M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z' }),
    React.createElement('path', { d: 'M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12' })
  );

  const themeSvg = isDark
    ? React.createElement(
        'svg',
        { viewBox: '0 0 24 24', width: '16', height: '16', fill: 'none', stroke: 'currentColor', strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        React.createElement('circle', { cx: '12', cy: '12', r: '4' }),
        React.createElement('path', { d: 'M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41' })
      )
    : React.createElement(
        'svg',
        { viewBox: '0 0 24 24', width: '16', height: '16', fill: 'none', stroke: 'currentColor', strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        React.createElement('path', { d: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z' })
      );

  const dotsSvg = React.createElement(
    'svg',
    { viewBox: '0 0 24 24', width: '16', height: '16', fill: 'currentColor', 'aria-hidden': 'true' },
    React.createElement('circle', { cx: '12', cy: '5', r: '1.75' }),
    React.createElement('circle', { cx: '12', cy: '12', r: '1.75' }),
    React.createElement('circle', { cx: '12', cy: '19', r: '1.75' })
  );

  return React.createElement(
    'div',
    {
      className: 'navbar',
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        position: 'relative'
      }
    },
    // Left: Brand Pill
    React.createElement(
      'div',
      {
        className: 'brand-logo',
        onClick: () => { window.location.href = '/index.html'; },
        style: { cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }
      },
      React.createElement('div', { className: 'brand-icon' }, brandLeafSvg),
      React.createElement('span', { className: 'brand-text' }, 'EcoPlastic')
    ),

    // Center: Top Center Glass Navigation Bar
    React.createElement(
      'div',
      { className: 'nav-links-center' },
      React.createElement(TopNavGlass, { tabs, activeValue })
    ),

    // Right: Actions (Points pill, Theme Toggle, Quick Menu, Sign In)
    React.createElement(
      'div',
      { className: 'nav-actions', style: { display: 'flex', alignItems: 'center', gap: '8px' } },
      user && user.role === 'resident' && React.createElement(
        Glass,
        {
          className: 'user-points-pill',
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 12px',
            borderRadius: '16px',
            fontSize: '13px',
            fontWeight: 600,
            fontFamily: 'var(--font-mono)'
          }
        },
        React.createElement('i', { className: 'fa-solid fa-coins', style: { color: '#F59E0B' } }),
        `${pointsVal.toLocaleString()} pts`
      ),

      React.createElement(
        Button,
        {
          className: 'theme-toggle-btn',
          'aria-label': isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
          title: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
          onClick: () => {
            const next = document.body.classList.contains('dark-theme') ? 'light' : 'dark';
            settingsManager.set('appearance', next);
          },
          style: { width: '40px', height: '40px', padding: 0, borderRadius: '50%' }
        },
        themeSvg
      ),

      React.createElement(Menu, {
        'aria-label': 'User & Appearance Menu',
        align: 'end',
        icon: dotsSvg,
        items: menuItems
      }),

      !user && !isAuthPage && React.createElement(
        Button,
        {
          variant: 'filled',
          onClick: () => { window.location.href = '/login.html'; },
          style: { height: '36px', fontSize: '13px', padding: '0 16px' }
        },
        'Sign In'
      )
    )
  );
}

/**
 * Real Apple Liquid Glass Floating Mobile Navigation Dock
 */
export function MobileTabBar({ user, currentPath }) {
  const role = user ? user.role : 'guest';
  let tabs = [];

  if (role === 'admin') {
    tabs = [
      { value: 'admin', label: 'Console', href: '/admin.html', icon: React.createElement('i', { className: 'fa-solid fa-shield-halved' }) },
      { value: 'centers', label: 'Centers', href: '/centers.html', icon: React.createElement('i', { className: 'fa-solid fa-location-dot' }) },
      { value: 'profile', label: 'Profile', href: '/profile.html', icon: React.createElement('i', { className: 'fa-solid fa-user' }) }
    ];
  } else if (role === 'partner') {
    tabs = [
      { value: 'partner', label: 'Console', href: '/partner.html', icon: React.createElement('i', { className: 'fa-solid fa-truck-ramp-box' }) },
      { value: 'centers', label: 'Centers', href: '/centers.html', icon: React.createElement('i', { className: 'fa-solid fa-location-dot' }) },
      { value: 'profile', label: 'Profile', href: '/profile.html', icon: React.createElement('i', { className: 'fa-solid fa-user' }) }
    ];
  } else if (role === 'business') {
    tabs = [
      { value: 'business', label: 'Sponsor', href: '/business.html', icon: React.createElement('i', { className: 'fa-solid fa-store' }) },
      { value: 'profile', label: 'Profile', href: '/profile.html', icon: React.createElement('i', { className: 'fa-solid fa-user' }) }
    ];
  } else if (role === 'resident') {
    tabs = [
      { value: 'dashboard', label: 'Dashboard', href: '/dashboard.html', icon: React.createElement('i', { className: 'fa-solid fa-chart-pie' }) },
      { value: 'deposit', label: 'Hub', href: '/deposit.html', icon: React.createElement('i', { className: 'fa-solid fa-recycle' }) },
      { value: 'rewards', label: 'Rewards', href: '/rewards.html', icon: React.createElement('i', { className: 'fa-solid fa-gift' }) },
      { value: 'events', label: 'Drives', href: '/events.html', icon: React.createElement('i', { className: 'fa-solid fa-calendar-days' }) },
      { value: 'profile', label: 'Profile', href: '/profile.html', icon: React.createElement('i', { className: 'fa-solid fa-user' }) }
    ];
  } else {
    tabs = [
      { value: 'home', label: 'Home', href: '/index.html', icon: React.createElement('i', { className: 'fa-solid fa-house' }) },
      { value: 'centers', label: 'Centers', href: '/centers.html', icon: React.createElement('i', { className: 'fa-solid fa-location-dot' }) },
      { value: 'about', label: 'About', href: '/about.html', icon: React.createElement('i', { className: 'fa-solid fa-circle-info' }) },
      { value: 'login', label: 'Log In', href: '/login.html', icon: React.createElement('i', { className: 'fa-solid fa-arrow-right-to-bracket' }) }
    ];
  }

  let activeValue = tabs[0]?.value;
  for (const t of tabs) {
    if (currentPath === t.href || currentPath.endsWith(t.href)) {
      activeValue = t.value;
      break;
    }
  }

  return React.createElement(
    'div',
    {
      style: {
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }
    },
    React.createElement(TabBar, {
      defaultValue: activeValue,
      items: tabs,
      onValueChange: (val) => {
        const targetTab = tabs.find(t => t.value === val);
        if (targetTab && targetTab.href) {
          if (window.location.pathname === targetTab.href || window.location.pathname.endsWith(targetTab.href)) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            window.location.href = targetTab.href;
          }
        }
      },
      style: {
        '--tab-count': tabs.length
      }
    })
  );
}

/**
 * Real Apple Liquid Glass SegmentedControl for Recycle Hub (deposit.html, pickup.html, centers.html)
 */
export function RecycleHubSegmentedControl({ activeRoute }) {
  const items = [
    { value: 'deposit', label: 'Drop-off at Depot' },
    { value: 'pickup', label: 'Doorstep Pickup' },
    { value: 'centers', label: 'Depot Directory' }
  ];

  let initialActive = 'deposit';
  if (activeRoute.includes('pickup.html')) initialActive = 'pickup';
  else if (activeRoute.includes('centers.html')) initialActive = 'centers';

  const [active, setActive] = useState(initialActive);

  return React.createElement(SegmentedControl, {
    defaultValue: initialActive,
    items: items,
    onValueChange: (val) => {
      setActive(val);
      setTimeout(() => {
        if (val === 'deposit' && !activeRoute.endsWith('deposit.html')) window.location.href = '/deposit.html';
        else if (val === 'pickup' && !activeRoute.endsWith('pickup.html')) window.location.href = '/pickup.html';
        else if (val === 'centers' && !activeRoute.endsWith('centers.html')) window.location.href = '/centers.html';
      }, 160);
    }
  });
}

/**
 * Real Apple Liquid Glass SegmentedControl for Signup Role Switcher
 */
export function RoleSegmentedControl({ onRoleChange }) {
  const items = [
    { value: 'resident', label: 'Resident' },
    { value: 'partner', label: 'Partner' },
    { value: 'business', label: 'Sponsor' }
  ];

  return React.createElement(SegmentedControl, {
    defaultValue: 'resident',
    items: items,
    onValueChange: (val) => {
      if (onRoleChange) onRoleChange(val);
    }
  });
}

/**
 * Real Apple Liquid Glass SegmentedControl for Rewards Category Filter (rewards.html)
 */
export function RewardsCategoryControl({ activeCategory = 'all', onCategoryChange }) {
  const items = [
    { value: 'all', label: 'All Vouchers' },
    { value: 'grocery', label: 'Groceries' },
    { value: 'transport', label: 'Mobility' },
    { value: 'recharge', label: 'Utilities' }
  ];

  return React.createElement(SegmentedControl, {
    defaultValue: activeCategory,
    items: items,
    onValueChange: (val) => {
      if (onCategoryChange) onCategoryChange(val);
      if (window.filterRewardsByCategory) window.filterRewardsByCategory(val);
    }
  });
}

/**
 * Real Apple Settings Panel for profile.html
 */
export function AppleSettingsPanel() {
  const [prefs, setPrefs] = useState({ ...settingsManager.preferences });

  const handleAppearance = (val) => {
    settingsManager.set('appearance', val);
    setPrefs({ ...settingsManager.preferences });
  };

  const handleIntensity = (val) => {
    settingsManager.set('glassIntensity', val);
    setPrefs({ ...settingsManager.preferences });
  };

  const handleTransparency = (val) => {
    settingsManager.set('reduceTransparency', val);
    setPrefs({ ...settingsManager.preferences });
  };

  const handleMotion = (val) => {
    settingsManager.set('reduceMotion', val);
    setPrefs({ ...settingsManager.preferences });
  };

  return React.createElement(
    Glass,
    {
      className: 'card',
      style: { display: 'flex', flexDirection: 'column', gap: '16px' }
    },
    React.createElement(
      'div',
      { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
      React.createElement(
        'div',
        null,
        React.createElement('h4', { style: { fontSize: '0.9375rem', marginBottom: '2px' } }, 'Apple Liquid Glass'),
        React.createElement('span', { style: { fontSize: '0.75rem', color: 'var(--text-muted)' } }, 'Material Engine & Appearance')
      ),
      React.createElement(
        Button,
        {
          variant: 'glass',
          onClick: () => { window.location.href = '/glass-lab.html'; },
          style: { height: '30px', fontSize: '11px', padding: '0 10px' }
        },
        React.createElement('i', { className: 'fa-solid fa-flask', style: { marginRight: '4px' } }),
        'Studio'
      )
    ),

    // Appearance SegmentedControl
    React.createElement(
      'div',
      null,
      React.createElement('label', { className: 'form-label', style: { fontSize: '0.75rem', textTransform: 'uppercase' } }, 'Appearance'),
      React.createElement(SegmentedControl, {
        defaultValue: prefs.appearance,
        items: [
          { value: 'system', label: 'System' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' }
        ],
        onValueChange: handleAppearance
      })
    ),

    // Glass Intensity SegmentedControl
    React.createElement(
      'div',
      null,
      React.createElement('label', { className: 'form-label', style: { fontSize: '0.75rem', textTransform: 'uppercase' } }, 'Glass Intensity'),
      React.createElement(SegmentedControl, {
        defaultValue: prefs.glassIntensity,
        items: [
          { value: 'subtle', label: 'Subtle' },
          { value: 'standard', label: 'Standard' },
          { value: 'strong', label: 'Strong' }
        ],
        onValueChange: handleIntensity
      })
    ),

    // Accessibility Switches
    React.createElement(
      'div',
      { style: { borderTop: '0.5px solid var(--border-hairline)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' } },
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem' } },
        React.createElement('span', null, 'Reduce Transparency'),
        React.createElement(Switch, {
          checked: !!prefs.reduceTransparency,
          onCheckedChange: handleTransparency
        })
      ),
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem' } },
        React.createElement('span', null, 'Reduce Motion'),
        React.createElement(Switch, {
          checked: !!prefs.reduceMotion,
          onCheckedChange: handleMotion
        })
      )
    )
  );
}

// ============================================================================
// 4. Global Export on window.Glisse
// ============================================================================
window.React = React;
window.ReactDOM = ReactDOM;

window.Glisse = {
  Button,
  Glass,
  Input,
  SearchField,
  SegmentedControl,
  Slider,
  Switch,
  Menu,
  TabBar,
  material: materialEngine,
  settings: settingsManager,
  presets: PRESETS,
  roots: new Map(),

  // React component classes for direct mounting
  TopNavGlass,
  NavigationDock,
  MobileTabBar,
  RecycleHubSegmentedControl,
  RoleSegmentedControl,
  RewardsCategoryControl,
  AppleSettingsPanel,

  mount(Component, container, props = {}) {
    if (!container) return null;
    let root = window.Glisse.roots.get(container);
    if (!root) {
      root = ReactDOM.createRoot(container);
      window.Glisse.roots.set(container, root);
    }
    root.render(React.createElement(Component, props));
    return root;
  },

  unmount(container) {
    const root = window.Glisse.roots.get(container);
    if (root) {
      root.unmount();
      window.Glisse.roots.delete(container);
    }
  },

  mountNavigation(container, props) {
    return window.Glisse.mount(NavigationDock, container, props);
  },

  mountMobileNav(container, props) {
    return window.Glisse.mount(MobileTabBar, container, props);
  },

  mountRecycleHubSubnav(container, props) {
    return window.Glisse.mount(RecycleHubSegmentedControl, container, props);
  },

  mountRoleSegmentedControl(container, props) {
    return window.Glisse.mount(RoleSegmentedControl, container, props);
  },

  mountAppleSettings(container, props) {
    return window.Glisse.mount(AppleSettingsPanel, container, props);
  },

  mountRewardsCategory(container, props) {
    return window.Glisse.mount(RewardsCategoryControl, container, props);
  },

  mountButton(container, props) {
    return window.Glisse.mount(Button, container, props);
  },

  mountTabBar(container, props) {
    return window.Glisse.mount(TabBar, container, props);
  },

  mountSegmentedControl(container, props) {
    return window.Glisse.mount(SegmentedControl, container, props);
  },

  mountSwitch(container, props) {
    return window.Glisse.mount(Switch, container, props);
  },

  mountSlider(container, props) {
    return window.Glisse.mount(Slider, container, props);
  },

  mountMenu(container, props) {
    return window.Glisse.mount(Menu, container, props);
  },

  mountInput(container, props) {
    return window.Glisse.mount(Input, container, props);
  },

  mountSearchField(container, props) {
    return window.Glisse.mount(SearchField, container, props);
  },

  mountGlass(container, props) {
    return window.Glisse.mount(Glass, container, props);
  }
};

console.log('[Glisse Bridge] Apple Liquid Glass Core Components & Mounting Subsystem ready.');
