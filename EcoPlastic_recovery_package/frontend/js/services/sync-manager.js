// EcoPlastic — Offline Sync Manager with Idempotent Queue Drain
import {
  getOfflineDb,
  getDepositDraft,
  getPickupDraft,
  removeQueueItem,
  getQueueItems
} from '/js/services/offline-store.js';
import { createDeposit } from '/js/services/deposits-service.js';
import { createPickupRequest } from '/js/services/pickups-service.js';
import {
  auth,
  db,
  collection,
  query,
  where,
  getDocs
} from '/js/services/firestore-db.js';

let isDraining = false;
let initialized = false;

export function isOnline() {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

function dispatchSyncEvent(detail = {}) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ecoplastic:sync-status', {
      detail: {
        isOnline: isOnline(),
        isSyncing: isDraining,
        timestamp: new Date().toISOString(),
        ...detail
      }
    }));
  }
}

export async function getPendingCount(userId) {
  if (!userId) return 0;
  const items = await getQueueItems(userId);
  return items.length;
}

export async function drainQueue() {
  if (!isOnline()) {
    console.info('[SyncManager] Device is offline; sync deferred.');
    dispatchSyncEvent({ reason: 'offline' });
    return { success: false, reason: 'offline' };
  }

  if (isDraining) {
    console.info('[SyncManager] Queue drain already in progress.');
    return { success: false, reason: 'in_progress' };
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    console.info('[SyncManager] No authenticated user; sync deferred.');
    dispatchSyncEvent({ reason: 'unauthenticated' });
    return { success: false, reason: 'unauthenticated' };
  }

  isDraining = true;
  dispatchSyncEvent({ isSyncing: true });

  const results = {
    processed: 0,
    succeeded: 0,
    failed: 0,
    errors: []
  };

  try {
    const offlineDb = await getOfflineDb();
    const queue = await offlineDb.syncQueue.where('userId').equals(currentUser.uid).toArray();

    for (const qItem of queue) {
      results.processed++;
      const now = new Date().toISOString();

      try {
        if (qItem.type === 'deposit') {
          const draft = await getDepositDraft(qItem.draftId);
          if (!draft) {
            await removeQueueItem(qItem.id);
            continue;
          }

          // Mark SYNCING in local store
          await offlineDb.depositDrafts.update(draft.id, {
            status: 'SYNCING',
            updatedAt: now
          });

          // 1. Deterministic Idempotency Check in Firestore
          let existingDoc = null;
          if (draft.clientDraftId) {
            try {
              const qCheck = query(
                collection(db, 'deposits'),
                where('userId', '==', currentUser.uid),
                where('clientDraftId', '==', draft.clientDraftId)
              );
              const checkSnap = await getDocs(qCheck);
              if (!checkSnap.empty) {
                existingDoc = checkSnap.docs[0];
              }
            } catch (checkErr) {
              console.warn('[SyncManager] Idempotency precheck skipped:', checkErr.message);
            }
          }

          if (existingDoc) {
            const data = existingDoc.data();
            await offlineDb.depositDrafts.update(draft.id, {
              status: 'SUBMITTED',
              serverDepositId: existingDoc.id,
              serverTrackingCode: data.depositCode || null,
              syncError: null,
              updatedAt: now
            });
            await removeQueueItem(qItem.id);
            results.succeeded++;
          } else {
            // Submit to live Firestore
            const res = await createDeposit({
              userId: currentUser.uid,
              userName: currentUser.displayName || 'Resident',
              centerId: draft.centerId,
              centerName: draft.centerName,
              plasticType: draft.plasticType,
              weightKg: draft.estimatedWeightKg,
              notes: draft.notes,
              clientDraftId: draft.clientDraftId
            });

            await offlineDb.depositDrafts.update(draft.id, {
              status: 'SUBMITTED',
              serverDepositId: res.deposit.id,
              serverTrackingCode: res.deposit.depositCode,
              syncError: null,
              updatedAt: now
            });
            await removeQueueItem(qItem.id);
            results.succeeded++;
          }
        } else if (qItem.type === 'pickup') {
          const draft = await getPickupDraft(qItem.draftId);
          if (!draft) {
            await removeQueueItem(qItem.id);
            continue;
          }

          await offlineDb.pickupDrafts.update(draft.id, {
            status: 'SYNCING',
            updatedAt: now
          });

          // 1. Idempotency Check
          let existingDoc = null;
          if (draft.clientDraftId) {
            try {
              const qCheck = query(
                collection(db, 'pickupRequests'),
                where('userId', '==', currentUser.uid),
                where('clientDraftId', '==', draft.clientDraftId)
              );
              const checkSnap = await getDocs(qCheck);
              if (!checkSnap.empty) {
                existingDoc = checkSnap.docs[0];
              }
            } catch (checkErr) {
              console.warn('[SyncManager] Idempotency precheck skipped:', checkErr.message);
            }
          }

          if (existingDoc) {
            await offlineDb.pickupDrafts.update(draft.id, {
              status: 'SUBMITTED',
              serverPickupId: existingDoc.id,
              syncError: null,
              updatedAt: now
            });
            await removeQueueItem(qItem.id);
            results.succeeded++;
          } else {
            const res = await createPickupRequest({
              userId: currentUser.uid,
              userName: currentUser.displayName || 'Resident',
              address: draft.address,
              contactNumber: draft.contactNumber,
              plasticType: draft.plasticType,
              weightKgEstimate: draft.weightKgEstimate,
              pickupDate: draft.preferredDate,
              notes: draft.notes,
              clientDraftId: draft.clientDraftId
            });

            await offlineDb.pickupDrafts.update(draft.id, {
              status: 'SUBMITTED',
              serverPickupId: res.pickup.id,
              syncError: null,
              updatedAt: now
            });
            await removeQueueItem(qItem.id);
            results.succeeded++;
          }
        }
      } catch (itemErr) {
        console.error(`[SyncManager] Error syncing ${qItem.type} ${qItem.draftId}:`, itemErr);
        results.failed++;
        results.errors.push({ id: qItem.id, error: itemErr.message });

        const retries = (qItem.retryCount || 0) + 1;
        if (retries >= 3) {
          // Permanent failure after 3 attempts -> mark NEEDS_ATTENTION
          if (qItem.type === 'deposit') {
            await offlineDb.depositDrafts.update(qItem.draftId, {
              status: 'NEEDS_ATTENTION',
              syncError: itemErr.message,
              updatedAt: now
            });
          } else {
            await offlineDb.pickupDrafts.update(qItem.draftId, {
              status: 'NEEDS_ATTENTION',
              syncError: itemErr.message,
              updatedAt: now
            });
          }
          await removeQueueItem(qItem.id);
        } else {
          // Keep in queue for next drain
          await offlineDb.syncQueue.update(qItem.id, {
            retryCount: retries,
            lastAttemptAt: now,
            error: itemErr.message
          });
        }
      }
    }
  } catch (err) {
    console.error('[SyncManager] Drain error:', err);
  } finally {
    isDraining = false;
    const remaining = currentUser ? await getPendingCount(currentUser.uid) : 0;
    dispatchSyncEvent({ isSyncing: false, remainingCount: remaining, results });
  }

  return { success: true, ...results };
}

export function initSyncManager() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('online', () => {
    console.info('[SyncManager] Network connection restored. Initiating queue drain...');
    if (typeof showToast === 'function') {
      showToast('Network restored. Syncing offline drafts...', 'success');
    }
    dispatchSyncEvent({ isOnline: true });
    drainQueue();
  });

  window.addEventListener('offline', () => {
    console.warn('[SyncManager] Network connection lost. Application entered offline mode.');
    if (typeof showToast === 'function') {
      showToast('You are offline. Submissions will be saved locally.', 'info');
    }
    dispatchSyncEvent({ isOnline: false });
  });

  // Also trigger initial drain if online on load
  if (isOnline()) {
    setTimeout(() => {
      drainQueue();
    }, 2000);
  }
}
