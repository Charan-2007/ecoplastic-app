# EcoPlastic — Phase 6 Implementation Plan
## Architecture, Integration Sequence, Dependencies, and Governance

> **STATUS:** ARCHITECTURE & PLANNING REVIEW ONLY — IMPLEMENTATION ON HOLD PENDING OWNER APPROVAL  
> **PROJECT:** `eco-plastic-11a69`  
> **FIREBASE MODE:** Cloud Firestore `(default)` | Region: `asia-south1` | Plan: Google Cloud Spark ($0.00 Free Tier)  
> **DATE:** November 14, 2026  

---

## 1. Executive Summary & Non-Negotiable Constraints

Phase 6 introduces three client-side capability extensions to the EcoPlastic application without modifying the zero-cost architecture or compromising the rigorous security model established in Phases 1–5:

1. **Stage 6.1 & 6.2 — AI-Assisted Recycling Scanner:** Client-side multimodal image classification using Firebase AI Logic via the Google Gemini Developer API (under strict App Check attestation and Google Spark free tier).
2. **Stage 6.3 — Dexie.js Offline Drafts & Queue:** Device-local IndexedDB persistence for resident drop-off deposits and pickup requests with deterministic deduplication and synchronization upon reconnection.
3. **Stage 6.4 — Capacitor Android Packaging:** Native Android wrapper around the existing 15-page vanilla HTML/CSS/JavaScript architecture preserving Glisse Apple Liquid Glass styling and navigation.
4. **Stage 6.5 — Acceptance & Regression Testing:** Comprehensive automated and manual verification ensuring all 94 existing security tests remain passing and zero unauthorized operations can occur.

### Mandatory Project Constraints & Guardrails

| Constraint | Enforcement Mechanism | Failure / Violation Consequence |
|---|---|---|
| **$0.00 Spark Tier Only** | No billing account linked; zero paid APIs; strictly no Blaze upgrade. | Hard stop. Any feature requiring Blaze is rejected. |
| **No Cloud Functions / Cloud Run** | 100% client-driven architecture with Firestore Security Rules enforcement. | Zero backend server overhead; zero hosting compute costs. |
| **No Firebase Cloud Storage** | Photographs processed ephemerally in-memory (canvas compression & base64). | Zero storage billing; zero user image persistence. |
| **No Live Data Tampering** | Live Firestore documents, users, deposits, and rewards remain untouched. | All write testing conducted against Firebase Local Emulator Suite. |
| **No Rules Weakening** | Existing atomic cross-document rules (`03b0cc4`) remain strictly intact. | Continuous execution of the 94-test security regression suite. |
| **AI Advisory Only** | AI results can **never** award points, verify deposits, or modify Firestore. | Hard client/rules boundary: AI suggestions require manual user confirmation. |
| **Scale Trust Assumption** | Approved depot partners are trusted to input the certified scale weight for MVP. | Application does not interface directly with physical scale hardware. |
| **Offline Scope Limitation** | Offline queue is strictly restricted to resident deposit/pickup drafts. | Verification, point minting, and voucher redemption require live online Firestore transactions. |

---

## 2. Mandatory Repository Preflight Audit

Prior to proposing any implementation steps, an independent inspection of the current repository state, toolchains, and dependencies was conducted.

### 2.1 Git Branch & Commit Verification

- **Current Branch:** `feat/liquid-glass-refinement`
- **Latest Commit:** `4af267e` (*feat(ui): enable interactive mouse hover and drag-based sliding for top navigation bar*)
- **Key Historic Commit Verifications:**
  - `03b0cc4` (**VERIFIED PRESENT**): *fix(security): resolve points authorization conflict and atomic voucher/deposit validation*
  - `7a7abe9` (**VERIFIED PRESENT**): *docs(qa): add final acceptance addendum and complete visual audit (60/60 passed)*
  - `3f8b458` (**VERIFIED PRESENT**): *test(acceptance): complete final application acceptance test (77/77 checks passed)*
  - `e77c458` (**VERIFIED PRESENT**): *feat(ui): implement fluid liquid glass sliding nav bar and Image 2 color palette*
  - `df3034d` (**VERIFIED PRESENT**): *fix(ui): resolve segmented control thumb z-index layering and restore active label visibility*
- **Working Tree:** Clean; zero uncommitted application code changes.

### 2.2 Host Toolchain & Runtime Audit

