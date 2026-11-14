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
    const centers = snap.docs.map(d => {
      const data = d.data();
      const lat = Number(data.lat || data.coordinates?.lat || 19.0760);
      const lng = Number(data.lng || data.coordinates?.lng || 72.8777);
      return {
        _id: d.id,
        id: d.id,
        ...data,
        lat: lat,
        lng: lng,
        coordinates: { lat: lat, lng: lng },
        acceptedPolymers: data.acceptedPolymers || ['PET', 'HDPE', 'PP']
      };
    });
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
    const data = snap.data();
    const lat = Number(data.lat || data.coordinates?.lat || 19.0760);
    const lng = Number(data.lng || data.coordinates?.lng || 72.8777);
    return {
      _id: snap.id,
      id: snap.id,
      ...data,
      lat: lat,
      lng: lng,
      coordinates: { lat, lng }
    };
  } catch (err) {
    console.error('[CentersService] getCenterById error:', err);
    throw err;
  }
}

export async function getNearbyCenters(userLat, userLng, maxDistKm = 25) {
  const result = await getCollectionCenters();
  if (!result.centers || result.centers.length === 0) return { success: true, centers: [] };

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
    if (userLat && userLng) {
      dist = calcDist(userLat, userLng, c.lat, c.lng);
    }
    return { ...c, distanceKm: dist ? Math.round(dist * 10) / 10 : null };
  });

  nearby.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  return { success: true, centers: nearby };
}

export async function createCenter(centerData) {
  try {
    const lat = Number(centerData.lat || 19.0760);
    const lng = Number(centerData.lng || 72.8777);

    const docRef = await addDoc(collection(db, 'collectionCenters'), {
      name: centerData.name,
      address: centerData.address,
      lat: lat,
      lng: lng,
      coordinates: { lat, lng },
      timings: centerData.timings || '09:00 - 18:00',
      contactNumber: centerData.contactNumber || '',
      acceptedPolymers: ['PET', 'HDPE', 'PP'],
      createdAt: serverTimestamp()
    });

    return {
      success: true,
      center: {
        _id: docRef.id,
        id: docRef.id,
        name: centerData.name,
        address: centerData.address,
        lat,
        lng,
        coordinates: { lat, lng }
      }
    };
  } catch (err) {
    console.error('[CentersService] createCenter error:', err);
    throw err;
  }
}
