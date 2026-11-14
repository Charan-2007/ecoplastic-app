// EcoPlastic — Append-Only Audit Logging Service (Firestore)
import {
  db,
  collection,
  addDoc,
  getDocs,
  query,
  where,
  limit,
  serverTimestamp
} from '/js/services/firestore-db.js';

export async function logAction(userId, userName, userRole, action, metadata = {}) {
  try {
    if (!userId) return { success: false, message: 'Missing userId' };
    const docRef = await addDoc(collection(db, 'auditLogs'), {
      userId: userId,
      userName: userName || 'User',
      userRole: userRole || 'resident',
      action: action,
      metadata: metadata,
      timestamp: serverTimestamp()
    });
    return { success: true, logId: docRef.id };
  } catch (err) {
    // Audit logging should not crash client workflows
    console.warn('[AuditService] logAction warning:', err.message);
    return { success: false, error: err.message };
  }
}

export async function getUserLogs(uid, maxCount = 50) {
  try {
    const q = query(
      collection(db, 'auditLogs'),
      where('userId', '==', uid),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    const logs = snap.docs.map(d => ({
      _id: d.id,
      id: d.id,
      ...d.data(),
      timestamp: d.data().timestamp?.toDate ? d.data().timestamp.toDate().toISOString() : d.data().timestamp
    }));
    logs.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    return { success: true, logs };
  } catch (err) {
    console.error('[AuditService] getUserLogs error:', err);
    return { success: true, logs: [] };
  }
}

export async function getAllLogs(maxCount = 100) {
  try {
    const q = query(collection(db, 'auditLogs'), limit(maxCount));
    const snap = await getDocs(q);
    const logs = snap.docs.map(d => ({
      _id: d.id,
      id: d.id,
      ...d.data(),
      timestamp: d.data().timestamp?.toDate ? d.data().timestamp.toDate().toISOString() : d.data().timestamp
    }));
    logs.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    return { success: true, logs };
  } catch (err) {
    console.error('[AuditService] getAllLogs error:', err);
    return { success: true, logs: [] };
  }
}