```text
Node.js:          v24.20.0 (Installed & operational)
npm:              11.19.0 (Installed & operational)
esbuild:          ^0.28.2 (Installed in package.json & node_modules)
Java (JDK):       NOT INSTALLED / Not on PATH
Gradle:           NOT INSTALLED / Not on PATH
Android Studio:   NOT INSTALLED / Not on PATH
Android SDK:      NOT INSTALLED / Not on PATH
```

> [!WARNING] **Android Toolchain Prerequisite for Stage 6.4:**  
> The current Windows development environment lacks OpenJDK and the Android SDK. While web packaging, copying scripts, and `capacitor.config.json` can be authored and validated, building native Android debug APKs (`npx cap build android` / Gradle) requires the project owner to install OpenJDK 17 and Android Studio on their workstation (detailed in [`docs/PHASE6_OWNER_ACTIONS.md`](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/docs/PHASE6_OWNER_ACTIONS.md)).

### 2.3 Firebase SDK Version & Dependency Strategy

- **Currently Loaded Version:** Modular CDN SDK `10.14.1` (imported in `frontend/js/firebase-config.js`, `frontend/js/auth-service.js`, `frontend/js/services/firestore-db.js`).
- **CDN Preflight Check Results:**
  - `https://www.gstatic.com/firebasejs/10.14.1/firebase-app-check.js` $\rightarrow$ **200 OK** (Available)
  - `https://www.gstatic.com/firebasejs/10.14.1/firebase-ai.js` $\rightarrow$ **404 Not Found** (Does not exist in v10)
  - `https://www.gstatic.com/firebasejs/11.4.0/firebase-vertexai.js` $\rightarrow$ **200 OK** (Available in v11)
  - `https://cdn.jsdelivr.net/npm/dexie@4.0.11/dist/dexie.mjs` $\rightarrow$ **200 OK** (Available)
- **Dependency Strategy:**
  1. **Firebase Core (Auth & Firestore):** Continue using the stable, verified `10.14.1` CDN modular imports for the existing 15 pages to guarantee zero regression on existing authentication and database services.
  2. **Firebase AI Logic:** Bundle the modern `@firebase/ai` (or `@firebase/vertexai`) client module using the repository's existing local `esbuild` toolchain into a self-contained bridge: `frontend/js/ai-logic-bundle.js`. This guarantees offline caching, eliminates CDN version conflicts, and ensures seamless execution without external bundle drift.
  3. **Dexie.js:** Vend via an ESM import from `frontend/js/libs/dexie.min.js` (locally cached vendor file) or unpkg/jsdelivr CDN fallback, preventing network installation failures.

---

## 3. Stage 6.1 — Firebase AI Logic & App Check Architecture

### 3.1 Model Evaluation: `gemini-3.8-flash` vs. `gemini-4-hydrogen`

A rigorous evaluation of Google Gemini model candidates was conducted against current official Google documentation:

```mermaid
flowchart TD
    Candidate{"Model Candidate Evaluation"}
    Candidate -->|"gemini-3.8-flash"| M1["Official Gemini Developer API Model"]
    Candidate -->|"gemini-4-hydrogen"| M2["Hypothetical / Unverified String"]
    
    M1 --> M1_Audit["Multimodal (Text + Vision)<br/>Latency: ~600ms avg<br/>Spark Eligible: Free Tier<br/>Rate: 15 RPM / 1M TPM / 1500 RPD"]
    M1_Audit --> M1_Status["STATUS: APPROVED FOR CONFIGURATION"]
    
    M2 --> M2_Audit["Not found in Gemini SDK/APIs<br/>Yields 404 Model Not Found<br/>Fictitious naming pattern"]
    M2_Audit --> M2_Status["STATUS: REJECTED"]
```

| Evaluation Criteria | `gemini-3.8-flash` | `gemini-4-hydrogen` |
|---|---|---|
| **Official Documentation** | **Verified:** Core production model in Google Gen AI SDK. | **Rejected:** Does not exist in any official Google documentation. |
| **No-Billing / Spark Eligibility** | **Eligible:** Available under Gemini Developer API free tier. | **Ineligible:** Cannot be resolved or provisioned. |
| **Multimodal Vision** | **Yes:** High accuracy on packaging, symbols, plastic grain, labels. | **N/A** |
| **Rate Limit / Quotas** | 15 requests/minute (RPM), 1,000,000 tokens/minute (TPM), 1,500 RPD. | **N/A** |
| **Cost** | **$0.00** (Free Tier). | **N/A** |
| **Architectural Decision** | **Selected** as default configurable model. | **Explicitly Rejected.** |

