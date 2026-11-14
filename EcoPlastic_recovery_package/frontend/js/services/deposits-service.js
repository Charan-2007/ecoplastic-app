// EcoPlastic — Waste Deposits Service (Firestore)
import {
  db,
  doc,
  getDoc,
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  runTransaction,
  serverTimestamp,
  increment
} from '/js/services/firestore-db.js';

export async function getUserDeposits(uid) {
  try {
    const q = query(
      collection(db, 'deposits'),
      where('userId', '==', uid)
    );
    const snap = await getDocs(q);
    const deposits = snap.docs.map(d => ({
      _id: d.id,
      id: d.id,
      ...d.data(),
      createdAt: d.data().createdAt?.toDate ? d.data().createdAt.toDate().toISOString() : d.data().createdAt
    }));
    deposits.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return { success: true, deposits };
  } catch (err) {
    console.error('[DepositsService] getUserDeposits error:', err);
    return { success: true, deposits: [] };
  }
}

export async function getCenterDeposits(centerId) {
  try {
    const q = query(
      collection(db, 'deposits'),
      where('centerId', '==', centerId)
    );
    const snap = await getDocs(q);
    const deposits = snap.docs.map(d => ({
      _id: d.id,
      id: d.id,
      ...d.data(),
      createdAt: d.data().createdAt?.toDate ? d.data().createdAt.toDate().toISOString() : d.data().createdAt
    }));
    deposits.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return { success: true, deposits };
  } catch (err) {
    console.error('[DepositsService] getCenterDeposits error:', err);
    return { success: true, deposits: [] };
  }
}

export async function createDeposit(data) {
  try {
    const code = 'DEP-' + Math.random().toString(36).substring(2, 8).toUpperCase();
    const docRef = await addDoc(collection(db, 'deposits'), {
      userId: data.userId,
      userName: data.userName || 'Resident',
      centerId: data.centerId,
      centerName: data.centerName || 'EcoCenter',
      wasteType: data.wasteType || 'Plastic',
      plasticCategory: data.plasticCategory || 'PET #1',
      estimatedWeightKg: Number(data.estimatedWeightKg || data.weight || 0),
      depositCode: code,
      status: 'pending',
      createdAt: serverTimestamp()
    });
    return {
      success: true,
      deposit: {
        _id: docRef.id,
        id: docRef.id,
        depositCode: code,
        status: 'pending',
        ...data
      }
    };
  } catch (err) {
    console.error('[DepositsService] createDeposit error:', err);
    throw err;
  }
}

export async function verifyDeposit(depositId, verifiedWeightKg, pointsEarned, partnerUid) {
  try {
    const depositRef = doc(db, 'deposits', depositId);
    
    // Execute atomic transaction to verify deposit and credit user's points
    const result = await runTransaction(db, async (transaction) => {
      const depSnap = await transaction.get(depositRef);
      if (!depSnap.exists()) {
        throw new Error('Deposit not found');
      }
      const depData = depSnap.data();
      if (depData.status !== 'pending') {
        throw new Error(`Deposit already ${depData.status}`);
      }

      const userRef = doc(db, 'users', depData.userId);
      const userSnap = await transaction.get(userRef);

      const weight = Number(verifiedWeightKg || depData.estimatedWeightKg || 1);
      const points = Number(pointsEarned || Math.round(weight * 10));
      const co2Offset = Number((weight * 1.5).toFixed(2));

      // 1. Update deposit document
      transaction.update(depositRef, {
        status: 'verified',
        verifiedWeightKg: weight,
        pointsAwarded: points,
        co2ReducedKg: co2Offset,
        verifiedBy: partnerUid,
        verifiedAt: serverTimestamp()
      });

      // 2. Increment user points, totalRecycledKg, and co2ReducedKg
      if (userSnap.exists()) {
        transaction.update(userRef, {
          'residentProfile.points': increment(points),
          'residentProfile.totalRecycledKg': increment(weight),
          'residentProfile.co2ReducedKg': increment(co2Offset),
          updatedAt: serverTimestamp()
        });
      }

      return { weight, points, co2Offset };
    });

    return { success: true, ...result };
  } catch (err) {
    console.error('[DepositsService] verifyDeposit error:', err);
    throw err;
  }
}

export async function getDepositStats(uid) {
  try {
    const result = await getUserDeposits(uid);
    const deposits = result.deposits || [];
    let totalKg = 0;
    let verifiedCount = 0;
    let pendingCount = 0;

    deposits.forEach(d => {
      if (d.status === 'verified') {
        totalKg += Number(d.verifiedWeightKg || d.estimatedWeightKg || 0);
        verifiedCount++;
      } else if (d.status === 'pending') {
        pendingCount++;
      }
    });

    return {
      success: true,
      stats: {
        totalDeposits: deposits.length,
        verifiedCount,
        pendingCount,
        totalRecycledKg: Number(totalKg.toFixed(2)),
        co2ReducedKg: Number((totalKg * 1.5).toFixed(2))
      }
    };
  } catch (err) {
    console.error('[DepositsService] getDepositStats error:', err);
    return { success: true, stats: { totalDeposits: 0, totalRecycledKg: 0, co2ReducedKg: 0 } };
  }
}
