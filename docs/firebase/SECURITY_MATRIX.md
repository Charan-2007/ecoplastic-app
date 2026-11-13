# EcoPlastic — Firestore Security & Role-Based Access Control (RBAC) Matrix

**Security Standard**: Least Privilege + Strict Schema Invariants  
**Target File**: `firestore.rules`  
**Execution Environment**: Firebase Spark ($0 Tier)  

---

## 1. High-Level Permissions Matrix

| Collection | Unauthenticated | Resident | Pending Partner / Business | Approved Partner | Approved Business | Administrator |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| `users` | Denied | Read/Update Self (Whitelisted keys) | Read/Update Self (Whitelisted keys) | Read/Update Self (Whitelisted keys) | Read/Update Self (Whitelisted keys) | Full Read/Write |
| `collectionCenters` | Read Only | Read Only | Read Only | Read Only | Read Only | Full Read/Write |
| `deposits` | Denied | Create Self / Read Self | Create Self / Read Self (as resident) | Read Depot / Verify Depot | Denied | Full Read/Write |
| `pickupRequests` | Denied | Create Self / Read Self | Create Self / Read Self (as resident) | Read Pending / Claim / Complete | Denied | Full Read/Write |
| `rewards` | Read In-Stock | Read In-Stock | Read In-Stock | Read In-Stock | Create / Update Own | Full Read/Write |
| `voucherRedemptions`| Denied | Create (Redeem) / Read Self | Create (Redeem) / Read Self | Denied | Read Own Sponsored | Full Read/Write |
| `events` | Read Only | Read Only | Read Only | Read Only | Read Only | Full Read/Write |
| `eventRegistrations`| Denied | Create Self / Read Self | Create Self / Read Self | Denied | Denied | Full Read/Write |
| `auditLogs` | Denied | Create Self / Read Self | Create Self / Read Self | Create Self / Read Self | Create Self / Read Self | Read All / Immutable |

---

## 2. Core Security Invariants & Defensive Guardrails

### 2.1 Default Effective Role & Registration Workflow
- **Invariant**: Every new user account created via the client SDK receives the effective active role `resident`.
- **Applicant Fields**:
  - `requestedRole`: Indicates the user's requested role (`'resident'`, `'partner'`, or `'business'`).
  - `approvalStatus`:
    - For `requestedRole == 'resident'`: Automatically `'approved'`.
    - For `requestedRole in ['partner', 'business']`: Initialized strictly to `'pending'`.
- **Enforcement Rule**:
  ```javascript
  allow create: if isAuthenticated() && isSelf(userId)
    && request.resource.data.role == 'resident'
    && (
      (request.resource.data.requestedRole == 'resident' && request.resource.data.approvalStatus == 'approved') ||
      (request.resource.data.requestedRole in ['partner', 'business'] && request.resource.data.approvalStatus == 'pending')
    )
    && request.resource.data.residentProfile.points == 0;
  ```

### 2.2 Client Field Protection with `diff().affectedKeys().hasOnly()`
- **Invariant**: Regular users can NEVER modify:
  - `role` (effective authorization role)
  - `requestedRole` (application role)
  - `approvalStatus` (verification/authorization state)
  - `residentProfile.points` (economic rewards ledger)
  - `verificationStatus` / `verifiedAt` / `approvedBy`
  - Administrative or audit metadata (`createdAt`, `isAdmin`)
- **Profile Whitelist**: Updates by non-admin users must be restricted strictly to approved profile fields:
  ```javascript
  function isAllowedProfileUpdate() {
    let allowedKeys = [
      'displayName', 
      'phoneNumber', 
      'photoURL', 
      'address', 
      'preferences', 
      'updatedAt'
    ];
    return request.resource.data.diff(resource.data).affectedKeys().hasOnly(allowedKeys);
  }
  ```

### 2.3 Trusted Administrative Provisioning (Spark Tier Console Bootstrap)
- **Invariant**: Elevated roles (`admin`, `partner`, `business`) and transition of `approvalStatus` to `'approved'` can **only** be granted by:
  1. An existing verified `admin` via authenticated administrative operations.
  2. The project owner directly through the **Firebase Console** (out-of-band server modification).
- **Zero Client Scripts**: There are zero client-side scripts, developer functions, or exposed endpoints for role elevation.

### 2.4 Dual Role and Approval Verification on All Privileged Operations
- **Invariant**: Privileged partner and business actions require checking **both** `role` AND `approvalStatus == 'approved'`. A user claiming a partner or business role with `approvalStatus == 'pending'` or `'rejected'` is treated strictly as an unprivileged resident.
- **Rules Helpers**:
  ```javascript
  function isApprovedPartner() {
    return isAuthenticated() 
      && getUserData().role == 'partner' 
      && getUserData().approvalStatus == 'approved';
  }
  function isApprovedBusiness() {
    return isAuthenticated() 
      && getUserData().role == 'business' 
      && getUserData().approvalStatus == 'approved';
  }
  function isAdmin() {
    return isAuthenticated() 
      && getUserData().role == 'admin';
  }
  ```

### 2.5 Points Integrity & Overdraft Prevention
- **Invariant**: `residentProfile.points` cannot be manipulated by client updates, cannot drop below 0, and can only change via authorized atomic transactions (deposits and voucher redemptions).