### 3.2 Centrally Configurable Model Identifier

To prevent vendor lock-in or future deprecation disruption, model selection is decoupled from application code:

```javascript
// frontend/js/services/ai-config.js
export const AI_CONFIG = {
  PROVIDER: 'gemini-developer-api',
  MODEL_NAME: window.ECOPLASTIC_CONFIG?.AI_MODEL || 'gemini-3.8-flash',
  MAX_OUTPUT_TOKENS: 512,
  TEMPERATURE: 0.2, // Low temperature for factual, deterministic classification
  TOP_P: 0.8,
  APP_CHECK_ENABLED: true
};
```

### 3.3 App Check Enforcement Architecture

As of November 2, 2026, Firebase AI Logic requires App Check enforcement to prevent unauthorized clients from hijacking API quotas.

```mermaid
sequenceDiagram
    autonumber
    actor User as Resident Client
    participant App as EcoPlastic Web/App
    participant AC as App Check Provider
    participant AI as Firebase AI Logic (Gemini API)
    
    rect rgb(240, 248, 255)
    Note over User,AC: Environment Attestation
    alt Local Development / Testing
        App->>AC: Send Debug Token (FIREBASE_APPCHECK_DEBUG_TOKEN)
        AC-->>App: Return Valid Debug Attestation Token
    else Production Web
        App->>AC: reCAPTCHA Enterprise Assessment
        AC-->>App: Return Valid reCAPTCHA Attestation Token
    else Android Capacitor
        App->>AC: Native Play Integrity Bridge Token
        AC-->>App: Return Valid Play Integrity Attestation Token
    end
    end
    
    rect rgb(255, 250, 240)
    Note over App,AI: Verified API Inference
    App->>AI: generateContent(imagePart, prompt) + App Check Header
    alt Attestation Valid & Quota Available
        AI-->>App: 200 OK: Structured JSON Polymer Suggestion
    else Quota Exhausted / Token Invalid
        AI-->>App: 403 / 429 Error
        App-->>User: Graceful Fallback: "AI scanner temporarily unavailable. Please select polymer manually."
    end
    end
```

#### Provider Strategy by Environment

1. **Local Development & CI:**
   - Provider: `CustomProvider` or `DebugAppCheckProviderFactory`.
   - Setup: Set `self.FIREBASE_APPCHECK_DEBUG_TOKEN = true` in local development mode.
   - Token Management: Token generated in DevTools console must be registered once by the owner in Firebase Console under **App Check > Apps > Manage debug tokens**.
   - **Critical Rule:** Debug tokens are strictly blocked in production builds.
2. **Production Web:**
   - Provider: `ReCaptchaEnterpriseProvider`.
   - Cost Control: reCAPTCHA Enterprise provides 10,000 free assessments per month on Google Cloud, perfectly fitting the Spark tier.
   - Quota Guard: When assessments exceed 10,000, App Check fails safely to client manual fallback without triggering billing.
3. **Android Capacitor Application:**
   - Architecture: In a native Android WebView, JavaScript cannot directly call Google Play Services to generate Play Integrity attestation tokens.
   - Solution: Use `@capacitor-firebase/app-check` (native bridge) to obtain the native Android Play Integrity token, or configure an authorized Capacitor domain token.

---

## 4. Stage 6.2 — AI-Assisted Recycling Scanner

### 4.1 UI Integration Point

The recycling scanner will be integrated directly into `frontend/deposit.html` within the existing **Recycle Hub** interface as an interactive Glisse Liquid Glass modal/card:

```text
[Recycle Hub Navigation: Drop-off Map | Scan & Deposit | Doorstep Pickup]
  └── #recycle-hub-subnav
      └── [Scan & Deposit Tab]
          ├── Camera / Photo Upload Zone (Drag-and-drop or Snapshot)
          ├── Real-time Compression & Privacy Preview
          ├── AI Analysis Card (Animated Glass Pulse Indicator)
          ├── Structured Result Breakdown (Polymer Badge, Instructions)
          └── Manual Confirmation Selector (Pre-fills #plasticType)
```

### 4.2 End-to-End Image Scanning Pipeline

```mermaid
flowchart LR
    A["User Selects / Takes Photo"] --> B["Client File Validation<br/>(JPEG, PNG, WebP < 10MB)"]
    B --> C["Client Canvas Resize<br/>(Max 1024x1024, ~150KB)"]
    C --> D["EXIF & Metadata Stripped<br/>(In-Memory Canvas Export)"]
    D --> E["Gemini Multimodal API<br/>(Base64 Inline Data)"]
    E --> F["Structured JSON Schema Validation"]
    F --> G["Display Suggestion & Confidence"]
    G --> H["Manual User Confirmation<br/>(User Sets Final Polymer)"]
```

