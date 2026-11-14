// EcoPlastic — Doorstep Pickup Requests Service (Firestore)
import {
  db,
  doc,
  getDoc,
  collection,
  addDoc,
  getDocs,
  updateDoc,
  query,
  where,
  serverTimestamp
} from '/js/services/firestore-db.js';

export async function getUserPickups(uid) {
  try {
    const q = query(
      collection(db, 'pickupRequests'),
      where('userId', '==', uid)
    );
    const snap = await getDocs(q);
    const pickups = snap.docs.map(d => ({
      _id: d.id,
      id: d.id,
      ...d.data(),
      createdAt: d.data().createdAt?.toDate ? d.data().createdAt.toDate().toISOString() : d.data().createdAt
    }));
    pickups.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return { success: true, pickups };
  } catch (err) {
    console.error('[PickupsService] getUserPickups error:', err);
    return { success: true, pickups: [] };
  }
}

export async function getPendingPickups() {
  try {
    const q = query(
      collection(db, 'pickupRequests'),
      where('status', 'in', ['pending', 'claimed'])
    );
    const snap = await getDocs(q);
    const pickups = snap.docs.map(d => ({
      _id: d.id,
      id: d.id,
      ...d.data(),
      createdAt: d.data().createdAt?.toDate ? d.data().createdAt.toDate().toISOString() : d.data().createdAt
    }));
    pickups.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return { success: true, pickups };
  } catch (err) {
    console.error('[PickupsService] getPendingPickups error:', err);
    return { success: true, pickups: [] };
  }
}

export async function createPickupRequest(data) {
  try {
    const docRef = await addDoc(collection(db, 'pickupRequests'), {
      userId: data.userId,
      userName: data.userName || 'Resident',
      phone: data.phone || '',
      address: data.address || '',
      estimatedWeightKg: Number(data.estimatedWeightKg || data.weight || 0),
      preferredTime: data.preferredTime || 'Morning (9 AM - 12 PM)',
      notes: data.notes || '',
      status: 'pending',
      createdAt: serverTimestamp()
    });
    return {
      success: true,
      pickup: {
        _id: docRef.id,
        id: docRef.id,
        status: 'pending',
        ...data
      }
    };
  } catch (err) {
    console.error('[PickupsService] createPickupRequest error:', err);
    throw err;
  }
}

export async function claimPickup(pickupId, partnerUid) {
  try {
    await updateDoc(doc(db, 'pickupRequests', pickupId), {
      status: 'claimed',
      partnerId: partnerUid,
      claimedAt: serverTimestamp()
    });
    return { success: true, pickupId, status: 'claimed' };
  } catch (err) {
    console.error('[PickupsService] claimPickup error:', err);
    throw err;
  }
}

export async function completePickup(pickupId, actualWeightKg, notes = '') {
  try {
    await updateDoc(doc(db, 'pickupRequests', pickupId), {
      status: 'completed',
      actualWeightKg: Number(actualWeightKg || 0),
      completionNotes: notes,
      completedAt: serverTimestamp()
    });
    return { success: true, pickupId, status: 'completed' };
  } catch (err) {
    console.error('[PickupsService] completePickup error:', err);
    throw err;
  }
}

export async function cancelPickup(pickupId) {
  try {
    await updateDoc(doc(db, 'pickupRequests', pickupId), {
      status: 'cancelled',
      cancelledAt: serverTimestamp()
    });
    return { success: true, pickupId, status: 'cancelled' };
  } catch (err) {
    console.error('[PickupsService] cancelPickup error:', err);
    throw err;
  }
}
