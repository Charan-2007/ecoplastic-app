# EcoPlastic — System Architecture & Reference

## Project Overview
EcoPlastic is a community plastic recovery, verified recycling, and circular rewards platform. It connects residents, licensed collection depot partners, corporate sponsors, and platform administrators through a unified web and Android (Capacitor) application:
- **Residents** log daily plastic consumption, locate certified drop-off depots, generate deposit slips, schedule doorstep pickups, and redeem Eco Points for sponsor rewards.
- **Depot Partners** verify drop-off weights and mint points for verified polymer intake.
- **Corporate Sponsors** publish and manage local reward vouchers.
- **Administrators** oversee pickup dispatch, user roles, cleanup drives, depot directories, and audit logs.

---

## Tech Stack & Languages
- **Frontend UI:** HTML5, CSS3 (`css/style.css`, `css/glisse.css`), Vanilla ES6+ JavaScript (`js/main.js`, `js/services/*`)
- **Liquid Glass Component Bridge:** React 19 + Glisse (`src/glisse-bridge.jsx` bundled to `EcoPlastic_recovery_package/frontend/js/glisse-bundle.js` via `esbuild`)
- **Backend & Auth (Serverless):** Firebase Authentication (Email/Password + Google Sign-In) & Cloud Firestore (`firestore.rules`, `firestore.indexes.json`)
- **Offline Storage:** IndexedDB via Dexie.js (`js/libs/dexie.min.js`) + Service Worker (`sw.js`) + Sync Manager (`js/services/sync-manager.js`)
- **Maps:** Leaflet.js + OpenStreetMap tiles (`centers.html`)
- **Mobile Packaging:** Capacitor 8 (`capacitor.config.json`, `scripts/sync-capacitor.js` -> `www/` & `android/`)

---

## Folder & File Structure
```text
EcoPlastic_recovery_package/
├── ARCHITECTURE.md                  # System documentation, visual previews & changelog
├── AGENTS.md                        # Permanent agent engineering & QA rules
├── package.json                     # Dependencies (React, Glisse, Capacitor, esbuild)
├── capacitor.config.json            # Capacitor Android app configuration
├── firebase.json                    # Firestore rules, indexes & emulator config
├── firestore.rules                  # Firestore RBAC security rules
├── firestore.indexes.json           # Firestore composite indexes
├── scripts/
│   └── sync-capacitor.js            # Syncs frontend webroot into www/ for Capacitor
├── src/
│   └── glisse-bridge.jsx            # React + Glisse Liquid Glass navigation & controls
├── screenshots/                     # Verified desktop (1440x900) & mobile (375x812) PNGs
├── www/                             # Generated Capacitor distribution bundle (gitignored)
└── EcoPlastic_recovery_package/
    └── frontend/                    # Active webroot (17 HTML pages + CSS + JS)
        ├── index.html               # Landing page, daily tracker, AI sorter, eco swaps
        ├── centers.html             # Interactive Leaflet depot map & directory
        ├── deposit.html             # Depot drop-off & deposit slip generator
        ├── pickup.html              # Doorstep bulk pickup scheduler
        ├── dashboard.html           # Resident ledger & quick actions
        ├── rewards.html             # Sponsor voucher catalog & redemption
        ├── events.html              # Community cleanup drives
        ├── profile.html             # Account settings, history & appearance controls
        ├── admin.html               # Admin dispatch, user, drive & audit console
        ├── partner.html             # Depot partner scale verification console
        ├── business.html            # Corporate sponsor voucher publisher
        ├── login.html               # Email/username & Google authentication
        ├── signup.html              # Role-based account registration
        ├── complete-profile.html    # Post-OAuth username & password onboarding
        ├── about.html               # Platform mission & circularity overview
        ├── apk-generator.html       # PWA / Android packaging helper
        ├── glass-lab.html           # Live Liquid Glass material laboratory
        ├── css/
        │   ├── style.css            # Design tokens, responsive grids & touch targets
        │   └── glisse.css           # Glisse Liquid Glass base styles
        └── js/
            ├── main.js              # Global state, auth guard, navigation mount & API adapter
            ├── glisse-bundle.js     # Bundled React + Glisse UI components
            ├── auth-service.js      # Firebase Auth & RBAC profile initialization
            ├── auth-guard.js        # Route protection helpers
            ├── firebase-config.example.js # Template for local Firebase credentials
            └── services/            # Firestore CRUD, offline store, sync & Gemini scanner
```

---

## How It Works
1. **Frontend & Navigation Flow:**
   - Every HTML page loads `css/glisse.css`, `css/style.css`, `js/glisse-bundle.js`, and `js/main.js`.
   - `injectNavigation()` in `main.js` mounts the desktop top header (`Glisse.mountNavigation`) and the mobile floating bottom dock (`Glisse.mountMobileNav`) dynamically based on the active user's role (`guest`, `resident`, `partner`, `business`, `admin`).
   - Brand logo, Sun/Moon theme toggle, and menu icons in the navbar use inline geometric SVGs so they render reliably offline and in Capacitor WebViews without depending on external font CDNs.
   - Redundant `Sign In` CTAs are automatically hidden on `login.html` and `signup.html`.
2. **Rendering Performance & 8pt Design System:**
   - All cards, forms, inputs, and spacing follow an `8px` scale (`8px`, `16px`, `24px`, `32px`, `48px`).
   - Scrolling cards and form controls use GPU-light solid/translucent surfaces without `backdrop-filter`, while fixed chrome (`.navbar`, `.mobile-nav`, modals) caps blur at `10px` and promotes layers via `transform: translateZ(0)`.
