# EcoPlastic — Phase 6 Owner Action Guide
## Manual Console Configurations, Security Attestation, and Workstation Setup

> **STATUS:** ARCHITECTURE & PLANNING REVIEW ONLY — DO NOT EXECUTE PRIOR TO FORMAL PHASE 6 APPROVAL  
> **PROJECT:** `eco-plastic-11a69`  
> **PROJECT REGION:** `asia-south1` (Cloud Firestore default)  
> **SPARK TIER GUARD:** $0.00 Free Tier Only (No Billing Account Linking)  
> **DATE:** November 14, 2026  

---

## 1. Overview & Critical Safety Protocol

This document provides the exact step-by-step checklist of manual administrative actions that **only the project owner** can perform.

> [!CAUTION] **STRICT SAFETY PROTOCOL — DO NOT DEVIATE:**  
> 1. **DO NOT link a credit card or billing account** to project `eco-plastic-11a69`.  
> 2. **DO NOT upgrade to the Blaze plan.** Keep the Spark ($0.00) plan active.  
> 3. **DO NOT click "Enforce App Check"** until client development and debug token registration are 100% verified. Enforcing prematurely will block all un-attested clients and break local development.  
> 4. **DO NOT select "Agent Platform (Vertex AI)"** when configuring AI Logic. You must select **"Gemini Developer API"** to stay within the zero-cost free tier.  
> 5. **DO NOT delete or modify existing Firestore documents, collections, or indexes.**

---

## 2. Checklist Summary

| # | Stage | Action Description | Location | Changes Live Settings? | Prerequisite For |
|:---:|:---:|---|---|:---:|:---:|
| **1** | 6.1 | Verify Spark ($0.00) Plan Status | Firebase Console | No (Read-only) | All Phase 6 stages |
| **2** | 6.1 | Enable Firebase AI Logic (Gemini Developer API) | Firebase Console | **Yes (Enables API)** | Stage 6.1 & 6.2 |
| **3** | 6.1 | Create reCAPTCHA Enterprise Web Key | Google Cloud Console | **Yes (Generates Key)** | Stage 6.1 Web Production |
| **4** | 6.1 | Register Web App with App Check | Firebase Console | **Yes (Registers Provider)**| Stage 6.1 Web Production |
| **5** | 6.1 | Register Development App Check Debug Token | Firebase Console | **Yes (Whitelists Token)** | Stage 6.1 Local Dev |
| **6** | 6.4 | Install OpenJDK 17/21 on Workstation | Local Windows Host | No (Local machine) | Stage 6.4 Android Build |
| **7** | 6.4 | Install Android Studio & Android SDK Platform 34 | Local Windows Host | No (Local machine) | Stage 6.4 Android Build |
| **8** | 6.4 | Confirm / Authorize Android Application ID | Written Confirmation | No (Design decision) | Stage 6.4 Capacitor Sync |

---

## 3. Step-by-Step Action Instructions

### Action 1: Verify Spark ($0.00) Plan Status