### 4.3 Polymer Classification Schema Alignment

The output schema directly mirrors the application's established polymer categories defined in `deposit.html` and `deposits-service.js`:

```javascript
import { Schema, SchemaType } from 'firebase/ai';

export const RecyclingAnalysisSchema = Schema.object({
  polymerCode: Schema.enum(['PET', 'HDPE', 'LDPE', 'PP', 'PS', 'Other']),
  commonName: Schema.string(),
  resinIdentificationNumber: Schema.integer(), // 1 to 7
  confidenceScore: Schema.number(), // 0.0 to 1.0
  isClearIdentification: Schema.boolean(),
  detectedFeatures: Schema.array(Schema.string()),
  preparationInstructions: Schema.string(),
  alternativePossibilities: Schema.array(Schema.string())
});
```

### 4.4 Mandatory AI Safety & Ethics Rules

1. **Advisory Labeling:** Every output must display the badge: `[AI ESTIMATE — VERIFY BEFORE SUBMISSION]`.
2. **Ambiguity Handling:** If `isClearIdentification === false` or `confidenceScore < 0.65`, the system displays: *"Material unclear from photograph. Please inspect the resin code on the container and select manually."*
3. **Weight Prohibition:** The AI model **must never** attempt to guess, estimate, or calculate weight from photographs. Weight estimation is strictly user-provided; physical weight is strictly verified by depot scales.
4. **Zero Automatic Firestore Writes:** The AI scanner output never calls `addDoc()`, never mints points, and never updates user profiles. It only populates form field `#plasticType`.
5. **No Image Persistence:** Photos are processed in client volatile memory. Neither Firebase Cloud Storage nor Firestore documents ever store user photographs.
6. **Privacy Notice & Consent:** Prior to photo analysis, users must check a one-time consent: *"Photographs are analyzed by Google Gemini to identify recycling symbols. Photos are not saved to EcoPlastic servers. Avoid including faces or personal information."*

---

## 5. Stage 6.3 — Dexie.js Offline Drafts & Queue

### 5.1 Architecture: Dexie.js vs. Firestore Persistence

```mermaid
flowchart TD
    subgraph ClientDevice ["Client Device (IndexedDB)"]
        D_Drafts["Dexie.js: depositDrafts Table<br/>(id, userId, status, payload, createdAt)"]
        D_Queue["Dexie.js: pickupDrafts Table<br/>(id, userId, status, payload, createdAt)"]
    end
    
    subgraph SyncEngine ["Application Sync Engine"]
        NetworkCheck{"Online & Authenticated?"}
        Deduplicator["Idempotency Filter<br/>(clientDraftId == id)"]
    end
    
    subgraph LiveCloud ["Live Cloud Firestore (asia-south1)"]
        FS_Deposits["/deposits/{depositId}"]
        FS_Pickups["/pickupRequests/{pickupId}"]
        FS_Rules["Firestore Security Rules (03b0cc4)"]
    end
    
    D_Drafts --> NetworkCheck
    D_Queue --> NetworkCheck
    NetworkCheck -->|Yes| Deduplicator
    Deduplicator --> FS_Rules
    FS_Rules -->|Authorized| FS_Deposits
    FS_Rules -->|Authorized| FS_Pickups
    NetworkCheck -->|No| D_Drafts
```

> [!IMPORTANT] **Why Firestore Native Persistence Alone is Insufficient:**  
> Firestore's built-in `persistentLocalCache` caches query results and buffers uncommitted writes. However, if an unauthenticated user or guest queues a deposit while offline, raw Firestore writes can generate confusing error states or security rule rejections upon reconnect.  
> **Dexie.js** provides an explicit, application-controlled draft management layer that displays discrete lifecycle badges (`Local Draft`, `Queued for Sync`, `Syncing...`, `Submitted`, `Needs Attention`) and isolates data between different user accounts on shared devices.

### 5.2 Dexie Database Schema

```javascript
// frontend/js/services/offline-store.js
import Dexie from 'dexie';

export const offlineDb = new Dexie('EcoPlasticOfflineDB');

offlineDb.version(1).stores({
  depositDrafts: 'id, userId, status, clientDraftId, createdAt, updatedAt',
  pickupDrafts: 'id, userId, status, clientDraftId, createdAt, updatedAt',
  syncQueue: 'id, type, draftId, retryCount, lastAttemptAt'
});
```