2. **Firebase Authentication & Firestore:**
   - `auth-service.js` imports local `firebase-config.js` (gitignored; copied from `firebase-config.example.js`) and initializes Firebase Auth + Firestore.
   - `checkAuth(allowedRoles)` in `main.js` verifies authentication and role permissions before hydrating protected views (`dashboard.html`, `profile.html`, `admin.html`, `partner.html`, `business.html`).
   - `api-adapter.js` and `services/*` route `/api/*` calls to Firestore with Dexie-backed offline persistence (`offline-store.js`, `sync-manager.js`).
3. **Leaflet Maps (`centers.html`):**
   - Loads Leaflet from unpkg CDN with OpenStreetMap tiles, plots depot coordinates, and supports live search filtering. If Leaflet is unavailable offline, `initMap()` renders a graceful fallback directory notice.
4. **Capacitor Android Sync:**
   - `node scripts/sync-capacitor.js` validates all required HTML entry points, `manifest.json`, and `icons/icon-192.png`, then mirrors `EcoPlastic_recovery_package/frontend/` into `www/` for Android packaging.

---

## Setup & Deploy Commands
```bash
# 1. Configure local Firebase credentials (gitignored)
cp EcoPlastic_recovery_package/frontend/js/firebase-config.example.js EcoPlastic_recovery_package/frontend/js/firebase-config.js

# 2. Rebuild Glisse React bridge (if src/glisse-bridge.jsx is edited)
npx esbuild src/glisse-bridge.jsx --bundle --outfile=EcoPlastic_recovery_package/frontend/js/glisse-bundle.js

# 3. Sync frontend assets to Capacitor www/
node scripts/sync-capacitor.js
npx cap sync

# 4. Serve frontend locally for testing
npx http-server EcoPlastic_recovery_package/frontend -p 4173
```

---

## Visual Preview

### Home (`index.html`)
| Desktop Dark (`1440×900`) | Desktop Light (`1440×900`) | Mobile Dark (`375×812`) | Mobile Light (`375×812`) |
| :---: | :---: | :---: | :---: |
| ![Desktop Home Dark](screenshots/desktop-home.png) | ![Desktop Home Light](screenshots/desktop-home-light.png) | ![Mobile Home Dark](screenshots/mobile-home.png) | ![Mobile Home Light](screenshots/mobile-home-light.png) |

### Login & Signup (`login.html`, `signup.html`)
| Desktop Login (`1440×900`) | Mobile Login Light (`375×812`) | Desktop Signup (`1440×900`) | Mobile Signup Light (`375×812`) |
| :---: | :---: | :---: | :---: |
| ![Desktop Login](screenshots/desktop-login.png) | ![Mobile Login Light](screenshots/mobile-login-light.png) | ![Desktop Signup](screenshots/desktop-signup.png) | ![Mobile Signup Light](screenshots/mobile-signup-light.png) |

### Collection Centers (`centers.html`)
| Desktop Light (`1440×900`) | Mobile Light (`375×812`) |
| :---: | :---: |
| ![Desktop Centers Light](screenshots/desktop-centers-light.png) | ![Mobile Centers Light](screenshots/mobile-centers-light.png) |

### Profile (`profile.html`)
| Desktop (`1440×900`) | Mobile Light (`375×812`) |
| :---: | :---: |
| ![Desktop Profile](screenshots/desktop-profile.png) | ![Mobile Profile Light](screenshots/mobile-profile-light.png) |

### Admin Console (`admin.html`)
| Desktop Light (`1440×900`) | Mobile Dark (`375×812`) |
| :---: | :---: |
| ![Desktop Admin Light](screenshots/desktop-admin-light.png) | ![Mobile Admin Dark](screenshots/mobile-admin.png) |

---

## Recent Changes Log
- **2026-12-15 (UI/UX & Performance Pass):** Replaced CDN-dependent navbar brand/menu/theme icons with inline geometric SVGs (Leaf mark, Sun/Moon theme toggle, 3-dot menu); removed redundant `Sign In` button on `login.html` and `signup.html`; standardized navbar padding (`0 24px` desktop, `0 16px` mobile) and 8pt grid form/card spacing; removed `backdrop-filter` from scrolling cards/inputs and promoted fixed chrome with `translateZ(0)`; added `loading="lazy"` + explicit dimensions on `deposit.html` preview image; shortened `RoleSegmentedControl` labels (`Resident`, `Partner`, `Sponsor`) and tuned mobile segmented width (`110px`); visually verified 24 Dark/Light Desktop & Mobile screenshots in `screenshots/` and synced `www/` via `scripts/sync-capacitor.js`.
- **2026-12-15:** Completed mobile responsiveness & runtime QA audit across all 17 pages (`375×812`, `390×844`, `1440×900`): fixed `getApiBaseUrl` redeclaration in `main.js`, removed duplicate script tags in `profile.html`, hardened `initMap()` offline fallback in `centers.html`, replaced `100vh` with `100dvh`, enforced `>= 44px` mobile touch targets, fixed mobile bottom dock pill alignment (`src/glisse-bridge.jsx`, `glisse-bundle.js`, `style.css`), fixed `admin.html` tab bar overlap & clipping, refined card/backdrop styling, captured desktop & mobile screenshots in `screenshots/`, synced `www/` via `scripts/sync-capacitor.js`, and created `ARCHITECTURE.md` and `AGENTS.md`.
