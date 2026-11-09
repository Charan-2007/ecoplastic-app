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

// Material Preset Definitions
const PRESETS = {
  reference: {
    name: 'Reference Default',
    bend: 0.45,
    dispersion: 0.40,
    blur: 0,
    rimShine: 0.13,
    tint: 'transparent'
  },
  crystal: {
    name: 'Crystal',
    bend: 0.65,
    dispersion: 0.55,
    blur: 0,
    rimShine: 0.25,
    tint: 'transparent'
  },
  frosted: {
    name: 'Frosted',
    bend: 0.30,
    dispersion: 0.20,
    blur: 16,
    rimShine: 0.10,
    tint: 'transparent'
  },
  soft: {
    name: 'Soft',
    bend: 0.25,
    dispersion: 0.15,
    blur: 6,
    rimShine: 0.08,
    tint: 'transparent'
  },
  liquid: {
    name: 'Liquid',
    bend: 0.85,
    dispersion: 0.60,
    blur: 0,
    rimShine: 0.30,
    tint: 'transparent'
  },
  eco: {
    name: 'Eco Emerald',
    bend: 0.45,
    dispersion: 0.40,
    blur: 2,
    rimShine: 0.18,
    tint: '#059669'
  }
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

    // Dispatch update event for lab listeners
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

    // 1. Theme Appearance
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

    // 2. Glass Intensity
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

    // 3. Accessibility Toggles
    if (reduceMotion) {
      root.classList.add('reduce-motion');
    } else {
      root.classList.remove('reduce-motion');
    }

    if (reduceTransparency) {
      root.classList.add('reduce-transparency');
    } else {
      root.classList.remove('reduce-transparency');
    }

    if (highContrast) {
      root.classList.add('high-contrast');
    } else {
      root.classList.remove('high-contrast');
    }

    window.dispatchEvent(new CustomEvent('ecoplastic-settings-change', { detail: this.preferences }));
  }
}

// Global Export
window.React = React;
window.ReactDOM = ReactDOM;

const materialEngine = new MaterialEngine();
const settingsManager = new SettingsManager();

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

  // Component Mount Helpers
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

  mountButton(container, props) {
    return window.Glisse.mount(Button, container, props);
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

console.log('[Glisse Bridge] Apple iOS 26 Liquid Glass Engine ready with Live Material controls & Apple Settings.');
