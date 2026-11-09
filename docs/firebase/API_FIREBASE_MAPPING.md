# EcoPlastic — Complete API-to-Firebase Contract Mapping

This document provides the definitive 1:1 operational mapping between all **27 recovered REST API endpoints** and their Firebase client SDK implementations via the EcoPlastic Service Adapter.

---

## Complete 27-Endpoint Operational Matrix

### 1. Authentication & Session Endpoints

#### 1. `/api/auth/register` (POST)
- **Caller**: `signup.html:212`
- **Request Payload**:
  ```json
  {
    "name": "string",
    "email": "string",
    "password": "string",
    "role": "resident | partner | business",
    "address": "string?",
    "phone": "string?",
    "centerId": "string?",
    "companyName": "string?",
    "website": "string?",
    "description": "string?"
  }
  ```
- **Firebase Implementation**:
  1. `createUserWithEmailAndPassword(auth, email, password)`
  2. `updateProfile(auth.currentUser, { displayName: name })`
  3. `setDoc(doc(db, "users", user.uid), userProfileData)`
- **Response Format**:
  ```json
  {
    "success": true,
    "user": {
      "_id": "uid",
      "name": "string",
      "email": "string",
      "role": "string",
      "residentProfile": { "points": 0, "totalRecycledKg": 0, "co2ReducedKg": 0, "badges": [] }
    }
  }
  ```
- **Security**: Public signup. Role defaults to requested value except `admin`, which cannot be registered through public signup.

---

#### 2. `/api/auth/login` (POST)
- **Caller**: `login.html:80`
- **Request Payload**:
  ```json
  { "email": "string", "password": "string" }
  ```
- **Firebase Implementation**:
  1. `signInWithEmailAndPassword(auth, email, password)`
  2. `getDoc(doc(db, "users", user.uid))`
- **Response Format**:
  ```json
  { "success": true, "user": { ...userData } }
  ```
- **Security**: Public authentication. Session managed via Firebase Auth token persistence.

---

#### 3. `/api/auth/me` (GET)
- **Caller**: `main.js:58`
- **Request Payload**: None
- **Firebase Implementation**:
  1. Check `auth.currentUser`. If null, wait on `onAuthStateChanged`.
  2. If authenticated, fetch `getDoc(doc(db, "users", uid))`.
- **Response Format**:
  ```json
  { "success": true, "user": { ...userData } }
  ```
- **Security**: Requires authenticated user. Returns 401 if unauthenticated.

---

#### 4. `/api/auth/log-action` (POST)
- **Caller**: `main.js:107`
- **Request Payload**:
  ```json
  { "action": "string" }
  ```
- **Firebase Implementation**:
  - `addDoc(collection(db, "auditLogs"), { userId, userName, userRole, action, timestamp: serverTimestamp() })`
- **Response Format**:
  ```json
  { "success": true }
  ```
- **Security**: Authenticated user can append audit logs for their own actions.

---

#### 5. `/api/auth/my-logs` (GET)
- **Caller**: `profile.html:353`
- **Request Payload**: None
- **Firebase Implementation**:
  - `query(collection(db, "auditLogs"), where("userId", "==", uid), orderBy("timestamp", "desc"), limit(50))`
- **Response Format**:
  ```json
  { "success": true, "logs": [ { "action": "string", "timestamp": "ISO" } ] }
  ```
- **Security**: Authenticated user can only read their own audit logs.

---

### 2. AI Waste Classification

#### 6. `/api/ai/analyze` (POST)
- **Caller**: `main.js:763`
- **Request Payload**:
  ```json
  { "item": "string" }
  ```
- **Firebase / AI Implementation**:
  - Direct call to Google Gemini Developer API (free-tier `gemini-1.5-flash`) via structured JSON prompt:
    ```
    Analyze the recyclability of: "{item}".
    Return JSON only:
    { "item": string, "bin": "Plastic Bin"|"Dry Waste"|"E-Waste", "composition": string, "instructions": string, "confidence": number }
    ```
  - If network or API quota error, falls back instantly to local dictionary `LocalPolymerClassifier.analyze(item)`.
- **Response Format**:
  ```json
  {
    "success": true,
    "analysis": {
      "item": "string",
      "bin": "string",
      "composition": "string",
      "instructions": "string",
      "confidence": 95,
      "verifier": "Gemini-1.5-Flash // EcoPlastic Neural Net",
      "verifiedAt": "ISO"
    }
  }
  ```
- **Security**: Client rate-limited to 1 request every 2 seconds to respect free-tier quotas.

---

### 3. Collection Centers

