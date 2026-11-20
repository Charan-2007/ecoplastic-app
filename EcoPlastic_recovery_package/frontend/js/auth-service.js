/**
 * EcoPlastic — Firebase Authentication & Role-Based Access Control (RBAC) Service
 * 
 * Production-ready modular implementation using official Google CDN ES Module SDK:
 * - Email/Password & Google Sign-In
 * - Username or Email login resolution
 * - Post-Auth Unique Username & Password setup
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
  updateProfile,
  EmailAuthProvider,
  linkWithCredential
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
      return 'Invalid credentials. Please verify your email/username and password.';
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
    case 'auth/provider-already-linked':
      return 'This account is already linked with this sign-in method.';
    case 'auth/credential-already-in-use':
      return 'This credential is already associated with another account.';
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
      username: metadata.username || null,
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
      username: metadata.username || null,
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
      username: metadata.username || null,
      role: 'resident',
      requestedRole: metadata.requestedRole || 'resident',
      approvalStatus: metadata.requestedRole && metadata.requestedRole !== 'resident' ? 'pending' : 'approved',
      firestoreError: err.message
    };
  }
}

/**
 * Fetch current user profile from Firestore (with local cache fallback)
 */
export async function getUserProfile(uid) {
  if (!uid) return null;
  if (!db) {
    return {
      uid,
      role: 'resident',
      approvalStatus: 'approved',
      username: null,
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
    approvalStatus: 'approved',
    username: null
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

    const hasUsername = Boolean(profile && profile.username && profile.username.trim().length > 0);
    return { success: true, user, profile, hasUsername };
  } catch (err) {
    return { success: false, error: mapAuthError(err), code: err.code };
  }
}

/**
 * Resolve an email address from a username in Firestore
 */
export async function resolveEmailFromUsername(username) {
  if (!username) return null;
  const clean = username.trim().toLowerCase();
  if (!db) {
    try {
      db = getFirestore(app);
    } catch (e) {
      return null;
    }
  }

  try {
    const usernameSnap = await getDoc(doc(db, 'usernames', clean));
    if (usernameSnap.exists()) {
      const data = usernameSnap.data();
      return data?.email || null;
    }
  } catch (err) {
    console.warn('[AuthService] Failed to resolve username to email:', err.message);
  }
  return null;
}

/**
 * Sign in an existing user via Email or Username and Password
 * If identifier does not contain '@', resolves the linked email from `usernames/{clean}`.
 */
export async function signIn(identifier, password) {
  try {
    if (!identifier || !password) {
      return { success: false, error: 'Please enter both your email/username and password.' };
    }

    let targetEmail = identifier.trim();

    // If identifier lacks '@', resolve username to email
    if (!targetEmail.includes('@')) {
      const cleanUsername = targetEmail.toLowerCase();
      if (!db) {
        try {
          db = getFirestore(app);
        } catch (e) {
          console.warn('[AuthService] Firestore unavailable during username lookup:', e);
        }
      }

      if (!db) {
        return {
          success: false,
          error: 'Database connection unavailable to resolve username. Please log in with your email address.'
        };
      }

      const usernameRef = doc(db, 'usernames', cleanUsername);
      const usernameSnap = await getDoc(usernameRef);

      if (!usernameSnap.exists()) {
        return {
          success: false,
          error: 'Username not found. Please verify your credentials or log in with your email address.'
        };
      }

      const uData = usernameSnap.data();
      if (!uData || !uData.email) {
        return {
          success: false,
          error: 'No email address linked to this username. Please log in with your email address.'
        };
      }

      targetEmail = uData.email;
    }

    const cred = await signInWithEmailAndPassword(auth, targetEmail, password);
    const user = cred.user;
    const profile = await getUserProfile(user.uid);
    const hasUsername = Boolean(profile && profile.username && profile.username.trim().length > 0);

    return { success: true, user, profile, hasUsername };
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
    const hasUsername = Boolean(profile && profile.username && profile.username.trim().length > 0);
    return { success: true, user, profile, hasUsername };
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
      const hasUsername = Boolean(profile && profile.username && profile.username.trim().length > 0);
      return { success: true, user: cred.user, profile, hasUsername };
    }
  } catch (err) {
    console.error('[AuthService] Redirect result error:', err);
    return { success: false, error: mapAuthError(err), code: err.code };
  }
  return null;
}

/**
 * Validate username format
 * Rules: 3-20 characters, lowercase alphanumeric and underscore only
 */
export function validateUsernameFormat(username) {
  if (!username || typeof username !== 'string') {
    return { valid: false, error: 'Username is required.' };
  }
  const clean = username.trim().toLowerCase();
  if (clean.length < 3) {
    return { valid: false, error: 'Username must be at least 3 characters long.' };
  }
  if (clean.length > 20) {
    return { valid: false, error: 'Username must not exceed 20 characters.' };
  }
  const regex = /^[a-z0-9_]{3,20}$/;
  if (!regex.test(clean)) {
    return { valid: false, error: 'Username can only contain lowercase letters, numbers, and underscores.' };
  }
  return { valid: true, username: clean };
}

