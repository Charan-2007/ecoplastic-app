// EcoPlastic — Dexie.js Offline Drafts & Store
// Multi-user isolated client-side storage for deposit & pickup drafts

let dbInstance = null;
let dbInitPromise = null;

async function ensureDexie() {
  if (typeof window !== 'undefined' && window.Dexie) {
    return window.Dexie;
  }
  if (typeof window !== 'undefined') {
    if (!window._dexieLoadingPromise) {
      window._dexieLoadingPromise = new Promise((resolve, reject) => {
        const existingScript = document.querySelector('script[src*="dexie"]');
        if (existingScript) {
          existingScript.addEventListener('load', () => resolve(window.Dexie));
          existingScript.addEventListener('error', reject);
          return;
        }
        const s = document.createElement('script');
        s.src = '/js/libs/dexie.min.js';
        s.async = true;
        s.onload = () => resolve(window.Dexie);
        s.onerror = (e) => reject(new Error('Failed to load dexie.min.js: ' + (e?.message || 'Network error')));
        document.head.appendChild(s);
      });
    }
    return window._dexieLoadingPromise;
  }
  throw new Error('Dexie requires a browser DOM environment');
}

export async function getOfflineDb() {
  if (dbInstance) return dbInstance;
  if (dbInitPromise) return dbInitPromise;

  dbInitPromise = (async () => {
    const DexieClass = await ensureDexie();
    const db = new DexieClass('EcoPlasticOfflineDB');

    // Schema definition version 1
    db.version(1).stores({
      depositDrafts: 'id, userId, status, clientDraftId, createdAt, updatedAt',
      pickupDrafts: 'id, userId, status, clientDraftId, createdAt, updatedAt',
      syncQueue: 'id, type, draftId, userId, retryCount, lastAttemptAt'
    });

    await db.open();
    dbInstance = db;
    return db;
  })();

  return dbInitPromise;
}

function generateId(prefix = 'draft') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

// ----------------- DEPOSIT DRAFTS -----------------

export async function saveDepositDraft(userId, data, draftId = null) {
  if (!userId) throw new Error('userId is required for draft isolation');
  const db = await getOfflineDb();
  const now = new Date().toISOString();
  const id = draftId || generateId('dep_draft');
  const clientDraftId = data.clientDraftId || (draftId ? (await getDepositDraft(draftId))?.clientDraftId : generateId('uuid'));

  const draft = {
    id,
    userId,
    clientDraftId: clientDraftId || generateId('uuid'),
    status: data.status || 'DRAFT', // 'DRAFT', 'QUEUED', 'SYNCING', 'SUBMITTED', 'NEEDS_ATTENTION'
    centerId: data.centerId || '',
    centerName: data.centerName || '',
    plasticType: data.plasticType || 'PET',
    estimatedWeightKg: Number(data.estimatedWeightKg || data.weightKg || 1),
    notes: data.notes || '',
    aiAnalysis: data.aiAnalysis || null,
    createdAt: data.createdAt || now,
    updatedAt: now,
    serverDepositId: data.serverDepositId || null,
    serverTrackingCode: data.serverTrackingCode || null,
    syncError: data.syncError || null
  };

  await db.depositDrafts.put(draft);
  return draft;
}

export async function getDepositDrafts(userId, status = null) {
  if (!userId) return [];
  const db = await getOfflineDb();
  let query = db.depositDrafts.where('userId').equals(userId);
  if (status) {
    query = query.filter(d => d.status === status);
  }
  const drafts = await query.toArray();
  return drafts.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
}

export async function getDepositDraft(id) {
  if (!id) return null;
  const db = await getOfflineDb();
  return await db.depositDrafts.get(id);
}

export async function deleteDepositDraft(id) {
  if (!id) return;
  const db = await getOfflineDb();
  await db.depositDrafts.delete(id);
  // Also remove from syncQueue if present
  const queueEntries = await db.syncQueue.where('draftId').equals(id).toArray();
  for (const q of queueEntries) {
    await db.syncQueue.delete(q.id);
  }
}

