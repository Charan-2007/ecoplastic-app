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

### 3.1 Cloud Firestore
1. Navigate to **Build > Firestore Database**.
2. Click **Create database**.
3. **Database mode**: Choose **Standard (Native)** mode.
4. **Location**: Select **`asia-south1 (Mumbai)`** (or nearest regional data center).
5. **Security rules**: Start in production mode (we will deploy our audited `firestore.rules`).
6. Click **Create**.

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
