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

    let totalPlasticKg = 0;
    let totalPointsIssued = 0;
    depositsSnap.docs.forEach(d => {
      const data = d.data();
      if (data.status === 'verified') {
        const wt = Number(data.verifiedWeightKg || data.weightKg || data.estimatedWeightKg || 0);
        totalPlasticKg += wt;
        totalPointsIssued += Number(data.pointsEarned || data.pointsAwarded || Math.round(wt * 10));
      }
    });

    let totalResidents = 0;
    let totalPartners = 0;
    let totalBusinesses = 0;

    const allUsers = usersSnap.docs.map(d => {
      const u = d.data();
      const role = u.role || 'resident';
      if (role === 'resident') totalResidents++;
      else if (role === 'partner') totalPartners++;
      else if (role === 'business') totalBusinesses++;

      return {
        _id: d.id,
        id: d.id,
        name: u.displayName || u.name || u.email?.split('@')[0] || 'Eco Recycler',
        residentProfile: {
          points: u.residentProfile?.points || 0,
          totalRecycledKg: u.residentProfile?.totalRecycledKg || 0,
          co2ReducedKg: u.residentProfile?.co2ReducedKg || 0,
          badges: u.residentProfile?.badges || []
        }
      };
    });

    // Top recyclers sorted by points
    const topRecyclers = allUsers
      .filter(u => u.residentProfile.points > 0 || u.residentProfile.totalRecycledKg > 0)
      .sort((a, b) => b.residentProfile.points - a.residentProfile.points)
      .slice(0, 10);

    const totalCo2SavedKg = totalPlasticKg * 1.5;

    return {
      success: true,
      stats: {
        impact: {
          totalPlasticKg: Number(totalPlasticKg.toFixed(1)),
          totalCo2SavedKg: Number(totalCo2SavedKg.toFixed(1)),
          totalPointsIssued: Math.round(totalPointsIssued),
          activeCenters: centersSnap.size
        },
        users: {
          total: usersSnap.size,
          totalResidents: totalResidents,
          totalPartners: totalPartners,
          totalBusinesses: totalBusinesses
        }
      },
      topRecyclers: topRecyclers
    };
  } catch (err) {
    console.error('[AdminService] getAdminStats error:', err);
    return {
      success: true,
      stats: {
        impact: { totalPlasticKg: 0, totalCo2SavedKg: 0, totalPointsIssued: 0, activeCenters: 0 },
        users: { total: 0, totalResidents: 0, totalPartners: 0, totalBusinesses: 0 }
      },
      topRecyclers: []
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
    const users = snap.docs.map(d => {
      const data = d.data();
      return {
        _id: d.id,
        id: d.id,
        ...data,
        name: data.displayName || data.name || data.email?.split('@')[0] || 'User',
        role: data.role || 'resident',
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : (data.createdAt || new Date().toISOString())
      };
    });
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
