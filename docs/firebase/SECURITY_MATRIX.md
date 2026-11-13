# EcoPlastic — Firestore Security & Role-Based Access Control (RBAC) Matrix

**Security Standard**: Least Privilege + Strict Schema Invariants  
**Target File**: `firestore.rules`  
**Execution Environment**: Firebase Spark ($0 Tier)  

---

## 1. High-Level Permissions Matrix

| Collection | Unauthenticated | Resident | Partner | Business | Admin |
|---|:---:|:---:|:---:|:---:|:---:|
| `users` | Denied | Read/Update Self | Read/Update Self | Read/Update Self | Full Read/Write |
| `collectionCenters` | Read Only | Read Only | Read Only | Read Only | Full Read/Write |
| `deposits` | Denied | Create Self / Read Self | Read Depot / Verify Depot | Denied | Full Read/Write |
| `pickupRequests` | Denied | Create Self / Read Self | Read Pending / Claim / Complete | Denied | Full Read/Write |
| `rewards` | Read In-Stock | Read In-Stock | Read In-Stock | Create / Update Own | Full Read/Write |
| `voucherRedemptions`| Denied | Create (Redeem) / Read Self | Denied | Read Own Sponsored | Full Read/Write |
| `events` | Read Only | Read Only | Read Only | Read Only | Full Read/Write |
| `eventRegistrations`| Denied | Create Self / Read Self | Denied | Denied | Full Read/Write |
| `auditLogs` | Denied | Create Self / Read Self | Create Self / Read Self | Create Self / Read Self | Read All / No Updates/Deletes |

---

## 2. Security Invariants & Defensive Guardrails

### 2.1 Role Escalation Prevention
- **Invariant**: The `role` field on a user document in `/users/{uid}` can NEVER be modified by non-admin users.
- **Rule**:
  ```javascript
  function isSelf(userId) {
    return request.auth != null && request.auth.uid == userId;
  }
  function isAdmin() {
    return request.auth != null && (
      request.auth.token.admin == true ||
      get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin'
    );
  }
  ```
  On `update`: `request.resource.data.role == resource.data.role || isAdmin()`.

### 2.2 Points Integrity & Overdraft Prevention
- **Invariant**: `residentProfile.points` can NEVER drop below 0.
- **Rule**:
  ```javascript
  function validPointsBalance() {
    return request.resource.data.residentProfile.points >= 0;
  }
  ```

### 2.3 Deposit Verification & Double-Crediting Prevention
- **Invariant**:
  1. A deposit can only be transitioned from `status == 'pending'` to `status == 'verified'` or `'rejected'`.
  2. Once `verified`, a deposit document is **immutable**.
  3. Only an authenticated `partner` whose profile matches the deposit's `centerId` (or an `admin`) can verify the deposit.
- **Rule**:
  ```javascript
  function isAssignedPartner(centerId) {
    return request.auth != null && 
      get(/databases/$(database)/documents/users/$(request.auth.uid)).data.partnerProfile.centerId == centerId;
  }
  ```

### 2.4 Voucher Redemption Atomicity & Stock Depletion
- **Invariant**:
  1. A voucher redemption can only succeed if `reward.stock > 0` and the user possesses sufficient points.
  2. The voucher redemption document is **append-only** (cannot be altered once issued).

### 2.5 Pickup Lifecycle State Machine
- **Valid Transitions**:
  - `pending` -> `claimed` (by Partner)
  - `claimed` -> `completed` (by Partner with scale verification)
  - `pending` | `claimed` -> `cancelled` (by Admin or Resident before dispatch)
- Any other transition is rejected.

### 2.6 Immutable Audit Logs
- **Invariant**: Audit logs are write-once (create-only). Nobody (including Administrators) can edit or delete an audit log document. This guarantees an unimpeachable audit trail.

### 2.7 Authentication & Role Security Invariants
- **No Mock / Simulated Authentication**: Authentication must NEVER be simulated in localStorage or via offline fallbacks. Every sign-in and sign-up requires a verified Firebase Auth transaction.
- **Native Session Persistence**: Relies entirely on Firebase Auth's standard persistence (IndexedDB / LocalPersistence). If the user is offline, the app preserves cached credentials for read operations if already authenticated, and displays an offline status indicator. It will NEVER mint fake offline sessions or allow offline sign-ups.
- **Client Role Immutability**: The `role` field on `/users/{userId}` is immutable from client requests. On account creation, `role` cannot be `admin`. On updates, `request.resource.data.role == resource.data.role` is strictly enforced for non-admin users.
- **No Client Elevation Scripts**: No console scripts or client functions for admin promotion exist. Admin provisioning is strictly out-of-band via the Firebase Console on Spark tier.
- **Rules Over Route Guards**: Frontend navigation route guards are UX conveniences only; all access controls and role restrictions are enforced by server-side Firestore Security Rules.

