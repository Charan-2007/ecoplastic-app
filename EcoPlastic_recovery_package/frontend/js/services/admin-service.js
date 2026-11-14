// EcoPlastic — Admin Panel & Aggregations Service (Firestore)
import {
  db,
  doc,
  collection,
  getDocs,
  updateDoc,
  query,
  where,
  serverTimestamp
} from '/js/services/firestore-db.js';

export async function getAdminStats() {
  try {
    const [usersSnap, depositsSnap, pickupsSnap, centersSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'deposits')),
      getDocs(collection(db, 'pickupRequests')),
      getDocs(collection(db, 'collectionCenters'))
    ]);

    let totalRecycledKg = 0;
    depositsSnap.docs.forEach(d => {
      const data = d.data();
      if (data.status === 'verified') {
        totalRecycledKg += Number(data.verifiedWeightKg || data.estimatedWeightKg || 0);
      }
    });

    let pendingPickups = 0;
    pickupsSnap.docs.forEach(d => {
      if (d.data().status === 'pending') pendingPickups++;
    });

    return {
      success: true,
      stats: {
        totalUsers: usersSnap.size,
        totalRecycledKg: Number(totalRecycledKg.toFixed(2)),
        totalCO2ReducedKg: Number((totalRecycledKg * 1.5).toFixed(2)),
        pendingPickups: pendingPickups,
        activeCenters: centersSnap.size,
        totalDeposits: depositsSnap.size
      }
    };
  } catch (err) {
    console.error('[AdminService] getAdminStats error:', err);
    return {
      success: true,
      stats: { totalUsers: 0, totalRecycledKg: 0, totalCO2ReducedKg: 0, pendingPickups: 0, activeCenters: 0 }
    };
  }
}

export async function getUsersList(roleFilter = null) {
  try {
    let q = collection(db, 'users');
    if (roleFilter) {
      q = query(q, where('role', '==', roleFilter));
    }
    const snap = await getDocs(q);
    const users = snap.docs.map(d => ({
      _id: d.id,
      id: d.id,
      ...d.data()
    }));
    return { success: true, users };
  } catch (err) {
    console.error('[AdminService] getUsersList error:', err);
    return { success: true, users: [] };
  }
}

export async function updateUserRole(userId, newRole, newApprovalStatus = 'approved') {
  try {
    await updateDoc(doc(db, 'users', userId), {
      role: newRole,
      approvalStatus: newApprovalStatus,
      updatedAt: serverTimestamp()
    });
    return { success: true, userId, newRole, newApprovalStatus };
  } catch (err) {
    console.error('[AdminService] updateUserRole error:', err);
    throw err;
  }
}