1. Open [Firebase Console](https://console.firebase.google.com/).
2. Select project **`eco-plastic-11a69`**.
3. In the lower-left navigation corner, inspect the plan badge.
4. **Verification:** Confirm the badge reads **"Spark Plan — No cost $0/month"**.
5. **Hazard Check:** If a prompt asks to "Upgrade to Blaze" or "Link Billing Account", select **Cancel / Dismiss**.

---

### Action 2: Enable Firebase AI Logic (Gemini Developer API)

> [!IMPORTANT] **Select Gemini Developer API (NOT Vertex AI):**  
> Firebase AI Logic supports two providers. The Gemini Developer API has a free tier for Spark users. Vertex AI requires a Blaze plan.

1. In the Firebase Console left sidebar, navigate to:  
   **Build $\rightarrow$ AI Logic** (or [console.firebase.google.com/project/eco-plastic-11a69/ailogic](https://console.firebase.google.com/project/eco-plastic-11a69/ailogic)).
2. Click **Get Started**.
3. When prompted to select your AI provider:
   - **SELECT:** **"Gemini Developer API"** *(Free tier eligible, ideal for prototypes and zero-cost apps)*.
   - **DO NOT SELECT:** *"Vertex AI in Firebase / Agent Platform"* *(Requires Blaze plan)*.
4. Follow the setup wizard to complete initialization. This automatically enables the `generativelanguage.googleapis.com` API for project `eco-plastic-11a69`.

---

### Action 3: Create reCAPTCHA Enterprise Key for Production Web App Check

1. Open the [Google Cloud Console reCAPTCHA Enterprise page](https://console.cloud.google.com/security/recaptcha?project=eco-plastic-11a69).
2. Ensure project **`eco-plastic-11a69`** is selected in the top bar.
3. Click **Create Key** (or **+ Create Key**).
4. Fill in the key details:
   - **Key name:** `EcoPlastic Web App Check Key`
   - **Platform type:** Select **Website**.
   - **Domain list:** Add the following domains:
     - `localhost` *(for local browser testing)*
     - `127.0.0.1` *(for loopback testing)*
     - `eco-plastic-11a69.web.app` *(Firebase default hosting domain)*
     - `eco-plastic-11a69.firebaseapp.com` *(Firebase auth domain)*
     - Any custom production domain if applicable.
5. Under **WAF Integration:** Select **None** (standard client-side integration).
6. Click **Create Key**.
7. **Copy and record the generated Key ID** (e.g. `6Ldxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`).  
   *(You will provide this Key ID to be set in `frontend/js/services/ai-config.js` during Stage 6.1 implementation).*

---

### Action 4: Register Web App with App Check in Firebase Console

1. In the Firebase Console left sidebar, navigate to:  
   **Build $\rightarrow$ App Check** (or **Project Settings $\rightarrow$ App Check**).
2. Go to the **Apps** tab.
3. Locate your Web App: **`EcoPlastic Web`** (App ID: `1:908095780558:web:7fa38f9eb8618c38c8c29f`).
4. Click **Register** (or the three dots $\rightarrow$ **Manage Providers**).
5. Select **reCAPTCHA Enterprise**.
6. Paste the **reCAPTCHA Enterprise Key ID** created in Action 3.
7. Set Token TTL (Time-to-Live): Keep the default **1 hour**.
8. Click **Save**.
9. > [!WARNING] **DO NOT CLICK ENFORCE:**  
   > In the **APIs** tab (or Services tab), Cloud Firestore and AI Logic will display an **"Enforce"** button. **Leave them UN-ENFORCED (Monitoring mode only)** until Stage 6.5 end-to-end testing is completely verified.

---

### Action 5: Register Development App Check Debug Token

During local development on `http://localhost:5500` or `http://localhost:8080`, reCAPTCHA Enterprise will reject requests because loopback origins do not generate genuine human risk signals. Firebase requires an **App Check Debug Token**.

1. When the agent mounts the debug provider during Stage 6.1 testing, open DevTools Console on `http://localhost:5500/deposit.html`.
2. Look for the console message:
   ```text
   AppCheck debug token: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx". You will need to add it to your app's App Check settings in the Firebase console for it to work.
   ```
3. Copy the UUID debug token.
4. Go to **Firebase Console $\rightarrow$ App Check $\rightarrow$ Apps tab**.
5. Click the three vertical dots next to your Web App $\rightarrow$ **Manage debug tokens**.
6. Click **Add debug token**.
7. Enter a name (e.g., `Owner Workstation Chrome Dev`) and paste the token string.
8. Click **Save**.

---

### Action 6: Workstation Prerequisite — Install OpenJDK 17 or 21 (For Stage 6.4 Android Build)

Native Android APK generation requires a Java Development Kit (JDK 17 or 21). Currently, Java is not installed on this Windows workstation.

#### Option A: Via Windows Package Manager (PowerShell Administrator — Recommended)

```powershell
winget install Microsoft.OpenJDK.17
```
*(Or Eclipse Adoptium Temurin 17: `winget install EclipseAdoptium.Temurin.17.JDK`)*

#### Option B: Manual Installer

1. Download OpenJDK 17 from [learn.microsoft.com/en-us/java/openjdk/download](https://learn.microsoft.com/en-us/java/openjdk/download) or [adoptium.net](https://adoptium.net/).
2. Run the installer and check the box **"Set JAVA_HOME variable"** and **"Add to PATH"**.
3. Verify installation in a new PowerShell window:
   ```powershell
   java -version
   ```

---

### Action 7: Workstation Prerequisite — Install Android Studio & Android SDK (For Stage 6.4 Android Build)

To build debug APKs for physical Android testing:

1. Download and install **Android Studio** (Koala or Ladybug) from [developer.android.com/studio](https://developer.android.com/studio).
2. During the setup wizard, ensure the following components are selected:
   - **Android SDK** (API Level 34 / Android 14.0 or API Level 35)
   - **Android SDK Command-line Tools (latest)**
   - **Android SDK Build-Tools**
   - **Android SDK Platform-Tools** *(includes `adb.exe`)*
3. Set the environment variable:
   - `ANDROID_HOME`: `C:\Users\charan\AppData\Local\Android\Sdk`
   - Add to `PATH`: `%ANDROID_HOME%\platform-tools` and `%ANDROID_HOME%\cmdline-tools\latest\bin`
4. Verify in PowerShell:
   ```powershell
   adb version
   ```

---

### Action 8: Confirm or Authorize Android Application ID

In [`docs/PHASE6_IMPLEMENTATION_PLAN.md`](file:///c:/Users/charan/Downloads/EcoPlastic_recovery_package/docs/PHASE6_IMPLEMENTATION_PLAN.md), the following Android Application ID is proposed:

- **Proposed App ID:** `org.ecoplastic.app`
- **Proposed App Name:** `EcoPlastic`

#### Owner Decision Required:
Please review and confirm whether you approve `org.ecoplastic.app` or prefer a different package identifier (such as `com.ecoplastic.recycle` or `in.ecoplastic.app`) when you grant implementation approval.