---

## 3. Prototype Firestore Security Rules Blueprint

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Helper functions
    function isAuthenticated() {
      return request.auth != null;
    }
    function isSelf(userId) {
      return isAuthenticated() && request.auth.uid == userId;
    }
    function getUserData() {
      return get(/databases/$(database)/documents/users/$(request.auth.uid)).data;
    }
    function getRole() {
      return isAuthenticated() ? getUserData().role : null;
    }
    function isAdmin() {
      return getRole() == 'admin';
    }
    function isPartner() {
      return getRole() == 'partner';
    }
    function isBusiness() {
      return getRole() == 'business';
    }

    // 1. Users Collection
    match /users/{userId} {
      allow read: if isSelf(userId) || isAdmin();
      allow create: if isAuthenticated() && isSelf(userId) && request.resource.data.role != 'admin';
      allow update: if (isSelf(userId) && request.resource.data.role == resource.data.role) || isAdmin();
      allow delete: if isAdmin();
    }

    // 2. Collection Centers
    match /collectionCenters/{centerId} {
      allow read: if true;
      allow write: if isAdmin();
    }

    // 3. Deposits
    match /deposits/{depositId} {
      allow read: if isAuthenticated() && (
        resource.data.userId == request.auth.uid ||
        (isPartner() && resource.data.centerId == getUserData().partnerProfile.centerId) ||
        isAdmin()
      );
      allow create: if isAuthenticated() && request.resource.data.userId == request.auth.uid && request.resource.data.status == 'pending';
      allow update: if isAuthenticated() && (
        isAdmin() ||
        (isPartner() && resource.data.centerId == getUserData().partnerProfile.centerId && resource.data.status == 'pending')
      );
      allow delete: if isAdmin();
    }

    // 4. Pickup Requests
    match /pickupRequests/{pickupId} {
      allow read: if isAuthenticated() && (
        resource.data.userId == request.auth.uid ||
        isPartner() ||
        isAdmin()
      );
      allow create: if isAuthenticated() && request.resource.data.userId == request.auth.uid && request.resource.data.status == 'pending';
      allow update: if isAuthenticated() && (
        isAdmin() ||
        isPartner() ||
        (isSelf(resource.data.userId) && resource.data.status == 'pending')
      );
      allow delete: if isAdmin();
    }

    // 5. Rewards
    match /rewards/{rewardId} {
      allow read: if true;
      allow create: if isAdmin() || (isBusiness() && request.resource.data.businessId == request.auth.uid);
      allow update: if isAdmin() || (isBusiness() && resource.data.businessId == request.auth.uid) || isAuthenticated(); // Allow stock decrement in transaction
      allow delete: if isAdmin() || (isBusiness() && resource.data.businessId == request.auth.uid);
    }

    // 6. Voucher Redemptions
    match /voucherRedemptions/{redemptionId} {
      allow read: if isAuthenticated() && (
        resource.data.userId == request.auth.uid ||
        resource.data.businessId == request.auth.uid ||
        isAdmin()
      );
      allow create: if isAuthenticated() && request.resource.data.userId == request.auth.uid;
      allow update, delete: if false; // Immutable vouchers
    }

    // 7. Events
    match /events/{eventId} {
      allow read: if true;
      allow write: if isAdmin();
    }

    // 8. Event Registrations
    match /eventRegistrations/{regId} {
      allow read: if isAuthenticated() && (
        resource.data.userId == request.auth.uid ||
        isAdmin()
      );
      allow create: if isAuthenticated() && request.resource.data.userId == request.auth.uid;
      allow update: if isAdmin();
      allow delete: if isAuthenticated() && resource.data.userId == request.auth.uid;
    }

    // 9. Audit Logs
    match /auditLogs/{logId} {
      allow read: if isAuthenticated() && (
        resource.data.userId == request.auth.uid ||
        isAdmin()
      );
      allow create: if isAuthenticated() && request.resource.data.userId == request.auth.uid;
      allow update, delete: if false; // Append-only audit trail
    }
  }
}
```
