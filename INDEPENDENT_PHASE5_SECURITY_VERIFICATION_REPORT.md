# EcoPlastic — Independent Phase 5 Security Verification Report

**Target Firebase Project**: `eco-plastic-11a69`  
**Database**: `(default)` (Cloud Firestore Standard Edition)  
**Verification Environment**: Firebase Firestore Emulator Suite (Port 8085, JRE 21, `firebase-tools` v15.36.0)  
**Remediation Commit**: [`03b0cc4`](https://github.com/charan/EcoPlastic/commit/03b0cc4) (`fix(security): resolve points authorization conflict and atomic voucher/deposit validation`)  
**Current HEAD Commit**: [`e77c458`](https://github.com/charan/EcoPlastic/commit/e77c458) (`feat(ui): implement fluid liquid glass sliding nav bar and Image 2 color palette`)  
**Audit Date**: November 14, 2026  

---

## 1. Executive Summary & Safety Compliance

This independent security verification audits the Cloud Firestore security rules ([firestore.rules](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/firestore.rules)) and client service transaction implementations ([rewards-service.js](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/frontend/js/services/rewards-service.js) and [deposits-service.js](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/frontend/js/services/deposits-service.js)) following remediation commit `03b0cc4`.

### Strict Safety Constraints Enforced
- **Zero Live Mutations**: No writes, updates, deletions, or schema changes were performed on the live `eco-plastic-11a69` Cloud Firestore database.
- **Zero Admin Role Elevations**: The live administrator account was not modified or elevated.
- **Zero Billable Services**: Blaze billing was NOT activated. The project remains on the \$0.00 Spark tier with zero Cloud Functions or paid APIs.
- **Phase 6 Remains on Hold**: Gemini AI integration, Dexie.js offline synchronization, and Capacitor Android builds remain completely suspended.
- **UI Preservation**: All Glisse UI components, responsive layouts (0px horizontal overflow), and fluid sliding nav bars remain intact.
- **100% Emulator Isolation**: All 33 security tests were executed strictly against local Firestore Emulator instances.

### Test Results Summary
- **Rule Unit Adversarial Suite**: **26 / 26 PASS (100%)**
- **Real Service Integration & Concurrency Suite**: **7 / 7 PASS (100%)**
- **Combined Security Verification**: **33 / 33 PASS (100%)**

---

## 2. Authentication Test Method Audit

### Inspection of Test Framework & `@firebase/rules-unit-testing`
- **Dependency Status**: The `@firebase/rules-unit-testing` library is **not installed** in `package.json` or `node_modules/`. Attempting to install it via `npm install` fails with `npm error code ECONNRESET` due to sandbox outbound network restrictions preventing external registry downloads.
- **Emulator Authentication Protocol**: The Firebase Firestore Emulator natively implements RFC 7519 unsigned JSON Web Tokens (`alg: "none"`). When requests are dispatched via the REST or gRPC interface with the header `Authorization: Bearer <unsigned_jwt>`, the emulator extracts the payload claims:
  ```json
  {
    "sub": "<uid>",
    "user_id": "<uid>",
    "email": "<email>",
    "aud": "eco-plastic-11a69",
    "iss": "https://securetoken.google.com/eco-plastic-11a69",
    "iat": 1700000000,
    "exp": 1700003600
  }
  ```
- **Security Rule Context Mapping**:
  - `request.auth.uid`: Populated directly from `sub` / `user_id`.
  - `request.auth.token.email`: Populated directly from `email`.
  - Unauthenticated requests omit the `Authorization` header, resulting in `request.auth == null`.
- **Privilege Separation During Testing**:
  - `Authorization: Bearer owner` was used **strictly for initial fixture seeding** (creating mock users, collection centers, and initial stock).
  - **No test assertion ever utilized the owner token** to validate user authorization. Every adversarial test was evaluated against real resident, partner, business, or unauthenticated tokens.

---

## 3. Voucher Redemption Rules Audit & Adversarial Matrix

### Exact Rule Excerpts & Line Numbers
In [firestore.rules](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/firestore.rules):

```firestore
// lines 47-63: Validates atomic voucher redemption points deduction on user doc
function isValidVoucherRedemptionUserUpdate(userId) {
  let diff = request.resource.data.diff(resource.data);
  let redId = request.resource.data.lastRedemptionId;
  let redDoc = getAfter(/databases/$(database)/documents/voucherRedemptions/$(redId)).data;
  let oldPts = resource.data.residentProfile.points;
  let newPts = request.resource.data.residentProfile.points;
  
  return isSelf(userId)
    && diff.affectedKeys().hasOnly(['residentProfile', 'lastRedemptionId', 'updatedAt'])
    && request.resource.data.residentProfile.diff(resource.data.residentProfile).affectedKeys().hasOnly(['points'])
    && existsAfter(/databases/$(database)/documents/voucherRedemptions/$(redId))
    && !exists(/databases/$(database)/documents/voucherRedemptions/$(redId))
    && redDoc.userId == userId
    && redDoc.pointsSpent > 0
    && oldPts >= redDoc.pointsSpent
    && newPts == oldPts - redDoc.pointsSpent;
}

// lines 90-104: Validates atomic reward stock decrement during voucher redemption
function isValidRewardStockDecrement(rewardId) {
  let diff = request.resource.data.diff(resource.data);
  let redId = request.resource.data.lastRedemptionId;
  let redDoc = getAfter(/databases/$(database)/documents/voucherRedemptions/$(redId)).data;

  return isAuthenticated()
    && diff.affectedKeys().hasOnly(['stock', 'lastRedemptionId'])
    && resource.data.stock > 0
    && request.resource.data.stock == resource.data.stock - 1
    && existsAfter(/databases/$(database)/documents/voucherRedemptions/$(redId))
    && !exists(/databases/$(database)/documents/voucherRedemptions/$(redId))
    && redDoc.rewardId == rewardId
    && redDoc.userId == request.auth.uid
    && (resource.data.get('costPoints', 0) == redDoc.pointsSpent || resource.data.get('pointsCost', 0) == redDoc.pointsSpent);
}

// lines 198-218: Immutable Voucher Redemptions Collection
match /voucherRedemptions/{redemptionId} {
  allow read: if isAuthenticated() && (
    resource.data.userId == request.auth.uid ||
    resource.data.businessId == request.auth.uid ||
    isAdmin()
  );
  
  allow create: if isAuthenticated()
    && request.resource.data.userId == request.auth.uid
    && request.resource.data.pointsSpent > 0
    && get(/databases/$(database)/documents/rewards/$(request.resource.data.rewardId)).data.stock > 0
    && getAfter(/databases/$(database)/documents/rewards/$(request.resource.data.rewardId)).data.stock == get(/databases/$(database)/documents/rewards/$(request.resource.data.rewardId)).data.stock - 1
    && getAfter(/databases/$(database)/documents/rewards/$(request.resource.data.rewardId)).data.lastRedemptionId == redemptionId
    && (get(/databases/$(database)/documents/rewards/$(request.resource.data.rewardId)).data.get('costPoints', 0) == request.resource.data.pointsSpent || get(/databases/$(database)/documents/rewards/$(request.resource.data.rewardId)).data.get('pointsCost', 0) == request.resource.data.pointsSpent)
    && get(/databases/$(database)/documents/users/$(request.auth.uid)).data.residentProfile.points >= request.resource.data.pointsSpent
    && getAfter(/databases/$(database)/documents/users/$(request.auth.uid)).data.residentProfile.points == get(/databases/$(database)/documents/users/$(request.auth.uid)).data.residentProfile.points - request.resource.data.pointsSpent
    && getAfter(/databases/$(database)/documents/users/$(request.auth.uid)).data.lastRedemptionId == redemptionId;

  allow update, delete: if false; // Append-only immutable vouchers
}
```

### Service Implementation
In [frontend/js/services/rewards-service.js](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/frontend/js/services/rewards-service.js#L88-L162), `redeemReward(rewardId, userId)` executes an atomic `runTransaction(db, async (transaction) => { ... })` that reads stock and user points, and bundles the reward stock decrement, user points deduction, and `voucherRedemptions` creation with matched `lastRedemptionId` pointers in a single atomic commit.

### Adversarial Test Outcomes (Section A)

| Test ID | Scenario Description | Expected Outcome | Actual Outcome | Status | Invariant Verified |
|---|---|---|---|---|---|
| **V1** | Valid atomic voucher redemption | ALLOWED (HTTP 200) | HTTP 200 | **PASS** | Valid Control Transaction |
| **V2** | Redemption with another user's UID (spoofing Bob) | DENIED (HTTP 403) | HTTP 403 | **PASS** | `redDoc.userId == userId && isSelf(userId)` |
| **V3** | Redemption referencing mismatched `rewardId` | DENIED (HTTP 403) | HTTP 403 | **PASS** | `redDoc.rewardId == rewardId` |
| **V4** | Incorrect `pointsSpent` (underpayment attack: 10 vs 40) | DENIED (HTTP 403) | HTTP 403 | **PASS** | `reward.costPoints == redDoc.pointsSpent` |
| **V5** | Reducing stock by $\ge$ 2 in single redemption | DENIED (HTTP 403) | HTTP 403 | **PASS** | `request.resource.stock == resource.stock - 1` |
| **V6** | Replay / Updating existing voucher record | DENIED (HTTP 403) | HTTP 403 | **PASS** | `allow update, delete: if false` |
| **V7** | Reusing old `lastRedemptionId` from previous transaction | DENIED (HTTP 403) | HTTP 403 | **PASS** | `!exists(voucherRedemptions/{redId})` |
| **V8** | Creating redemption without user points deduction | DENIED (HTTP 403) | HTTP 403 | **PASS** | `getAfter(users).points == points - cost` |
| **V9** | Deducting points without creating voucher document | DENIED (HTTP 403) | HTTP 403 | **PASS** | `existsAfter(voucherRedemptions/{redId})` |
| **V10** | Sneaking role escalation / extra fields into commit | DENIED (HTTP 403) | HTTP 403 | **PASS** | `diff.affectedKeys().hasOnly(['residentProfile', ...])` |

---

## 4. Deposit Points Awarding Rules Audit & Limitations

### Exact Rule Excerpts & Line Numbers
In [firestore.rules](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/firestore.rules):

```firestore
// lines 66-87: Validates atomic deposit verification points crediting on user doc
function isValidDepositVerificationUserUpdate(userId) {
  let diff = request.resource.data.diff(resource.data);
  let depId = request.resource.data.lastVerifiedDepositId;
  let depBefore = get(/databases/$(database)/documents/deposits/$(depId)).data;
  let depAfter = getAfter(/databases/$(database)/documents/deposits/$(depId)).data;
  let oldPts = resource.data.residentProfile.get('points', 0);
  let newPts = request.resource.data.residentProfile.get('points', 0);
  let oldWeight = resource.data.residentProfile.get('totalRecycledKg', 0);
  let newWeight = request.resource.data.residentProfile.get('totalRecycledKg', 0);
  
  return isApprovedPartner()
    && getUserData().partnerProfile.centerId == depBefore.centerId
    && depBefore.userId == userId
    && depBefore.status == 'pending'
    && depAfter.status == 'verified'
    && depAfter.verifiedBy == request.auth.uid
    && depAfter.pointsAwarded > 0
    && newPts == oldPts + depAfter.pointsAwarded
    && newWeight == oldWeight + depAfter.verifiedWeightKg
    && diff.affectedKeys().hasOnly(['residentProfile', 'lastVerifiedDepositId', 'updatedAt'])
    && request.resource.data.residentProfile.diff(resource.data.residentProfile).affectedKeys().hasOnly(['points', 'totalRecycledKg', 'co2ReducedKg']);
}

// lines 136-166: Deposits Collection Rules
match /deposits/{depositId} {
  allow read: if isAuthenticated() && (
    resource.data.userId == request.auth.uid ||
    (isApprovedPartner() && resource.data.centerId == getUserData().partnerProfile.centerId) ||
    isAdmin()
  );
  allow create: if isAuthenticated() 
    && request.resource.data.userId == request.auth.uid 
    && request.resource.data.status == 'pending';
  
  allow update: if isAuthenticated() && (
    isAdmin() ||
    (isApprovedPartner() 
      && resource.data.centerId == getUserData().partnerProfile.centerId
      && resource.data.status == 'pending'
      && request.resource.data.status in ['verified', 'rejected']
      && request.resource.data.verifiedBy == request.auth.uid
      && (
        request.resource.data.status == 'rejected' ||
        (
          request.resource.data.status == 'verified'
          && request.resource.data.pointsAwarded > 0
          && getAfter(/databases/$(database)/documents/users/$(resource.data.userId)).data.residentProfile.points == get(/databases/$(database)/documents/users/$(resource.data.userId)).data.residentProfile.points + request.resource.data.pointsAwarded
          && getAfter(/databases/$(database)/documents/users/$(resource.data.userId)).data.lastVerifiedDepositId == depositId
        )
      )
    )
  );
  allow delete: if isAdmin();
}
```

### Adversarial Test Outcomes (Section B)

| Test ID | Scenario Description | Expected Outcome | Actual Outcome | Status | Invariant Verified |
|---|---|---|---|---|---|
| **D1** | Valid atomic deposit verification by assigned partner | ALLOWED (HTTP 200) | HTTP 200 | **PASS** | Valid Control Verification |
| **D2** | Resident directly creating pre-verified deposit with points | DENIED (HTTP 403) | HTTP 403 | **PASS** | `request.resource.status == 'pending'` |
| **D3** | Resident directly incrementing own points balance | DENIED (HTTP 403) | HTTP 403 | **PASS** | `points` excluded from whitelisted profile updates |
| **D4** | Unassigned partner (Center Beta) verifying Center Alpha deposit | DENIED (HTTP 403) | HTTP 403 | **PASS** | `partnerProfile.centerId == depBefore.centerId` |
| **D5** | Partner awarding points without exact matching ledger credit | DENIED (HTTP 403) | HTTP 403 | **PASS** | `newPts == oldPts + depAfter.pointsAwarded` |
| **D6** | Repeated verification of already verified deposit (Double credit) | DENIED (HTTP 403) | HTTP 403 | **PASS** | `depBefore.status == 'pending'` |
| **D7** | Altering unrelated user fields (e.g. name, role) during verification | DENIED (HTTP 403) | HTTP 403 | **PASS** | `diff.affectedKeys().hasOnly(['residentProfile', ...])` |

### Technical Assessment: Limitations of Client-Side Points Calculation
> [!IMPORTANT]
> **Client-Side Formula Dependency**: In [deposits-service.js](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/frontend/js/services/deposits-service.js#L153), the points formula `points = Math.round(weight * 10)` is calculated on the client side by the verifying partner's browser terminal.
>
> **What Firestore Rules Enforce**:
> 1. Only an authenticated, approved partner whose assigned `centerId` matches the deposit's `centerId` can verify it.
> 2. The deposit must transition from `status: 'pending'` to `'verified'` exactly once.
> 3. `pointsAwarded` must be strictly positive (`> 0`).
> 4. The resident's points balance and `totalRecycledKg` must increase by the **exact identical numbers** recorded on the verified deposit record in the same atomic commit.
>
> **Inherent Architecture Limitation**:
> Because EcoPlastic operates strictly on Firebase's free Spark tier without Cloud Functions, the Firestore Security Rules engine cannot execute arbitrary mathematical rate tables (e.g., dynamic commodity exchange rates per plastic sub-type) or authenticate physical scale sensor hardware signatures. If an authorized partner tampers with their client terminal to submit `verifiedWeightKg = 5` and `pointsAwarded = 5000`, the security rules verify that the user receives 5000 points matching the deposit record, but cannot mathematically reject the 1000x multiplier without server-side compute.

---

## 5. Role-Based Access Control & Immutability Matrix

| Test ID | Scenario Description | Expected Outcome | Actual Outcome | Status | Invariant Verified |
|---|---|---|---|---|---|
| **R1** | Unauthenticated user reading private user profile | DENIED (HTTP 403) | HTTP 403 | **PASS** | `isAuthenticated()` required |
| **R2** | Resident reading own profile document | ALLOWED (HTTP 200) | HTTP 200 | **PASS** | `isSelf(userId)` |
| **R3** | Resident reading another resident's private profile | DENIED (HTTP 403) | HTTP 403 | **PASS** | Profile isolation enforced |
| **R4** | Resident modifying whitelisted profile field (`displayName`) | ALLOWED (HTTP 200) | HTTP 200 | **PASS** | `isAllowedProfileUpdate()` |
| **R5** | Resident attempting self-elevation to `role: 'admin'` | DENIED (HTTP 403) | HTTP 403 | **PASS** | `role` not whitelisted |
| **R6** | Pending partner (`approvalStatus: 'pending'`) verifying deposit | DENIED (HTTP 403) | HTTP 403 | **PASS** | `isApprovedPartner()` checks both role & status |
| **R7** | Pending business (`approvalStatus: 'pending'`) creating rewards | DENIED (HTTP 403) | HTTP 403 | **PASS** | `isApprovedBusiness()` checks both role & status |
| **R8** | Approved admin updating system collection centers | ALLOWED (HTTP 200) | HTTP 200 | **PASS** | `isAdmin()` role & approved status check |
| **R9** | Modifying or deleting audit log records | DENIED (HTTP 403) | HTTP 403 | **PASS** | `allow update, delete: if false` |

---

## 6. Real Service Integration & Concurrency Verification

The real frontend service transactional algorithms from [rewards-service.js](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/frontend/js/services/rewards-service.js) and [deposits-service.js](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/frontend/js/services/deposits-service.js) were executed against the Firestore Emulator under load, race condition, and error rollback scenarios.

```mermaid
sequenceDiagram
    autonumber
    actor Alice as Resident Alice (Points: 70)
    actor Bob as Resident Bob (Points: 100)
    participant FS as Cloud Firestore (Stock: 1)
    
    Note over Alice,Bob: Test S4: Race Condition for Final Stock Item (Cost: 50)
    par Simultaneous Commits
        Alice->>FS: Commit (Stock: 1 -> 0, Points: 70 -> 20, RedId: red_alice)
        Bob->>FS: Commit (Stock: 1 -> 0, Points: 100 -> 50, RedId: red_bob)
    end
    FS-->>Alice: HTTP 200 OK (Voucher Generated)
    FS-->>Bob: HTTP 403 FORBIDDEN (Stock Already 0, Rule Rejection)
    Note over FS: Final Stock is exactly 0. Bob's points remain 100.
```

### Service Integration Outcomes

| Test ID | Test Scenario | Triggered Function | Invariant Checked | Result Details | Status |
|---|---|---|---|---|---|
| **S1** | Standard voucher redemption | `redeemReward()` | Decrement stock & deduct points atomically | Stock: $10 \rightarrow 9$, Points: $100 \rightarrow 70$, Voucher generated | **PASS** |
| **S2** | Rollback on insufficient balance | `redeemReward()` | Throws error before commit; zero mutations | Error: `"Insufficient points. You have 70 but need 100"`. Stock remains 5, points remain 70 | **PASS** |
| **S3** | Rollback on out-of-stock reward | `redeemReward()` | Throws error before commit; zero mutations | Error: `"Reward is out of stock"`. Stock remains 0, points remain 100 | **PASS** |
| **S4** | Concurrent race for final stock ($1 \rightarrow 0$) | `redeemReward()` | Exactly one commit succeeds; second is rejected | Winner: 1, Loser: 1. Final stock is exactly 0. Loser's points completely intact | **PASS** |
| **S5** | Valid deposit verification | `verifyDeposit()` | Atomically verify deposit and credit points | Status: `'verified'`, Points awarded: 50, Recycled: +5 kg | **PASS** |
| **S6** | Double verification protection | `verifyDeposit()` | Throws error if already verified; no extra points | Error: `"Deposit dep_svc_1 is already verified"`. Points remain unchanged | **PASS** |
| **S7** | Unassigned partner verification | `verifyDeposit()` | Security rules reject write; status stays pending | Commit rejected with HTTP 403. Deposit remains `'pending'` | **PASS** |

---

## 7. Emulator & Configuration Audit

- **Configuration File**: [firebase.json](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/firebase.json)
  - Rules mapping: `"firestore": { "rules": "firestore.rules", "indexes": "firestore.indexes.json" }`
  - Emulator port: `8085`
  - Emulator UI: `disabled`
- **Project Configuration**: [.firebaserc](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/.firebaserc)
  - Target project ID: `eco-plastic-11a69`
- **Rules Engine**: `rules_version = '2';`
  - Validated syntax: All helper functions, `getAfter()`, `existsAfter()`, and collection match patterns compiled with zero warnings or errors.

---

## 8. Conclusion & Status of Phase 6

The independent verification confirms that the security rules deployed in remediation commit `03b0cc4` are sound, robust against adversarial attacks, enforce transaction atomicity, and protect user points and reward inventories under high-concurrency race conditions.

All 33 independent verification tests passed with 0 failures:
- 26/26 Rule Unit Adversarial tests passed.
- 7/7 Real Service Integration tests passed.

Phase 6 (Gemini AI and offline functionality) remains **ON HOLD** pending explicit user authorization. No live database documents were modified during this audit.
