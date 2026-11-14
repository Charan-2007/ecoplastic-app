# EcoPlastic — Recovery Status & Incident Log

**Project ID**: `eco-plastic-11a69`  
**Plan**: Firebase Spark ($0 Tier)  
**Last Updated**: November 14, 2026  
**Active Phase**: Phase 4 — Cloud Firestore Database (STATUS: **SERVICES IMPLEMENTED & SECURITY TESTS PASSED — AWAITING CONSOLE RULES PUBLISH**)

---

## 1. Phase Status Summary

| Phase | Title | Status | Notes |
| :--- | :--- | :---: | :--- |
| **Phase 0** | Baseline & UI Approval | **COMPLETED** | Pristine backup preserved; Glisse Liquid Glass components validated across viewports; zero regressions. |
| **Phase 1** | Technical Audit & Architecture | **COMPLETED** | Complete mapping of 27 API endpoints, 4 roles, and 9 collections in `docs/firebase/`. |
| **Phase 2** | Project Setup & Configuration | **COMPLETED** | Modular CDN SDK (`v10.14.1`) configured in git-ignored `firebase-config.js`; template intact. |
| **Phase 3** | Authentication & RBAC | **COMPLETED** | Live Email/Password & Google Sign-In verified; role isolation (`resident` default, applicant status) operational; route protection active. |
| **Phase 4** | Cloud Firestore Database | **IN PROGRESS (95%)** | **Verified in `asia-south1`. 40/40 emulator security tests passed. 9 collection services & API adapter implemented and verified in browser.** Awaiting 1-click rules publish in console. |
| **Phase 5** | AI Waste Classification | **PENDING** | Depends on Phase 4 completion. |
| **Phase 6** | Offline & PWA Sync | **PENDING** | Depends on Phase 4 completion. |
| **Phase 7** | Android Build (Capacitor) | **PENDING** | Depends on Phase 4–6 completion. |

---

## 2. Setup Correction & Incident Record

### Context & Clarification
During Phase 4 Step 1 verification, API probes identified that the **Cloud Firestore API** (`firestore.googleapis.com`) was not enabled/provisioned on project `eco-plastic-11a69`. The project owner clarified that a **Firebase Realtime Database** instance was mistakenly created in the Firebase console instead of **Cloud Firestore**.

### Key Distinctions
- **Firebase Realtime Database (RTDB)**: A legacy, single JSON-tree hierarchical database accessed via `https://eco-plastic-11a69-default-rtdb.firebaseio.com`.
- **Cloud Firestore**: Google's modern, scalable, document-collection database featuring rich querying, ACID transactions, subcollections, and comprehensive declarative security rules (`firestore.rules`).

---

## 3. Mandatory Operational Guardrails

All development agents and processes must strictly enforce the following rules:

1. **Strict Database Separation**: Under no circumstances should the Realtime Database be treated as Cloud Firestore.
2. **Zero Test Interference**: Do NOT run Firestore collection, document, or transaction tests against Realtime Database.
3. **Rule Isolation**: Do NOT deploy `firestore.rules` to Realtime Database. `firestore.rules` is strictly dedicated to Cloud Firestore.
4. **Preservation of RTDB**: Do NOT delete, alter, or modify the existing Realtime Database instance in `eco-plastic-11a69`.
5. **Single Project Invariant**: Do NOT create another Firebase project. `eco-plastic-11a69` remains the single project for EcoPlastic.
6. **Architecture Invariant**: The nine-collection Cloud Firestore architecture defined in [FIRESTORE_SCHEMA.md](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/docs/firebase/FIRESTORE_SCHEMA.md) and [SECURITY_MATRIX.md](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/docs/firebase/SECURITY_MATRIX.md) is preserved without alteration:
   - `users`
   - `collectionCenters`
   - `deposits`
   - `pickupRequests`
   - `rewards`
   - `voucherRedemptions`
   - `events`
   - `eventRegistrations`
   - `auditLogs`
7. **Phase 4 Execution Gate**: Implementation of Phase 4 (Firestore services, emulator tests, rules deployment, page wiring) is **PAUSED** until the project owner explicitly confirms the creation of Cloud Firestore.
8. **Independent Verification Protocol**: Upon user confirmation, run an independent verification probe directly against `firestore.googleapis.com` and via the browser SDK to verify:
   - Cloud Firestore database exists with ID `(default)`
   - Verified regional location (e.g. `asia-south1` or `us-central1`)
   - Standard Native mode active
   - Security mode (Locked/Production mode)

---

## 4. Next Actions Once Cloud Firestore Is Created
1. Execute independent verification probe (`REST GET` on `databases/(default)` + browser client probe).
2. Report verified database existence, ID, and region to the user.
3. Resume Phase 4 Step 2:
   - Verify `firebase.json` and generate `firestore.indexes.json`.
   - Test `firestore.rules` in Firebase Local Emulator Suite.
   - Deploy security rules to `eco-plastic-11a69`.
4. Proceed to Steps 3–7 (Firestore Data Services, UI wiring, live verification).
