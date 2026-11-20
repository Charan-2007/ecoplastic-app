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

// Clean local fallback certified depots exclusively in Bhimavaram & Andhra Pradesh
export const DEFAULT_FALLBACK_CENTERS = [
  {
    _id: 'center_bhimavaram_central',
    id: 'center_bhimavaram_central',
    name: 'Bhimavaram Central Depot',
    address: 'Kovvada Road, Bhimavaram',
    contactNumber: '+91 8816 225588',
    phone: '+91 8816 225588',
    lat: 16.5449,
    lng: 81.5212,
    coordinates: { lat: 16.5449, lng: 81.5212 },
    timings: '08:00 - 18:00',
    acceptedPolymers: ['PET', 'HDPE', 'PP', 'LDPE'],
    acceptedTypes: ['PET', 'HDPE', 'PP', 'LDPE'],
    isActive: true,
    status: 'active'
  },
  {
    _id: 'center_bhimavaram_town',
    id: 'center_bhimavaram_town',
    name: 'Bhimavaram Town Hub',
    address: 'Undi Road, Bhimavaram',
    contactNumber: '+91 8816 229911',
    phone: '+91 8816 229911',
    lat: 16.5385,
    lng: 81.5280,
    coordinates: { lat: 16.5385, lng: 81.5280 },
    timings: '08:30 - 18:30',
    acceptedPolymers: ['PET', 'HDPE', 'PP', 'PS'],
    acceptedTypes: ['PET', 'HDPE', 'PP', 'PS'],
    isActive: true,
    status: 'active'
  },
  {
    _id: 'center_eluru_hub',
    id: 'center_eluru_hub',
    name: 'Eluru Recycling Hub',
    address: 'Powerpet Station Road, Eluru',
    contactNumber: '+91 8812 233445',
    phone: '+91 8812 233445',
    lat: 16.7107,
    lng: 81.0952,
    coordinates: { lat: 16.7107, lng: 81.0952 },
    timings: '08:30 - 17:30',
    acceptedPolymers: ['PET', 'HDPE', 'PP'],
    acceptedTypes: ['PET', 'HDPE', 'PP'],
    isActive: true,
    status: 'active'
  },
  {
    _id: 'center_vijayawada_green',
    id: 'center_vijayawada_green',
    name: 'Vijayawada Green Depot',
    address: 'MG Road, Vijayawada',
    contactNumber: '+91 866 2445566',
    phone: '+91 866 2445566',
    lat: 16.5062,
    lng: 80.6480,
    coordinates: { lat: 16.5062, lng: 80.6480 },
    timings: '08:00 - 19:00',
    acceptedPolymers: ['PET', 'HDPE', 'PP', 'LDPE', 'Other'],
    acceptedTypes: ['PET', 'HDPE', 'PP', 'LDPE', 'Other'],
    isActive: true,
    status: 'active'
  }
];

export async function getCollectionCenters() {
  try {
    const snap = await getDocs(collection(db, 'collectionCenters'));
    if (!snap.empty) {
      const centers = snap.docs.map(d => {
        const data = d.data();
        const lat = Number(data.lat || data.coordinates?.lat || 16.5449);
        const lng = Number(data.lng || data.coordinates?.lng || 81.5212);
        const polymers = data.acceptedPolymers || data.acceptedTypes || ['PET', 'HDPE', 'PP'];
        return {
          _id: d.id,
          id: d.id,
          ...data,
          lat: lat,
          lng: lng,
          coordinates: { lat: lat, lng: lng },
          acceptedPolymers: polymers,
          acceptedTypes: polymers
        };
      });
      if (centers.length > 0) {
        return { success: true, centers };
      }
    }
    // Fallback when Firestore collection is empty
    return { success: true, centers: DEFAULT_FALLBACK_CENTERS };
  } catch (err) {
    console.warn('[CentersService] getCollectionCenters error, using fallback centers:', err);
    return { success: true, centers: DEFAULT_FALLBACK_CENTERS };
  }
}

export async function getCenterById(centerId) {
  try {
    const snap = await getDoc(doc(db, 'collectionCenters', centerId));
    if (snap && snap.exists()) {
      const data = snap.data();
      const lat = Number(data.lat || data.coordinates?.lat || 16.5449);
      const lng = Number(data.lng || data.coordinates?.lng || 81.5212);
      return {
        _id: snap.id,
        id: snap.id,
        ...data,
        lat: lat,
        lng: lng,
        coordinates: { lat, lng }
      };
    }
  } catch (err) {
    console.warn('[CentersService] getCenterById error, checking fallbacks:', err);
  }

  // Fallback lookup
  const fallback = DEFAULT_FALLBACK_CENTERS.find(c => c._id === centerId || c.id === centerId);
  return fallback || null;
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
