// EcoPlastic — Users & Leaderboard Service (Firestore)
import {
  db,
  doc,
  getDoc,
  updateDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  serverTimestamp
} from '/js/services/firestore-db.js';

export async function getUserProfile(uid) {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return { _id: snap.id, id: snap.id, ...snap.data() };
  } catch (err) {
    console.error('[UsersService] getUserProfile error:', err);
    throw err;
  }
}

export async function updateUserProfile(uid, profileData) {
  try {
    // Only whitelisted fields are allowed by security rules
    const allowed = {};
    if (profileData.displayName !== undefined) allowed.displayName = profileData.displayName;
    if (profileData.name !== undefined) allowed.displayName = profileData.name;
    if (profileData.phoneNumber !== undefined) allowed.phoneNumber = profileData.phoneNumber;
    if (profileData.phone !== undefined) allowed.phoneNumber = profileData.phone;
    if (profileData.photoURL !== undefined) allowed.photoURL = profileData.photoURL;
    if (profileData.address !== undefined) allowed.address = profileData.address;
    if (profileData.preferences !== undefined) allowed.preferences = profileData.preferences;
    allowed.updatedAt = serverTimestamp();

    await updateDoc(doc(db, 'users', uid), allowed);
    return { success: true, updated: allowed };
  } catch (err) {
    console.error('[UsersService] updateUserProfile error:', err);
    throw err;
  }
}

export async function getLeaderboard(topN = 10) {
  try {
    // Query users with role resident ordered by points
    const q = query(
      collection(db, 'users'),
      where('role', '==', 'resident'),
      limit(topN)
    );
    const snap = await getDocs(q);
    const users = snap.docs.map((d, index) => {
      const data = d.data();
      const points = (data.residentProfile && data.residentProfile.points) || 0;
      const recycledKg = (data.residentProfile && data.residentProfile.totalRecycledKg) || 0;
      return {
        _id: d.id,
        id: d.id,
        rank: index + 1,
        name: data.displayName || data.name || data.email?.split('@')[0] || 'Eco Guardian',
        points: points,
        totalRecycledKg: recycledKg,
        badges: (data.residentProfile && data.residentProfile.badges) || []
      };
    });
    // In-memory sort by points descending to avoid composite index requirement on initial load
    users.sort((a, b) => b.points - a.points);
    users.forEach((u, idx) => u.rank = idx + 1);
    return { success: true, leaderboard: users };
  } catch (err) {
    console.error('[UsersService] getLeaderboard error:', err);
    return { success: true, leaderboard: [] };
  }
}