/**
 * Check if a username is available in Firestore
 */
export async function checkUsernameAvailable(username) {
  const validation = validateUsernameFormat(username);
  if (!validation.valid) {
    return { available: false, error: validation.error };
  }

  if (!db) {
    try {
      db = getFirestore(app);
    } catch (e) {
      return { available: false, error: 'Database service unavailable.' };
    }
  }

  try {
    const usernameRef = doc(db, 'usernames', validation.username);
    const snap = await getDoc(usernameRef);
    if (snap.exists()) {
      const data = snap.data();
      if (auth.currentUser && data && data.uid === auth.currentUser.uid) {
        return { available: true, username: validation.username, isSelf: true };
      }
      return { available: false, error: 'This username is already taken. Please choose another.' };
    }
    return { available: true, username: validation.username };
  } catch (err) {
    console.warn('[AuthService] Error checking username availability:', err);
    return { available: false, error: 'Unable to check availability: ' + err.message };
  }
}

/**
 * Complete Profile Setup:
 * 1. Validates username format & availability
 * 2. Reserves username doc in `usernames/{cleanUsername}`
 * 3. Saves username to user doc in `users/{uid}`
 * 4. Optionally links an email/password credential using linkWithCredential
 */
export async function completeUserProfile(username, password = null) {
  const user = auth.currentUser;
  if (!user) {
    return { success: false, error: 'No active session found. Please log in first.' };
  }

  const validation = validateUsernameFormat(username);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }
  const cleanUsername = validation.username;

  if (!db) {
    try {
      db = getFirestore(app);
    } catch (e) {
      return { success: false, error: 'Database service unavailable.' };
    }
  }

  try {
    // 1. Verify availability
    const usernameRef = doc(db, 'usernames', cleanUsername);
    const existingSnap = await getDoc(usernameRef);
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      if (data && data.uid !== user.uid) {
        return { success: false, error: 'Username is already reserved. Please choose a different handle.' };
      }
    }

    // 2. Reserve username doc
    await setDoc(usernameRef, {
      uid: user.uid,
      email: user.email || '',
      createdAt: serverTimestamp()
    });

    // 3. Update user document
    const userRef = doc(db, 'users', user.uid);
    await setDoc(userRef, {
      username: cleanUsername,
      updatedAt: serverTimestamp()
    }, { merge: true });

    // Update Firebase Auth user displayName if not set
    if (!user.displayName) {
      try {
        await updateProfile(user, { displayName: cleanUsername });
      } catch (e) {}
    }

    // 4. Optional / Recommended: Link Email/Password credential
    let passwordLinked = false;
    let passwordError = null;
    if (password && password.trim().length >= 6 && user.email) {
      try {
        const credential = EmailAuthProvider.credential(user.email, password.trim());
        await linkWithCredential(user, credential);
        passwordLinked = true;
      } catch (linkErr) {
        console.warn('[AuthService] Password credential link notice:', linkErr.code, linkErr.message);
        if (linkErr.code === 'auth/provider-already-linked') {
          passwordLinked = true;
        } else if (linkErr.code === 'auth/credential-already-in-use') {
          passwordError = 'This password credential is already linked to another account.';
        } else {
          passwordError = mapAuthError(linkErr);
        }
      }
    }

    const updatedProfile = await getUserProfile(user.uid);
    return {
      success: true,
      profile: updatedProfile,
      passwordLinked,
      passwordError
    };
  } catch (err) {
    console.error('[AuthService] Error completing profile setup:', err);
    return { success: false, error: err.message || 'Failed to complete profile setup.' };
  }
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
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('ecoplastic_logging_out', 'true');
    }
    await fbSignOut(auth);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('ecoplastic_user');
      localStorage.removeItem('ecoplastic_token');
      localStorage.removeItem('ecoplastic_role');
      localStorage.removeItem('ecoplastic_activity_history');
    }
    if (typeof window !== 'undefined' && window.EcoState) {
      window.EcoState.user = {
        name: 'Guest User',
        role: 'resident',
        points: 0,
        totalBagsSaved: 0,
        totalBottlesSaved: 0,
        co2ReducedKg: 0,
        streakDays: 0,
        joinedChallenges: [],
        pledgedSwaps: []
      };
      if (typeof window.EcoState.updateUserUI === 'function') {
        window.EcoState.updateUserUI();
      }
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: mapAuthError(err), code: err.code };
  } finally {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem('ecoplastic_logging_out');
    }
  }
}

/**
 * Universal safe logout helper
 */
if (typeof window !== 'undefined') {
  window.logout = window.logout || async function() {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('ecoplastic_logging_out', 'true');
    }
    try {
      await signOut();
    } catch (err) {
      console.warn('[EcoAuth] Global logout error:', err);
    } finally {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('ecoplastic_logging_out');
      }
      window.location.replace('/login.html');
    }
  };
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
    mapAuthError,
    validateUsernameFormat,
    checkUsernameAvailable,
    completeUserProfile,
    resolveEmailFromUsername
  };
}

export default window.EcoAuth;