#### 7. `/api/centers` (GET)
- **Callers**: `centers.html:139`, `deposit.html:253`, `signup.html:228`, `partner.html:233`
- **Request Payload**: None
- **Firebase Implementation**:
  - `getDocs(collection(db, "collectionCenters"))`
- **Response Format**:
  ```json
  {
    "success": true,
    "centers": [
      {
        "_id": "string",
        "name": "string",
        "address": "string",
        "lat": 19.0760,
        "lng": 72.8777,
        "timings": "09:00 - 18:00",
        "contactNumber": "string",
        "acceptedPolymers": ["PET", "HDPE", "PP"]
      }
    ]
  }
  ```
- **Security**: Publicly readable.

---

#### 8. `/api/centers` (POST)
- **Caller**: `admin.html:373`
- **Request Payload**:
  ```json
  { "name": "string", "address": "string", "lat": number, "lng": number, "timings": "string", "contactNumber": "string" }
  ```
- **Firebase Implementation**:
  - `addDoc(collection(db, "collectionCenters"), { ...payload, acceptedPolymers: ["PET", "HDPE", "PP"], createdAt: serverTimestamp() })`
- **Response Format**:
  ```json
  { "success": true, "center": { "_id": "docId", ...payload } }
  ```
- **Security**: Admin role required.

---

### 4. Admin Management Endpoints

#### 9. `/api/admin/stats` (GET)
- **Callers**: `admin.html:398`, `dashboard.html:310`
- **Request Payload**: None
- **Firebase Implementation**:
  - Aggregates metrics from Firestore (total deposits weight, total pickups, total users, top recyclers query).
- **Response Format**:
  ```json
  {
    "success": true,
    "stats": {
      "impact": { "totalRecycledKg": 12450.5, "co2ReducedKg": 18675.75, "activeCenters": 8 },
      "users": { "totalResidents": 412, "totalPartners": 14, "totalBusinesses": 9 }
    },
    "topRecyclers": [
      { "_id": "usr1", "name": "Sarah Chen", "residentProfile": { "points": 1420, "totalRecycledKg": 48.5 } }
    ]
  }
  ```
- **Security**: Read permitted for authenticated users; sensitive metrics restricted by role.

---

#### 10. `/api/admin/users` (GET)
- **Caller**: `admin.html:460`
- **Request Payload**: None
- **Firebase Implementation**:
  - `getDocs(query(collection(db, "users"), orderBy("createdAt", "desc"), limit(100)))`
- **Response Format**:
  ```json
  { "success": true, "users": [ { ...userData } ] }
  ```
- **Security**: Admin role strictly required.

---

#### 11. `/api/admin/logs` (GET)
- **Caller**: `admin.html:498`
- **Request Payload**: None
- **Firebase Implementation**:
  - `getDocs(query(collection(db, "auditLogs"), orderBy("timestamp", "desc"), limit(100)))`
- **Response Format**:
  ```json
  { "success": true, "logs": [ { ...auditLogData } ] }
  ```
- **Security**: Admin role strictly required.

---

### 5. Deposits & Drop-off Recycling

#### 12. `/api/deposits` (POST)
- **Caller**: `deposit.html:185`
- **Request Payload**:
  ```json
  { "centerId": "string", "plasticType": "string", "weightKg": number }
  ```
- **Firebase Implementation**:
  - Generates unique `depositCode` (`DEP-XXXXXX`).
  - `addDoc(collection(db, "deposits"), { depositCode, userId, userName, centerId, plasticType, weightKg, pointsEarned: weightKg * 10, status: "pending", createdAt: serverTimestamp() })`
- **Response Format**:
  ```json
  {
    "success": true,
    "deposit": {
      "depositCode": "DEP-847291",
      "plasticType": "PET",
      "weightKg": 2.5,
      "pointsEarned": 25
    }
  }
  ```
- **Security**: Authenticated residents only.

---

#### 13. `/api/deposits/history` (GET)
- **Caller**: `partner.html:242`
- **Request Payload**: None
- **Firebase Implementation**:
  - `query(collection(db, "deposits"), where("centerId", "==", partnerCenterId), orderBy("createdAt", "desc"), limit(50))`
- **Response Format**:
  ```json
  { "success": true, "deposits": [ { ...depositData } ] }
  ```
- **Security**: Partner assigned to `centerId` or Admin.

---

#### 14. `/api/deposits/my-deposits` (GET)
- **Callers**: `dashboard.html:279`, `profile.html:267`
- **Request Payload**: None
- **Firebase Implementation**:
  - `query(collection(db, "deposits"), where("userId", "==", currentUid), orderBy("createdAt", "desc"), limit(50))`
- **Response Format**:
  ```json
  { "success": true, "deposits": [ { ...depositData } ] }
  ```
- **Security**: User can only read their own deposits.

---

