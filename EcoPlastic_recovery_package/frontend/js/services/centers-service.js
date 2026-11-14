// EcoPlastic — Collection Centers Service (Firestore)
import {
  db,
  doc,
  getDoc,
  collection,
  getDocs,
  addDoc,
  serverTimestamp
} from '/js/services/firestore-db.js';

export async function getCollectionCenters() {
  try {
    const snap = await getDocs(collection(db, 'collectionCenters'));
    const centers = snap.docs.map(d => ({
      _id: d.id,
      id: d.id,
      ...d.data()
    }));
    return { success: true, centers };
  } catch (err) {
    console.error('[CentersService] getCollectionCenters error:', err);
    return { success: true, centers: [] };
  }
}

export async function getCenterById(centerId) {
  try {
    const snap = await getDoc(doc(db, 'collectionCenters', centerId));
    if (!snap.exists()) return null;
    return { _id: snap.id, id: snap.id, ...snap.data() };
  } catch (err) {
    console.error('[CentersService] getCenterById error:', err);
    throw err;
  }
}

export async function getNearbyCenters(userLat, userLng, maxDistKm = 25) {
  const result = await getCollectionCenters();
  if (!result.centers || result.centers.length === 0) return { success: true, centers: [] };

  // Calculate Haversine distance
  function calcDist(lat1, lon1, lat2, lon2) {
    const R = 6371; // km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  const nearby = result.centers.map(c => {
    let dist = null;
    if (c.location && c.location.lat && c.location.lng && userLat && userLng) {
      dist = calcDist(userLat, userLng, c.location.lat, c.location.lng);
    }
    return { ...c, distanceKm: dist ? Math.round(dist * 10) / 10 : null };
  });

  nearby.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  return { success: true, centers: nearby };
}

export async function createCenter(centerData) {
  try {
    const docRef = await addDoc(collection(db, 'collectionCenters'), {
      ...centerData,
      createdAt: serverTimestamp()
    });
    return { success: true, centerId: docRef.id };
  } catch (err) {
    console.error('[CentersService] createCenter error:', err);
    throw err;
  }
}