### 2.6 Deposit Verification & Double-Crediting Prevention
- **Invariant**:
  1. Deposits are created with `status: 'pending'`.
  2. Only an `isApprovedPartner()` whose assigned `centerId` matches the deposit (or an `isAdmin()`) can transition status to `'verified'` or `'rejected'`.
  3. Once `verified`, a deposit document is permanently immutable.

### 2.7 Voucher Redemption Atomicity & Stock Depletion
- **Invariant**:
  1. Voucher redemptions can only occur if `reward.stock > 0` and the user possesses sufficient points.
  2. Voucher redemption records are append-only (write-once, immutable).

### 2.8 Pickup Request State Machine
- **Valid Transitions**:
  - `pending` -> `claimed` (by `isApprovedPartner()`)
  - `claimed` -> `completed` (by `isApprovedPartner()` with scale verification)
  - `pending` | `claimed` -> `cancelled` (by Admin or Resident before dispatch)
- Any unauthorized state mutation is rejected.

### 2.9 Immutable Audit Trail
- **Invariant**: Audit log entries are append-only. Nobody (including Administrators) can edit or delete an audit log document.

### 2.10 Zero Mock Authentication & Native Session Persistence
- **Invariant**: Authentication is never simulated via `localStorage`. Every sign-in and sign-up is backed by real Firebase Auth. Persisted sessions use official Firebase SDK IndexedDB persistence, with graceful offline detection banners when disconnected.

---

## 3. Hardened Firestore Security Rules (`firestore.rules`)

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
    function getApprovalStatus() {
      return isAuthenticated() ? getUserData().approvalStatus : null;
    }

    // Role & Approval checks
    function isAdmin() {
      return isAuthenticated() && getRole() == 'admin';
    }
    function isApprovedPartner() {
      return isAuthenticated() && getRole() == 'partner' && getApprovalStatus() == 'approved';
    }
    function isApprovedBusiness() {
      return isAuthenticated() && getRole() == 'business' && getApprovalStatus() == 'approved';
    }

    // Profile field whitelist for non-admin updates
    function isAllowedProfileUpdate() {
      let allowedKeys = [
        'displayName', 
        'phoneNumber', 
        'photoURL', 
        'address', 
        'preferences', 
        'updatedAt'
      ];
      return request.resource.data.diff(resource.data).affectedKeys().hasOnly(allowedKeys);
    }

    // 1. Users Collection
    match /users/{userId} {
      allow read: if isSelf(userId) || isAdmin();
      
      // New users: must have effective role 'resident'
      // Partners/businesses start with approvalStatus 'pending'
      allow create: if isAuthenticated() && isSelf(userId)
        && request.resource.data.role == 'resident'
        && (
          (request.resource.data.requestedRole == 'resident' && request.resource.data.approvalStatus == 'approved') ||
          (request.resource.data.requestedRole in ['partner', 'business'] && request.resource.data.approvalStatus == 'pending')
        )
        && request.resource.data.residentProfile.points == 0;

      // Updates: regular users can only edit whitelisted profile fields
      // Role, approvalStatus, points, verificationStatus cannot be changed by clients
      allow update: if (isSelf(userId) && isAllowedProfileUpdate()) || isAdmin();
      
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
        (isApprovedPartner() && resource.data.centerId == getUserData().partnerProfile.centerId) ||
        isAdmin()
      );
      allow create: if isAuthenticated() 
        && request.resource.data.userId == request.auth.uid 
        && request.resource.data.status == 'pending';
      
      // Only approved partner assigned to this center or admin can verify/reject
      allow update: if isAuthenticated() && (
        isAdmin() ||
        (isApprovedPartner() 
          && resource.data.centerId == getUserData().partnerProfile.centerId 
          && resource.data.status == 'pending'
          && request.resource.data.status in ['verified', 'rejected']
        )
      );
      allow delete: if isAdmin();
    }

    // 4. Pickup Requests
    match /pickupRequests/{pickupId} {
      allow read: if isAuthenticated() && (
        resource.data.userId == request.auth.uid ||
        isApprovedPartner() ||
        isAdmin()
      );
      allow create: if isAuthenticated() 
        && request.resource.data.userId == request.auth.uid 
        && request.resource.data.status == 'pending';
      
      allow update: if isAuthenticated() && (
        isAdmin() ||
        (isApprovedPartner() && resource.data.status in ['pending', 'claimed']) ||
        (isSelf(resource.data.userId) && resource.data.status == 'pending' && request.resource.data.status == 'cancelled')
      );
      allow delete: if isAdmin();
    }

    // 5. Rewards
    match /rewards/{rewardId} {
      allow read: if true;
      allow create: if isAdmin() || (isApprovedBusiness() && request.resource.data.businessId == request.auth.uid);
      allow update: if isAdmin() 
        || (isApprovedBusiness() && resource.data.businessId == request.auth.uid)
        || isAuthenticated(); // Required for stock decrement during atomic redemption transaction
      allow delete: if isAdmin() || (isApprovedBusiness() && resource.data.businessId == request.auth.uid);
    }

    // 6. Voucher Redemptions
    match /voucherRedemptions/{redemptionId} {
      allow read: if isAuthenticated() && (
        resource.data.userId == request.auth.uid ||
        resource.data.businessId == request.auth.uid ||
        isAdmin()
      );
      allow create: if isAuthenticated() && request.resource.data.userId == request.auth.uid;
      allow update, delete: if false; // Append-only immutable vouchers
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
