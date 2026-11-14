// EcoPlastic — Cleanup Drives & Events Service (Firestore)
import {
  db,
  doc,
  getDoc,
  collection,
  addDoc,
  getDocs,
  query,
  where,
  serverTimestamp
} from '/js/services/firestore-db.js';

export async function getEvents() {
  try {
    const snap = await getDocs(collection(db, 'events'));
    const events = snap.docs.map(d => ({
      _id: d.id,
      id: d.id,
      ...d.data()
    }));
    return { success: true, events };
  } catch (err) {
    console.error('[EventsService] getEvents error:', err);
    return { success: true, events: [] };
  }
}

export async function createEvent(eventData) {
  try {
    const docRef = await addDoc(collection(db, 'events'), {
      title: eventData.title,
      description: eventData.description || '',
      location: eventData.location,
      date: eventData.date,
      time: eventData.time || '09:00 AM',
      targetKg: Number(eventData.targetKg || 500),
      collectedKg: 0,
      participantsCount: 0,
      rewardPoints: Number(eventData.rewardPoints || 50),
      createdAt: serverTimestamp()
    });
    return { success: true, eventId: docRef.id };
  } catch (err) {
    console.error('[EventsService] createEvent error:', err);
    throw err;
  }
}

export async function registerForEvent(eventId, userId, userName = 'Volunteer') {
  try {
    const docRef = await addDoc(collection(db, 'eventRegistrations'), {
      eventId: eventId,
      userId: userId,
      userName: userName,
      registeredAt: serverTimestamp()
    });
    return { success: true, registrationId: docRef.id };
  } catch (err) {
    console.error('[EventsService] registerForEvent error:', err);
    throw err;
  }
}

export async function getUserRegistrations(uid) {
  try {
    const q = query(
      collection(db, 'eventRegistrations'),
      where('userId', '==', uid)
    );
    const snap = await getDocs(q);
    const registrations = snap.docs.map(d => ({
      _id: d.id,
      id: d.id,
      ...d.data()
    }));
    return { success: true, registrations };
  } catch (err) {
    console.error('[EventsService] getUserRegistrations error:', err);
    return { success: true, registrations: [] };
  }
}