#### 15. `/api/deposits/verify` (POST)
- **Caller**: `partner.html:189`
- **Request Payload**:
  ```json
  { "depositCode": "string", "verifiedWeightKg": number, "verifiedPlasticType": "string" }
  ```
- **Firebase Implementation**:
  - **Atomic Transaction**:
    1. Query deposit with `depositCode`. Verify `status == "pending"`.
    2. Compute points: `Math.round(verifiedWeightKg * 10)`. Compute CO2: `Math.round(verifiedWeightKg * 1.5 * 10) / 10`.
    3. Update deposit doc: `{ status: "verified", verifiedWeightKg, verifiedPlasticType, pointsEarned, verifiedBy: partnerUid, verifiedAt: serverTimestamp() }`.
    4. Update resident user doc: `increment("residentProfile.points", pointsEarned)`, `increment("residentProfile.totalRecycledKg", verifiedWeightKg)`, `increment("residentProfile.co2ReducedKg", co2Reduced)`.
- **Response Format**:
  ```json
  { "success": true, "deposit": { ...verifiedDeposit } }
  ```
- **Security**: Partner or Admin role required.

---

#### 16. `/api/deposits/sim-verify` (POST)
- **Caller**: `deposit.html:238`
- **Request Payload**:
  ```json
  { "depositCode": "string" }
  ```
- **Firebase Implementation**:
  - Presentation simulator: Executes the exact same verification transaction as `/api/deposits/verify` using default weight and plastic type, allowing instant end-to-end testing in demos.
- **Response Format**:
  ```json
  { "success": true, "message": "Simulated verification complete. Points credited!" }
  ```
- **Security**: Permitted for demo/testing on the creator's own deposit.

---

### 6. Doorstep Pickup Requests

#### 17. `/api/pickups` (POST)
- **Caller**: `pickup.html:168`
- **Request Payload**:
  ```json
  { "weightKgEstimate": number, "plasticType": "string", "pickupDate": "string", "address": "string", "contactNumber": "string", "notes": "string?" }
  ```
- **Firebase Implementation**:
  - `addDoc(collection(db, "pickupRequests"), { ...payload, userId, userName, status: "pending", createdAt: serverTimestamp(), updatedAt: serverTimestamp() })`
- **Response Format**:
  ```json
  { "success": true, "pickup": { "_id": "docId", ...payload, "status": "pending" } }
  ```
- **Security**: Authenticated resident.

---

#### 18. `/api/pickups/pending` (GET)
- **Callers**: `admin.html:410`, `partner.html:264`
- **Request Payload**: None
- **Firebase Implementation**:
  - `query(collection(db, "pickupRequests"), where("status", "==", "pending"), orderBy("createdAt", "desc"))`
- **Response Format**:
  ```json
  { "success": true, "pickups": [ { ...pickupData } ] }
  ```
- **Security**: Partner or Admin role required.

---

#### 19. `/api/pickups/my-pickups` (GET)
- **Callers**: `pickup.html:188`, `profile.html:297`
- **Request Payload**: None
- **Firebase Implementation**:
  - `query(collection(db, "pickupRequests"), where("userId", "==", currentUid), orderBy("createdAt", "desc"))`
- **Response Format**:
  ```json
  { "success": true, "pickups": [ { ...pickupData } ] }
  ```
- **Security**: User reads own pickups.

---

#### 20. `/api/pickups/:id/status` (PUT)
- **Callers**: `admin.html:447`, `partner.html:212,318`
- **Request Payload**:
  ```json
  { "status": "claimed | completed | cancelled", "verifiedWeightKg": number?, "verifiedPlasticType": "string?" }
  ```
- **Firebase Implementation**:
  - If status is `completed`:
    - **Atomic Transaction**:
      1. Update pickup status to `completed`, record `verifiedWeightKg`, `verifiedPlasticType`, `pointsEarned: verifiedWeightKg * 10`.
      2. Credit points to the pickup requester's resident profile.
  - If status is `claimed` or `cancelled`:
    - Update pickup document status and `updatedAt`.
- **Response Format**:
  ```json
  { "success": true, "pickup": { ...updatedPickup } }
  ```
- **Security**: Partner can claim/complete; Admin can claim/complete/cancel.

---

### 7. Rewards, Vouchers & Corporate Sponsorship

#### 21. `/api/rewards` (GET)
- **Caller**: `rewards.html:209`
- **Request Payload**: None
- **Firebase Implementation**:
  - `query(collection(db, "rewards"), where("stock", ">", 0), orderBy("stock", "desc"))`
- **Response Format**:
  ```json
  { "success": true, "rewards": [ { ...rewardData } ] }
  ```
- **Security**: Public read for in-stock rewards.