### 5.3 Draft Lifecycle States

| State | Badge | Description | Allowed Actions |
|---|---|---|---|
| `DRAFT` | `[LOCAL DRAFT]` | Saved on local device; user is still editing. | Edit, Delete, Submit to Queue |
| `QUEUED` | `[SYNC PENDING]` | User finalized form offline; waiting for network. | Cancel Queue, Edit |
| `SYNCING` | `[SYNCING...]` | Connection restored; submitting to Firestore. | Read-only |
| `SUBMITTED` | `[CONFIRMED]` | Confirmed by Firestore; document ID assigned. | View Deposit Slip, Dismiss |
| `NEEDS_ATTENTION` | `[ACTION REQUIRED]` | Validation or security error (e.g. depot closed). | Edit & Resubmit, Delete |

### 5.4 Deduplication & Multi-User Isolation

1. **Deterministic Idempotency Key:** Each draft is assigned a UUIDv4 `clientDraftId`. When syncing, `deposits-service.js` checks whether a deposit with that `clientDraftId` already exists for the current user in Firestore before creating a new document.
2. **Multi-User Account Isolation:** Every Dexie query filters strictly on `userId === auth.currentUser.uid`. If User A logs out and User B logs in on the same browser/tablet, User A's drafts are invisible to User B.
3. **No Auth Token Storage:** Dexie **never** stores passwords, ID tokens, or refresh tokens. Authentication is strictly managed by Firebase Auth's secure storage.

---

## 6. Stage 6.4 — Capacitor Android Packaging

### 6.1 Architectural Reality: Vanilla Multi-Page Application

EcoPlastic is composed of 15 standalone HTML pages (`index.html`, `dashboard.html`, `deposit.html`, `pickup.html`, `rewards.html`, `events.html`, `profile.html`, `centers.html`, `partner.html`, `business.html`, `admin.html`, `login.html`, `signup.html`, `about.html`, `glass-lab.html`), styled with pure CSS and enhanced with Glisse React micro-components.

Capacitor seamlessly supports multi-page HTML applications without requiring a single-page React rebuild, provided file paths and navigation comply with Android WebView origins.

### 6.2 Build & Asset Synchronization Pipeline

```mermaid
flowchart LR
    Src["EcoPlastic_recovery_package/frontend/"] --> Build["scripts/sync-capacitor.js"]
    Build --> Dest["capacitor-app/www/"]
    Dest --> CapSync["npx cap sync android"]
    CapSync --> AndroidAssets["android/app/src/main/assets/public/"]
```

#### Asset Copy Script (`scripts/sync-capacitor.js`)

1. Validates that all 15 HTML files, `css/`, `js/`, and asset folders exist.
2. Copies all frontend resources into `capacitor-app/www/`.
3. Normalizes all absolute root paths (`href="/dashboard.html"`) to relative paths (`href="dashboard.html"`) to ensure seamless navigation under the Android `capacitor://localhost` origin.
4. Generates an asset audit log to guarantee zero missing CSS or JavaScript bundles.

### 6.3 Capacitor Configuration & Proposed App ID

```json
{
  "appId": "org.ecoplastic.app",
  "appName": "EcoPlastic",
  "webDir": "www",
  "server": {
    "androidScheme": "https",
    "cleartext": false
  },
  "android": {
    "allowMixedContent": false,
    "captureInput": true,
    "webContentsDebuggingEnabled": false
  }
}
```

> [!NOTE] **Owner Action Required:**  
> The application ID `org.ecoplastic.app` is proposed. The project owner must confirm or customize this ID in [`docs/PHASE6_OWNER_ACTIONS.md`](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/docs/PHASE6_OWNER_ACTIONS.md) before native project generation.

### 6.4 Native Android Hardware & Runtime Capabilities

- **Android Hardware Back Button:** Handled via `@capacitor/app`:
  ```javascript
  import { App } from '@capacitor/app';
  App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) window.history.back();
    else App.exitApp();
  });
  ```
- **Camera & File Selection:** In Android WebView, standard HTML `<input type="file" accept="image/*" capture="environment">` invokes Android's native file/camera selector automatically via `WebChromeClient`.
- **Firebase Auth Persistence:** Modern Android WebViews support IndexedDB and `localStorage`, ensuring Firebase Auth sessions persist across app restarts without custom native auth bridges.

---

