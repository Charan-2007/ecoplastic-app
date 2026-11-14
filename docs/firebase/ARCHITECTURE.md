# EcoPlastic — System Architecture Blueprint

**Version**: 1.0.0  
**Target Environment**: Firebase Spark ($0 Free Tier) & Google Gemini Developer API  
**Mobile Target**: Capacitor Android (`com.ecoplastic.app`)  
**Design System**: Apple iOS Liquid Glass via Glisse (`glisse@0.5.0`)  

---

## 1. High-Level Architecture Overview

EcoPlastic operates on a **Serverless Decoupled Architecture** designed specifically to comply with the zero-cost **Firebase Spark Plan** while providing native-grade performance, real-time sync, and offline resilience.

> [!NOTE]
> **Database Specification**:
> EcoPlastic exclusively utilizes **Cloud Firestore** for structured multi-collection data, atomic transactions, and declarative RBAC. Any existing Firebase Realtime Database in project `eco-plastic-11a69` is completely separate, unused by EcoPlastic, and preserved without modification.

```mermaid
flowchart TD
    subgraph ClientLayer ["Client Layer (Web & Capacitor Android)"]
        HTML["12 Existing HTML Pages<br/>(DOM & Forms Unchanged)"]
        Glisse["Glisse Liquid Glass UI<br/>(React 19 Bridge)"]
        MainJS["main.js Controller<br/>(EcoState & DOM Handlers)"]
        Adapter["Firebase Service Adapter<br/>(Transparent API Shim)"]
    end

    subgraph FirebaseServices ["Firebase Backend (Spark $0 Tier)"]
        Auth["Firebase Authentication<br/>(Email/Password Provider)"]
        Firestore["Cloud Firestore Database<br/>(Standard Mode // asia-south1)"]
        Rules["Firestore Security Rules<br/>(Declarative RBAC & Validation)"]
        AppCheck["Firebase App Check<br/>(reCAPTCHA v3 & Play Integrity)"]
    end

    subgraph AILayer ["AI Waste Classification Layer"]
        Gemini["Gemini Developer API (Free Tier)<br/>gemini-1.5-flash / gemini-2.0-flash"]
        Fallback["Rule-based Local Classifier<br/>(Instant Offline Fallback)"]
    end

    HTML --> MainJS
    Glisse --> HTML
    MainJS --> Adapter
    Adapter --> Auth
    Adapter --> Firestore
    Adapter --> Rules
    Adapter --> AppCheck
    Adapter --> Gemini
    Gemini -.->|Network Fail / Quota Exceeded| Fallback
    Firestore <-->|IndexedDb Sync| ClientLayer
```

---

## 2. Core Architectural Pillars

### 2.1 Transparent Service Adapter Pattern
To preserve all 12 recovered HTML pages, their element IDs, event handlers, and data structures verbatim, EcoPlastic uses a **Transparent Service Adapter (`firebase-service.js`)**.
- The existing `fetchAPI(endpoint, options)` signature is preserved.
- When `firebase-service.js` is loaded, it routes calls to matching Firestore client queries and Firebase Auth methods.
- The return payload adheres strictly to original contracts (`{ success: true, ... }`), preventing any refactoring of template code.

### 2.2 Client-Side Orchestration with Spark Protection
Because the Firebase Spark tier disallows Cloud Functions:
1. **Privileged Transactions**: All multi-document operations (e.g. deposit verification, voucher redemption with points deduction, event registration) are executed using Firestore client-side atomic transactions (`runTransaction`).
2. **Server-Side Enforcement via Security Rules**: Business logic, role permissions, numeric bounds (preventing negative points or overdrafts), and immutability of audit logs are strictly enforced by `firestore.rules`.
3. **Audit Logging**: Every security-sensitive action creates an append-only document in `auditLogs` that cannot be edited or deleted by any user.

### 2.3 Hybrid Online / Offline Resilience
- **Firestore Persistence**: IndexedDB persistence is enabled by default (`persistentMultipleTabManager` or `enableIndexedDbPersistence`).
- **Read Cache**: Local cache responds immediately if the user is in low-connectivity areas (e.g., remote recycling depots).
- **Queued Writes**: Deposit creations and pickup requests queue locally and sync automatically when internet connectivity resumes.
- **Service Worker**: PWA service worker caches static assets (`style.css`, `glisse-bundle.js`, images, fonts).

### 2.4 Multi-Tier AI Waste Classification
- **Primary**: Google Gemini Developer API (free tier, e.g. `gemini-1.5-flash`) via structured JSON output prompt.
- **Secondary (Zero Cost / Safe)**: Transparent rate limiting and request throttling in the adapter to stay well within free limits (15 RPM / 1,500 RPD).
- **Tertiary (Local Fallback)**: Hardcoded deterministic dictionary matching common municipal polymers (PET, HDPE, PVC, LDPE, PP, PS) ensuring instant responses even completely offline.

---

## 3. User Roles & Access Boundaries

| Role | Access Scope | Allowed Operations | Primary Route |
|---|---|---|---|
| **Resident** | Personal profile & eco actions | Create deposits, request doorstep pickups, redeem vouchers, register for events, view personal stats | `dashboard.html` |
| **Partner** | Specific collection depot | Verify resident deposits (`depositCode`), claim and complete doorstep pickups, view depot volume logs | `partner.html` |
| **Business** | Corporate sponsor console | Create and publish voucher rewards, monitor sponsorship impact, view redemption analytics | `business.html` |
| **Admin** | System-wide management | Manage users and roles, approve/dispatch pickups, create collection centers, publish events, view audit logs | `admin.html` |

---

## 4. Mobile Architecture (Capacitor Android)

- **Wrapper**: Capacitor 6+ Android container embedding the frontend assets.
- **Package ID**: `com.ecoplastic.app` (matches original decompiled APK identity).
- **Asset Sync**: Direct copy of `EcoPlastic_recovery_package/frontend/` into `android/app/src/main/assets/public/`.
- **Hardware Integration**:
  - Camera & File Picker for waste photo uploads and QR/barcode scanning.
  - Geolocation for locating nearest collection centers.
  - Network status listener for dynamic offline UI toggling.