---

#### 22. `/api/rewards` (POST)
- **Caller**: `business.html:231`
- **Request Payload**:
  ```json
  { "title": "string", "description": "string", "costPoints": number, "category": "string", "voucherCodePattern": "string", "stock": number, "expiryDate": "string" }
  ```
- **Firebase Implementation**:
  - `addDoc(collection(db, "rewards"), { ...payload, businessId, sponsorName, createdAt: serverTimestamp() })`
- **Response Format**:
  ```json
  { "success": true, "reward": { "_id": "docId", ...payload } }
  ```
- **Security**: Business or Admin role required.

---

#### 23. `/api/rewards/my-redemptions` (GET)
- **Callers**: `rewards.html:294`, `profile.html:327`
- **Request Payload**: None
- **Firebase Implementation**:
  - `query(collection(db, "voucherRedemptions"), where("userId", "==", currentUid), orderBy("redeemedAt", "desc"))`
- **Response Format**:
  ```json
  { "success": true, "redemptions": [ { ...redemptionData } ] }
  ```
- **Security**: User reads own redemptions.

---

#### 24. `/api/rewards/partner-impact` (GET)
- **Caller**: `business.html:245`
- **Request Payload**: None
- **Firebase Implementation**:
  - Fetches rewards created by `businessId`, and redemptions matching those rewards. Aggregates total claimed points and customer reach.
- **Response Format**:
  ```json
  {
    "success": true,
    "stats": { "totalSponsoredRewards": 5, "totalClaimed": 42, "totalPointsCirculated": 8400 },
    "rewards": [ ...rewards ],
    "redemptions": [ ...redemptions ]
  }
  ```
- **Security**: Business role for their own sponsored items or Admin.

---

#### 25. `/api/rewards/redeem/:id` (POST)
- **Caller**: `rewards.html:272`
- **Request Payload**: None (Reward ID in path)
- **Firebase Implementation**:
  - **Atomic Transaction**:
    1. Read `rewardDoc` and `userDoc`.
    2. Check `reward.stock > 0` and `user.residentProfile.points >= reward.costPoints`.
    3. Decrement `reward.stock` by 1.
    4. Decrement `user.residentProfile.points` by `costPoints`.
    5. Generate unique voucher code: `${reward.voucherCodePattern.replace('XXXX', Math.floor(1000 + Math.random() * 9000))}`.
    6. Insert new doc in `voucherRedemptions`.
- **Response Format**:
  ```json
  { "success": true, "voucherCode": "ECO-SAVE-9382", "pointsRemaining": 1120 }
  ```
- **Security**: Resident role required. Overdrafts prevented by security rules.

---

### 8. Community Drives & Events

#### 26. `/api/events` (GET)
- **Caller**: `events.html:139`
- **Request Payload**: None
- **Firebase Implementation**:
  - `query(collection(db, "events"), orderBy("date", "asc"))`
- **Response Format**:
  ```json
  { "success": true, "events": [ { ...eventData } ] }
  ```
- **Security**: Publicly readable.

---

#### 27. `/api/events` (POST)
- **Caller**: `admin.html:349`
- **Request Payload**:
  ```json
  { "title": "string", "description": "string", "date": "string", "time": "string", "location": "string", "pointsReward": number, "maxParticipants": number }
  ```
- **Firebase Implementation**:
  - `addDoc(collection(db, "events"), { ...payload, currentParticipants: 0, createdBy: adminUid, createdAt: serverTimestamp() })`
- **Response Format**:
  ```json
  { "success": true, "event": { "_id": "docId", ...payload } }
  ```
- **Security**: Admin role strictly required.

---

#### 28. `/api/events/my-events` (GET)
- **Caller**: `events.html:102`
- **Request Payload**: None
- **Firebase Implementation**:
  - `query(collection(db, "eventRegistrations"), where("userId", "==", currentUid), orderBy("registeredAt", "desc"))`
- **Response Format**:
  ```json
  { "success": true, "registrations": [ { ...registrationData } ] }
  ```
- **Security**: User reads own event registrations.

---

#### 29. `/api/events/register/:id` (POST)
- **Caller**: `events.html:191`
- **Request Payload**: None (Event ID in path)
- **Firebase Implementation**:
  - **Atomic Transaction**:
    1. Read `eventDoc`. Verify `currentParticipants < maxParticipants`.
    2. Check if user already has registration for this event.
    3. Increment `currentParticipants` by 1.
    4. Insert doc in `eventRegistrations`.
- **Response Format**:
  ```json
  { "success": true, "registration": { "eventId": "id", "userId": "uid", "registeredAt": "ISO" } }
  ```
- **Security**: Authenticated user. Double registrations rejected.