export async function enqueueDepositDraft(id) {
  const db = await getOfflineDb();
  const draft = await db.depositDrafts.get(id);
  if (!draft) throw new Error(`Draft ${id} not found`);

  const now = new Date().toISOString();
  await db.depositDrafts.update(id, {
    status: 'QUEUED',
    updatedAt: now,
    syncError: null
  });

  const existingQueue = await db.syncQueue.where('draftId').equals(id).first();
  if (existingQueue) {
    await db.syncQueue.update(existingQueue.id, {
      retryCount: 0,
      lastAttemptAt: null,
      error: null
    });
    return existingQueue.id;
  }

  const queueId = generateId('q');
  await db.syncQueue.put({
    id: queueId,
    type: 'deposit',
    draftId: id,
    userId: draft.userId,
    retryCount: 0,
    lastAttemptAt: null,
    error: null
  });

  return queueId;
}

// ----------------- PICKUP DRAFTS -----------------

export async function savePickupDraft(userId, data, draftId = null) {
  if (!userId) throw new Error('userId is required for draft isolation');
  const db = await getOfflineDb();
  const now = new Date().toISOString();
  const id = draftId || generateId('pk_draft');
  const clientDraftId = data.clientDraftId || (draftId ? (await getPickupDraft(draftId))?.clientDraftId : generateId('uuid'));

  const draft = {
    id,
    userId,
    clientDraftId: clientDraftId || generateId('uuid'),
    status: data.status || 'DRAFT',
    address: data.address || '',
    contactNumber: data.contactNumber || '',
    plasticType: data.plasticType || 'Mixed Plastics',
    weightKgEstimate: Number(data.weightKgEstimate || data.weight || 1),
    preferredDate: data.preferredDate || '',
    preferredTimeSlot: data.preferredTimeSlot || 'morning',
    notes: data.notes || '',
    createdAt: data.createdAt || now,
    updatedAt: now,
    serverPickupId: data.serverPickupId || null,
    syncError: data.syncError || null
  };

  await db.pickupDrafts.put(draft);
  return draft;
}

export async function getPickupDrafts(userId, status = null) {
  if (!userId) return [];
  const db = await getOfflineDb();
  let query = db.pickupDrafts.where('userId').equals(userId);
  if (status) {
    query = query.filter(d => d.status === status);
  }
  const drafts = await query.toArray();
  return drafts.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
}

export async function getPickupDraft(id) {
  if (!id) return null;
  const db = await getOfflineDb();
  return await db.pickupDrafts.get(id);
}

export async function deletePickupDraft(id) {
  if (!id) return;
  const db = await getOfflineDb();
  await db.pickupDrafts.delete(id);
  const queueEntries = await db.syncQueue.where('draftId').equals(id).toArray();
  for (const q of queueEntries) {
    await db.syncQueue.delete(q.id);
  }
}

export async function enqueuePickupDraft(id) {
  const db = await getOfflineDb();
  const draft = await db.pickupDrafts.get(id);
  if (!draft) throw new Error(`Draft ${id} not found`);

  const now = new Date().toISOString();
  await db.pickupDrafts.update(id, {
    status: 'QUEUED',
    updatedAt: now,
    syncError: null
  });

  const existingQueue = await db.syncQueue.where('draftId').equals(id).first();
  if (existingQueue) {
    await db.syncQueue.update(existingQueue.id, {
      retryCount: 0,
      lastAttemptAt: null,
      error: null
    });
    return existingQueue.id;
  }

  const queueId = generateId('q');
  await db.syncQueue.put({
    id: queueId,
    type: 'pickup',
    draftId: id,
    userId: draft.userId,
    retryCount: 0,
    lastAttemptAt: null,
    error: null
  });

  return queueId;
}

// ----------------- SYNC QUEUE HELPERS -----------------

export async function getQueueItems(userId = null) {
  const db = await getOfflineDb();
  if (userId) {
    return await db.syncQueue.where('userId').equals(userId).toArray();
  }
  return await db.syncQueue.toArray();
}

export async function removeQueueItem(id) {
  const db = await getOfflineDb();
  await db.syncQueue.delete(id);
}

export async function clearCompletedDrafts(userId) {
  if (!userId) return;
  const db = await getOfflineDb();
  await db.depositDrafts.where('userId').equals(userId).filter(d => d.status === 'SUBMITTED').delete();
  await db.pickupDrafts.where('userId').equals(userId).filter(d => d.status === 'SUBMITTED').delete();
}
