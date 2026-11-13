/**
 * EcoPlastic — Firebase Authentication & Role-Based Access Control (RBAC) Service
 * 
 * Production-ready modular implementation using official Google CDN ES Module SDK:
 * - Email/Password & Google Sign-In
 * - Native session persistence (IndexedDB / LocalPersistence)
 * - Safe user profile & role initialization
 * - Role escalation prevention (effective role 'resident' on creation)
 * - Partner/Business application gating ('requestedRole' + 'approvalStatus: pending')
 * - Full error mapping, loading states, and offline status handling
 */

import { app } from '/js/firebase-config.js';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  signOut as fbSignOut,
  sendPasswordResetEmail,
  onAuthStateChanged as fbOnAuthStateChanged,
  browserLocalPersistence,
  setPersistence,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Initialize Firebase Auth
const auth = getAuth(app);

// Enforce native persistent session
setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn('[AuthService] Persistence warning:', err.message);
});

// Initialize Firestore reference
let db = null;
try {
  db = getFirestore(app);
} catch (e) {
  console.warn('[AuthService] Firestore unavailable during initialization:', e.message);
}

// Google Auth Provider setup
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

/**
 * Friendly error message translator
 */
export function mapAuthError(err) {
  const code = err.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please verify your credentials.';
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists. Please log in.';
    case 'auth/weak-password':
      return 'Password is too weak. Please use at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Google Sign-In was cancelled.';
    case 'auth/popup-blocked':
      return 'Google Sign-In popup was blocked. Switching to secure redirect...';
    case 'auth/network-request-failed':
      return 'Network connection unavailable. Please check your internet connection.';
    case 'auth/too-many-requests':
      return 'Access to this account has been temporarily disabled due to many failed login attempts. Reset your password or try again later.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with the same email address using a different sign-in provider.';
    default:
      return err.message || 'An error occurred during authentication.';
  }
}

/**
 * Safe User Profile Initialization
 * CRITICAL SECURITY INVARIANTS:
 * 1. Effective active role for any client creation is strictly 'resident'.
 * 2. If applicant requested 'partner' or 'business', approvalStatus is initialized strictly to 'pending'.
 * 3. If user document ALREADY exists, NEVER overwrite their role, requestedRole, approvalStatus or points!
 */
export async function safeInitUserProfile(user, metadata = {}) {
  if (!db) {
    console.warn('[AuthService] Firestore is not provisioned yet. Profile persistence deferred.');
    return {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || metadata.displayName || user.email.split('@')[0],
      role: 'resident',
      requestedRole: metadata.requestedRole || 'resident',
      approvalStatus: metadata.requestedRole && metadata.requestedRole !== 'resident' ? 'pending' : 'approved',
      firestorePending: true
    };
  }

  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      // Existing user: NEVER overwrite role or approval status!
      return snap.data();
    }

    // New profile creation
    const requestedRole = ['partner', 'business'].includes(metadata.requestedRole)
      ? metadata.requestedRole
      : 'resident';
    const approvalStatus = requestedRole === 'resident' ? 'approved' : 'pending';

    const newProfile = {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || metadata.displayName || user.email.split('@')[0],
      role: 'resident', // Effective active role is strictly 'resident'
      requestedRole: requestedRole,
      approvalStatus: approvalStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      residentProfile: {
        points: 0,
        totalBagsSaved: 0,
        totalBottlesSaved: 0,
        co2ReducedKg: 0,
        streakDays: 0,
        joinedChallenges: []
      }
    };

    if (requestedRole === 'partner' && metadata.partnerApplication) {
      newProfile.partnerApplication = {
        centerId: metadata.partnerApplication.centerId || '',
        phone: metadata.partnerApplication.phone || '',
        submittedAt: serverTimestamp()
      };
    } else if (requestedRole === 'business' && metadata.businessApplication) {
      newProfile.businessApplication = {
        companyName: metadata.businessApplication.companyName || '',
        website: metadata.businessApplication.website || '',
        description: metadata.businessApplication.description || '',
        submittedAt: serverTimestamp()
      };
    }

    await setDoc(userRef, newProfile);
    return newProfile;
  } catch (err) {
    console.warn('[AuthService] Firestore profile initialization deferred:', err.message);
    return {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || metadata.displayName || user.email.split('@')[0],
      role: 'resident',
      requestedRole: metadata.requestedRole || 'resident',
      approvalStatus: metadata.requestedRole && metadata.requestedRole !== 'resident' ? 'pending' : 'approved',
      firestoreError: err.message
    };
  }
}

