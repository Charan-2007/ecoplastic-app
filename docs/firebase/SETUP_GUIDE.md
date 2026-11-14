# EcoPlastic — Firebase Spark Project Setup & Onboarding Guide

This step-by-step guide walks through the exact manual and automated steps required for **Phase 2 (Firebase Project Setup)** under the strict $0 Firebase Spark plan.

---

## 1. Firebase CLI Setup & Authentication

### Step 1.1: Verify or Install Firebase CLI
Run in terminal:
```bash
npx -y firebase-tools@latest --version
```
Or install globally:
```bash
npm install -g firebase-tools
```

### Step 1.2: Authenticate with Firebase
```bash
npx -y firebase-tools@latest login
```
*(If working in a headless environment, use `npx -y firebase-tools@latest login --no-localhost` and paste the verification code.)*

---

## 2. Project Creation or Selection (Spark Tier Only)

### Step 2.1: Project Selection Prompt
Before provisioning, determine whether you wish to:
- **Option A (Recommended)**: Use an existing Firebase project (e.g., `ecoplastic-prod` or `ecoplastic-spark`).
- **Option B**: Create a new project via CLI:
  ```bash
  npx -y firebase-tools@latest projects:create ecoplastic-spark --display-name "EcoPlastic"
  ```

### Step 2.2: Set Active Project
```bash
npx -y firebase-tools@latest use <YOUR_PROJECT_ID>
```

---

## 3. Enable Core Firebase Services in Firebase Console

Open the [Firebase Console](https://console.firebase.google.com/):

### 3.1 Cloud Firestore (CRITICAL: Distinct from Realtime Database)

> [!WARNING]
> **Important Database Distinction**:
> In Firebase project `eco-plastic-11a69`, a **Firebase Realtime Database** instance was previously created.
> - **Realtime Database** is a legacy JSON-tree database and is **NOT** Cloud Firestore.
> - **Operational Boundary**: The existing Realtime Database instance must be left completely untouched. Do NOT delete, modify, query, or deploy `firestore.rules` to Realtime Database.
> - **EcoPlastic Schema Requirement**: EcoPlastic strictly uses **Cloud Firestore** for its 9-collection relational document architecture (`users`, `collectionCenters`, `deposits`, `pickupRequests`, `rewards`, `voucherRedemptions`, `events`, `eventRegistrations`, `auditLogs`).

#### Exact Console Steps to Create Cloud Firestore:
1. Open [Firebase Console](https://console.firebase.google.com/) and select project **`eco-plastic-11a69`**.
2. In the left navigation menu under **Build**, locate and click **Firestore Database** (do **NOT** click *Realtime Database*).
   - Direct link: [https://console.firebase.google.com/project/eco-plastic-11a69/firestore](https://console.firebase.google.com/project/eco-plastic-11a69/firestore)
3. Click **Create database**.
4. **Database mode**: Choose **Standard (Native)** mode (do NOT choose Datastore mode).
5. **Database ID**: Leave as `(default)`.
6. **Location**: Select your preferred regional location (e.g., `asia-south1 (Mumbai)` or `nam5 / us-central1`).
   - *Note: Cloud Firestore database location cannot be altered after creation.*
7. **Security rules**: Choose **Locked / Production mode** (`allow read, write: if false;`). Our audited `firestore.rules` will be deployed in Step 2.
8. Click **Create** (or **Enable**) and wait for the initialization wizard to finish.

### 3.2 Firebase Authentication
1. Navigate to **Build > Authentication**.
2. Click **Get started**.
3. In the **Sign-in method** tab, click **Email/Password**.
4. Enable the **Email/Password** toggle (keep *Email link (passwordless sign-in)* disabled).
5. Click **Save**.

### 3.3 Register Web Application
1. In Project Settings (gear icon in left sidebar), go to **General**.
2. Under **Your apps**, click the Web icon (`</>`).
3. App nickname: `EcoPlastic Web`.
4. Leave *Also set up Firebase Hosting* unchecked for now.
5. Click **Register app**.
6. Copy the generated `firebaseConfig` object snippet:
   ```javascript
   const firebaseConfig = {
     apiKey: "AIzaSy...",
     authDomain: "your-project.firebaseapp.com",
     projectId: "your-project",
     storageBucket: "your-project.appspot.com",
     messagingSenderId: "123456789",
     appId: "1:123456789:web:abcdef"
   };
   ```

---

## 4. Local Project Configuration Files

### 4.1 Create `firebase-config.example.js`
A template is placed in `frontend/js/firebase-config.example.js` for version control.

### 4.2 Populate `frontend/js/firebase-config.js`
Create `frontend/js/firebase-config.js` containing your project's active credentials:
```javascript
// EcoPlastic Firebase Configuration (Spark Tier)
window.ECOPLASTIC_FIREBASE_CONFIG = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};
```

---

## 5. Spark Plan Verification & Cost Gate Check

Before moving to Phase 3:
1. In Firebase Console, check bottom left: It must state **Spark Plan (Free)**.
2. Confirm no billing account or credit card is attached.
3. Confirm that Cloud Functions are NOT initialized in the workspace.
4. Confirm `firebase-config.js` is added to `.gitignore`.

---

## 6. Trusted Administrator Provisioning Process (Manual Firebase Console Bootstrap)

Under the Spark ($0) plan without a deployed trusted backend server or Cloud Functions:
- **Zero Client Privilege**: The frontend client contains **zero** code or scripts to promote users or modify roles.
- **Console-Only Escalation**: Initial administrator designation is performed strictly out-of-band via the Firebase Console:

### Step 6.1: Administrator Account Registration
1. Have the designated administrator sign up normally through the EcoPlastic app (`/signup.html`) using their official administrative email address.
2. Upon registration, their account is initialized in Firestore `/users/{uid}` with `role: "resident"`.

### Step 6.2: Manual Role Elevation in Firebase Console
1. Open the [Firebase Console](https://console.firebase.google.com/) and go to project **`eco-plastic-11a69`**.
2. Navigate to **Build > Authentication > Users** and copy the `User UID` for the administrator's email.
3. Navigate to **Build > Firestore Database > Data tab**.
4. Select the `users` collection and click the document matching the administrator's `User UID`.
5. Locate the `role` field (or click *Add field* if not present):
   - **Field name**: `role`
   - **Type**: `string`
   - **Value**: `admin`
6. Click **Save**.

Because Firebase Console operations bypass client-side limitations and rules, this grants administrative authorization without exposing any elevation endpoints, tokens, or scripts to the client browser. All subsequent Firestore rules and backend operations will verify `get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin'`.
