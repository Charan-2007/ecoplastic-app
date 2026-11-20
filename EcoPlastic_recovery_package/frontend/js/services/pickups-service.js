// EcoPlastic — Doorstep Pickup Requests Service (Firestore)
import {
  db,
  doc,
  getDoc,
  collection,
  addDoc,
  getDocs,
  updateDoc,
  runTransaction,
  query,
  where,
  serverTimestamp,
  increment
} from '/js/services/firestore-db.js';

export async function getUserPickups(uid) {
  try {
    const q = query(
      collection(db, 'pickupRequests'),
      where('userId', '==', uid)
    );
    const snap = await getDocs(q);
    const pickups = snap.docs.map(d => {
      const data = d.data();
      return {
        _id: d.id,
        id: d.id,
        ...data,
        weightKgEstimate: data.weightKgEstimate ?? data.estimatedWeightKg ?? 0,
        plasticType: data.plasticType || 'Mixed Plastics',
        address: data.address || '',
        pickupDate: data.pickupDate || '',
        contactNumber: data.contactNumber || data.phone || '',
        notes: data.notes || '',
        status: data.status || 'pending',
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt
      };
    });
    pickups.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return { success: true, pickups };
  } catch (err) {
    console.error('[PickupsService] getUserPickups error:', err);
    return { success: true, pickups: [] };
  }
}

export async function getPendingPickups() {
  try {
    const snap = await getDocs(collection(db, 'pickupRequests'));
    const pickups = snap.docs.map(d => {
      const data = d.data();
      return {
        _id: d.id,
        id: d.id,
        ...data,
        userId: { name: data.userName || 'Resident', _id: data.userId },
        weightKgEstimate: data.weightKgEstimate ?? data.estimatedWeightKg ?? 0,
        plasticType: data.plasticType || 'Mixed Plastics',
        address: data.address || '',
        pickupDate: data.pickupDate || '',
        contactNumber: data.contactNumber || data.phone || '',
        notes: data.notes || '',
        status: data.status || 'pending',
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt
      };
    });
    // Filter active items for partner/admin queues
    const active = pickups.filter(p => p.status === 'pending' || p.status === 'approved' || p.status === 'assigned');
    active.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return { success: true, pickups: active };
  } catch (err) {
    console.error('[PickupsService] getPendingPickups error:', err);
    return { success: true, pickups: [] };
  }
}

export async function createPickupRequest(data) {
  try {
    const weight = Number(data.weightKgEstimate || data.estimatedWeightKg || data.weight || 0);
    const plastic = data.plasticType || 'Mixed Plastics';

    const docRef = await addDoc(collection(db, 'pickupRequests'), {
      userId: data.userId,
      userName: data.userName || 'Resident',
      weightKgEstimate: weight,
      estimatedWeightKg: weight,
      plasticType: plastic,
      pickupDate: data.pickupDate || '',
      address: data.address || '',
      contactNumber: data.contactNumber || data.phone || '',
      phone: data.contactNumber || data.phone || '',
      notes: data.notes || '',
      status: 'pending',
      ...(data.clientDraftId ? { clientDraftId: data.clientDraftId } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    return {
      success: true,
      pickup: {
        _id: docRef.id,
        id: docRef.id,
        weightKgEstimate: weight,
        plasticType: plastic,
        pickupDate: data.pickupDate,
        address: data.address,
        contactNumber: data.contactNumber || data.phone,
        notes: data.notes,
        status: 'pending'
      }
    };
  } catch (err) {
    console.error('[PickupsService] createPickupRequest error:', err);
    throw err;
  }
}

export async function updatePickupStatus(pickupId, status, verifiedWeightKg = null, verifiedPlasticType = null, actorUid = null) {
  try {
    const pickupRef = doc(db, 'pickupRequests', pickupId);
    const snap = await getDoc(pickupRef);
    if (!snap.exists()) {
      throw new Error(`Pickup ${pickupId} not found`);
    }
    const currentData = snap.data();

    if (status === 'completed') {
      const weight = Number(verifiedWeightKg || currentData.weightKgEstimate || 1);
      const points = Math.round(weight * 10);
      const co2Offset = Number((weight * 1.5).toFixed(2));
      const plastic = verifiedPlasticType || currentData.plasticType || 'Mixed Plastics';
      const userId = currentData.userId;

      await runTransaction(db, async (transaction) => {
        const livePickupSnap = await transaction.get(pickupRef);
        if (!livePickupSnap.exists()) throw new Error(`Pickup not found`);
        const liveData = livePickupSnap.data();
        if (liveData.status === 'completed') {
          throw new Error(`Pickup ${pickupId} is already completed`);
        }

        // 1. Atomically update pickup request to completed
        transaction.update(pickupRef, {
          status: 'completed',
          verifiedWeightKg: weight,
          verifiedPlasticType: plastic,
          pointsEarned: points,
          co2ReducedKg: co2Offset,
          completedBy: actorUid || 'partner',
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });

        // 2. Atomically credit resident points and recyclables ledger
        if (userId) {
          const userRef = doc(db, 'users', userId);
          transaction.update(userRef, {
            'residentProfile.points': increment(points),
            'residentProfile.totalRecycledKg': increment(weight),
            'residentProfile.co2ReducedKg': increment(co2Offset),
            lastCompletedPickupId: pickupId,
            updatedAt: serverTimestamp()
          });
        }
      });

      return {
        success: true,
        pickup: {
          _id: pickupId,
          id: pickupId,
          ...currentData,
          status: 'completed',
          verifiedWeightKg: weight,
          verifiedPlasticType: plastic,
          pointsEarned: points,
          co2ReducedKg: co2Offset
        }
      };
    } else {
      const updates = {
        status: status,
        updatedAt: serverTimestamp()
      };

      if (status === 'assigned') {
        updates.assignedPartnerId = actorUid || 'partner';
        updates.assignedAt = serverTimestamp();
      } else if (status === 'approved') {
        updates.approvedAt = serverTimestamp();
        updates.approvedBy = actorUid || 'admin';
      } else if (status === 'cancelled') {
        updates.cancelledAt = serverTimestamp();
      }

      await updateDoc(pickupRef, updates);

      return {
        success: true,
        pickup: {
          _id: pickupId,
          id: pickupId,
          ...currentData,
          ...updates
        }
      };
    }
  } catch (err) {
    console.error('[PickupsService] updatePickupStatus error:', err);
    throw err;
  }
}

export async function claimPickup(pickupId, partnerUid) {
  return updatePickupStatus(pickupId, 'assigned', null, null, partnerUid);
}

export async function completePickup(pickupId, actualWeightKg, verifiedPlasticType = 'Mixed Plastics', partnerUid = null) {
  return updatePickupStatus(pickupId, 'completed', actualWeightKg, verifiedPlasticType, partnerUid);
}

export async function cancelPickup(pickupId) {
  return updatePickupStatus(pickupId, 'cancelled');
}
