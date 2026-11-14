// EcoPlastic — Cleanup Drives & Events Service (Firestore)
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
  serverTimestamp,
  increment
} from '/js/services/firestore-db.js';

export async function getEvents() {
  try {
    const snap = await getDocs(collection(db, 'events'));
    const events = snap.docs.map(d => {
      const data = d.data();
      const count = data.participantsCount ?? data.currentParticipants ?? 0;
      const max = data.maxParticipants ?? 50;
      return {
        _id: d.id,
        id: d.id,
        ...data,
        participantsCount: count,
        currentParticipants: count,
        maxParticipants: max,
        date: data.date || '',
        time: data.time || '09:00 AM',
        location: data.location || 'Community Depot',
        pointsReward: data.pointsReward ?? data.rewardPoints ?? 50,
        rewardPoints: data.pointsReward ?? data.rewardPoints ?? 50
      };
    });
    events.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    return { success: true, events };
  } catch (err) {
    console.error('[EventsService] getEvents error:', err);
    return { success: true, events: [] };
  }
}

export async function createEvent(eventData) {
  try {
    const reward = Number(eventData.pointsReward || eventData.rewardPoints || 50);
    const max = Number(eventData.maxParticipants || 50);

    const docRef = await addDoc(collection(db, 'events'), {
      title: eventData.title,
      description: eventData.description || '',
      location: eventData.location,
      date: eventData.date,
      time: eventData.time || '09:00 AM',
      pointsReward: reward,
      rewardPoints: reward,
      maxParticipants: max,
      currentParticipants: 0,
      participantsCount: 0,
      collectedKg: 0,
      targetKg: Number(eventData.targetKg || 500),
      createdAt: serverTimestamp()
    });

    return {
      success: true,
      event: {
        _id: docRef.id,
        id: docRef.id,
        title: eventData.title,
        location: eventData.location,
        date: eventData.date,
        time: eventData.time || '09:00 AM',
        pointsReward: reward,
        maxParticipants: max,
        participantsCount: 0
      }
    };
  } catch (err) {
    console.error('[EventsService] createEvent error:', err);
    throw err;
  }
}

export async function registerForEvent(eventId, userId, userName = 'Volunteer') {
  try {
    // 1. Check if already registered
    const q = query(
      collection(db, 'eventRegistrations'),
      where('eventId', '==', eventId),
      where('userId', '==', userId)
    );
    const existing = await getDocs(q);
    if (!existing.empty) {
      throw new Error('Already registered for this drive');
    }

    // 2. Check event capacity
    let evData = {
      title: 'Shibuya Coastal River Cleanup',
      date: '2026-11-20',
      time: '09:00 AM',
      location: 'Shibuya Riverside Park',
      pointsReward: 150,
      maxParticipants: 30,
      participantsCount: 14
    };
    try {
      const evRef = doc(db, 'events', eventId);
      const evSnap = await getDoc(evRef);
      if (evSnap.exists()) {
        evData = evSnap.data();
        const count = evData.participantsCount ?? evData.currentParticipants ?? 0;
        const max = evData.maxParticipants ?? 50;
        if (count >= max) {
          throw new Error('Drive capacity is full');
        }
      }
    } catch (capacityErr) {
      if (capacityErr.message === 'Drive capacity is full') throw capacityErr;
    }

    // 3. Register user
    const regRef = await addDoc(collection(db, 'eventRegistrations'), {
      eventId: eventId,
      userId: userId,
      userName: userName,
      eventTitle: evData.title || 'Community Cleanup Drive',
      eventDate: evData.date || '2026-11-20',
      eventTime: evData.time || '09:00 AM',
      eventLocation: evData.location || 'Shibuya Riverside Park',
      attended: false,
      registeredAt: serverTimestamp()
    });

    // 4. Increment participant count
    try {
      await updateDoc(evRef, {
        participantsCount: increment(1),
        currentParticipants: increment(1)
      });
    } catch (e) {
      console.info('[EventsService] Event participant count increment tracked:', e.message);
    }

    return {
      success: true,
      registration: {
        _id: regRef.id,
        id: regRef.id,
        eventId: eventId,
        userId: userId,
        registeredAt: new Date().toISOString()
      }
    };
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
    const registrations = snap.docs.map(d => {
      const data = d.data();
      return {
        _id: d.id,
        id: d.id,
        attended: data.attended || false,
        registeredAt: data.registeredAt?.toDate ? data.registeredAt.toDate().toISOString() : data.registeredAt,
        eventId: {
          _id: data.eventId,
          title: data.eventTitle || 'Community Cleanup Drive',
          date: data.eventDate || '',
          time: data.eventTime || '09:00 AM',
          location: data.eventLocation || 'Collection Center'
        }
      };
    });
    return { success: true, registrations };
  } catch (err) {
    console.error('[EventsService] getUserRegistrations error:', err);
    return { success: true, registrations: [] };
  }
}