## 7. Stage 6.5 — Acceptance and Regression Testing Plan

### 7.1 Testing Matrix by Functional Pillar

| Pillar | Test Scenario | Expected Outcome | Verification Tool |
|---|---|---|---|
| **AI Scanner** | Valid photo of clear PET water bottle | Suggests `PET #1`, confidence > 85%, prep guidance, pre-fills form. | Headless Chrome CDP / Live UI |
| **AI Scanner** | Corrupt / non-image file upload | Client validation rejects with: *"Please select a valid image file."* | Browser DOM Test |
| **AI Scanner** | Obscured / non-plastic item | Low confidence (< 0.65), advises manual polymer identification. | Mock / Live Inference |
| **AI Scanner** | Network failure / offline state | Gracefully disables AI button; manual selector remains fully functional. | Network Emulation |
| **AI Scanner** | App Check attestation failure | Rejects inference; displays safe user fallback without crashing. | Mock 403 Injection |
| **AI Scanner** | Quota limit reached (15 RPM / 10k AC) | Informs user AI is temporarily busy; manual deposit continues. | Quota Simulation |
| **AI Security** | Direct inspection of Firestore writes | Zero writes to `/deposits` or `/users` triggered by AI service. | Firestore Rules Unit Tests |
| **Offline** | Resident creates deposit while offline | Saved in Dexie as `QUEUED`; intake slip marked `[PENDING SYNC]`. | Offline Network Simulation |
| **Offline** | Browser refreshed while offline | Queued draft survives page reload with 100% data fidelity. | IndexedDB Audit |
| **Offline** | Reconnection to network | Background sync triggers; deposit submitted; Firestore returns code. | Online Event Dispatcher |
| **Offline** | Duplicate sync prevention | `clientDraftId` matches; server rejects duplicate; single record created. | Idempotency Audit |
| **Offline** | Partner deposit verification offline | **STRICTLY BLOCKED:** Partner console requires live online connection. | Security Rules Assertions |
| **Security** | 94 existing security tests | **100% PASS (94/94):** Zero regressions on points, vouchers, or roles. | Firebase Emulator Suite |
| **Security** | Direct points write in offline payload | **STRICTLY BLOCKED** by Firestore Security Rules `03b0cc4`. | Rules Unit Testing |
| **Android** | All 15 HTML pages load in WebView | Flawless navigation; zero 404 assets; Glisse Liquid Glass intact. | Android Device / Emulator |
| **Android** | Android back button behavior | Navigates history backward; exits app gracefully on root page. | Capacitor Event Test |

---

## 8. Implementation Sequence & Stop/Go Decision Gates

Implementation must proceed in strict linear sequence with explicit owner approval gates between stages:

```mermaid
flowchart TD
    Plan["Phase 6 Architecture Review (CURRENT)"] --> Gate0{"Gate 0: Owner Approval of Implementation Plan"}
    Gate0 -->|Approved| S1["Stage 6.1: Firebase AI Logic & App Check Setup"]
    S1 --> Gate1{"Gate 1: Verify Zero Cost & App Check Debug Token"}
    Gate1 -->|Passed| S2["Stage 6.2: Recycle Hub AI Scanner Integration"]
    S2 --> Gate2{"Gate 2: Verify AI Advisory Boundaries & Fallbacks"}
    Gate2 -->|Passed| S3["Stage 6.3: Dexie.js Offline Drafts & Sync Queue"]
    S3 --> Gate3{"Gate 3: Verify Idempotency & 94 Security Tests"}
    Gate3 -->|Passed| S4["Stage 6.4: Capacitor Android Web Packaging"]
    S4 --> Gate4{"Gate 4: Verify Local HTML Routing & Native Assets"}
    Gate4 -->|Passed| S5["Stage 6.5: End-to-End Acceptance Sign-Off"]
```

### Explicit Stop/Go Criteria

- **Gate 0 (Current):** Owner must review and approve `docs/PHASE6_IMPLEMENTATION_PLAN.md`, `docs/PHASE6_COST_AND_SECURITY_MATRIX.md`, and `docs/PHASE6_OWNER_ACTIONS.md`.
- **Gate 1:** Zero billable APIs enabled; App Check debug provider operational on `localhost:5500`.
- **Gate 2:** AI scanner operates as pure suggestion; manual polymer selection preserved; zero direct database writes from AI.
- **Gate 3:** All 94 security emulator tests pass; zero offline deposit verifications permitted.
- **Gate 4:** Owner has configured Android Studio/JDK environment before running native APK builds.