/**
 * Fetch current user profile from Firestore (with local cache)
 */
export async function getUserProfile(uid) {
  if (!uid) return null;
  if (!db) {
    return {
      uid,
      role: 'resident',
      approvalStatus: 'approved',
      firestorePending: true
    };
  }

  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      return snap.data();
    }
  } catch (err) {
    console.warn('[AuthService] Failed to fetch user profile:', err.message);
  }

  return {
    uid,
    role: 'resident',
    approvalStatus: 'approved'
  };
}

/**
 * Register a new user via Email and Password
 */
export async function signUp(email, password, metadata = {}) {
  try {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const user = cred.user;

    const displayName = metadata.displayName || email.split('@')[0];
    try {
      await updateProfile(user, { displayName });
    } catch (e) {}

    const profile = await safeInitUserProfile(user, {
      ...metadata,
      displayName
    });

    return { success: true, user, profile };
  } catch (err) {
    return { success: false, error: mapAuthError(err), code: err.code };
  }
}

/**
 * Sign in an existing user via Email and Password
 */
export async function signIn(email, password) {
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    const user = cred.user;
    const profile = await getUserProfile(user.uid);
    return { success: true, user, profile };
  } catch (err) {
    return { success: false, error: mapAuthError(err), code: err.code };
  }
}

/**
 * Sign in with Google (Popup with automatic Redirect fallback)
 */
export async function signInWithGoogle() {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const user = cred.user;
    const profile = await safeInitUserProfile(user, { requestedRole: 'resident' });
    return { success: true, user, profile };
  } catch (err) {
    if (err.code === 'auth/popup-blocked') {
      console.warn('[AuthService] Popup blocked, initiating Google Sign-In redirect...');
      await signInWithRedirect(auth, googleProvider);
      return { success: false, redirecting: true };
    }
    return { success: false, error: mapAuthError(err), code: err.code };
  }
}

/**
 * Handle Google Redirect Result on page return
 */
export async function checkRedirectResult() {
  try {
    const cred = await getRedirectResult(auth);
    if (cred && cred.user) {
      const profile = await safeInitUserProfile(cred.user, { requestedRole: 'resident' });
      return { success: true, user: cred.user, profile };
    }
  } catch (err) {
    console.error('[AuthService] Redirect result error:', err);
    return { success: false, error: mapAuthError(err), code: err.code };
  }
  return null;
}

/**
 * Send Password Reset Email
 */
export async function sendPasswordReset(email) {
  if (!email || !email.includes('@')) {
    return { success: false, error: 'Please provide a valid email address.' };
  }
  try {
    await sendPasswordResetEmail(auth, email.trim());
    return { success: true, message: 'Password reset instructions have been sent to your email.' };
  } catch (err) {
    return { success: false, error: mapAuthError(err), code: err.code };
  }
}

/**
 * Sign Out
 */
export async function signOut() {
  try {
    await fbSignOut(auth);
    return { success: true };
  } catch (err) {
    return { success: false, error: mapAuthError(err), code: err.code };
  }
}

/**
 * Listen to Authentication State Changes
 */
export function onAuthStateChanged(callback) {
  return fbOnAuthStateChanged(auth, async (user) => {
    if (user) {
      const profile = await getUserProfile(user.uid);
      callback(user, profile);
    } else {
      callback(null, null);
    }
  });
}

/**
 * Get Current User synchronously
 */
export function getCurrentUser() {
  return auth.currentUser;
}

// Expose on window.EcoAuth for page scripts and components
if (typeof window !== 'undefined') {
  window.EcoAuth = {
    auth,
    signUp,
    signIn,
    signInWithGoogle,
    checkRedirectResult,
    sendPasswordReset,
    signOut,
    onAuthStateChanged,
    getCurrentUser,
    getUserProfile,
    safeInitUserProfile,
    mapAuthError
  };
}

export default window.EcoAuth;
