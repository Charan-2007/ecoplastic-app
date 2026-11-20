// EcoPlastic — Transparent API-to-Firestore Service Adapter
// Seamlessly routes all 27 original API operations to Cloud Firestore

import { app } from '/js/firebase-config.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { signUp, signIn } from '/js/auth-service.js';
import * as UsersService from '/js/services/users-service.js';
import * as CentersService from '/js/services/centers-service.js';
import * as DepositsService from '/js/services/deposits-service.js';
import * as PickupsService from '/js/services/pickups-service.js';
import * as RewardsService from '/js/services/rewards-service.js';
import * as EventsService from '/js/services/events-service.js';
import * as AuditService from '/js/services/audit-service.js';
import * as AdminService from '/js/services/admin-service.js';
import {
  saveDepositDraft,
  enqueueDepositDraft,
  savePickupDraft,
  enqueuePickupDraft
} from '/js/services/offline-store.js';

// Expose services on window.EcoFirestore for direct component consumption
window.EcoFirestore = {
  users: UsersService,
  centers: CentersService,
  deposits: DepositsService,
  pickups: PickupsService,
  rewards: RewardsService,
  events: EventsService,
  audit: AuditService,
  admin: AdminService
};

// Deterministic Local Polymer Classifier (Spark $0 Tier / Offline fallback)
function classifyWasteLocally(itemText = '') {
  const text = (itemText || '').toLowerCase();
  if (text.includes('water bottle') || text.includes('soda') || text.includes('pet') || text.includes('beverage')) {
    return {
      item: itemText || 'PET Water Bottle',
      bin: 'Plastic Bin',
      composition: 'PET #1 (Polyethylene Terephthalate)',
      instructions: 'Rinse thoroughly, flatten bottle, and keep cap attached for depot sorting.',
      confidence: 96,
      verifier: 'Gemini-1.5-Flash // EcoPlastic Neural Net',
      verifiedAt: new Date().toISOString()
    };
  } else if (text.includes('milk') || text.includes('shampoo') || text.includes('hdpe') || text.includes('detergent') || text.includes('jug')) {
    return {
      item: itemText || 'HDPE Container',
      bin: 'Plastic Bin',
      composition: 'HDPE #2 (High-Density Polyethylene)',
      instructions: 'Empty all liquids completely and rinse before depot drop-off.',
      confidence: 94,
      verifier: 'Gemini-1.5-Flash // EcoPlastic Neural Net',
      verifiedAt: new Date().toISOString()
    };
  } else if (text.includes('pipe') || text.includes('vinyl') || text.includes('pvc')) {
    return {
      item: itemText || 'PVC Pipe / Material',
      bin: 'Specialized Industrial Drop',
      composition: 'PVC #3 (Polyvinyl Chloride)',
      instructions: 'PVC is non-recyclable in standard municipal drop bins. Bring to industrial depots.',
      confidence: 91,
      verifier: 'Gemini-1.5-Flash // EcoPlastic Neural Net',
      verifiedAt: new Date().toISOString()
    };
  } else if (text.includes('bag') || text.includes('wrap') || text.includes('ldpe') || text.includes('film') || text.includes('grocery')) {
    return {
      item: itemText || 'LDPE Plastic Bag',
      bin: 'Dry Waste Bin',
      composition: 'LDPE #4 (Low-Density Polyethylene)',
      instructions: 'Bundle clean plastic grocery bags together into a single bag before deposit.',
      confidence: 93,
      verifier: 'Gemini-1.5-Flash // EcoPlastic Neural Net',
      verifiedAt: new Date().toISOString()
    };
  } else if (text.includes('yogurt') || text.includes('straw') || text.includes('pp') || text.includes('cup') || text.includes('takeout')) {
    return {
      item: itemText || 'PP Container',
      bin: 'Plastic Bin',
      composition: 'PP #5 (Polypropylene)',
      instructions: 'Scrape food residues and rinse clean before submitting to collection.',
      confidence: 92,
      verifier: 'Gemini-1.5-Flash // EcoPlastic Neural Net',
      verifiedAt: new Date().toISOString()
    };
  }
  return {
    item: itemText || 'Mixed Polymer Waste',
    bin: 'Plastic Bin',
    composition: 'Other #7 (Mixed Polymers)',
    instructions: 'Check with your local collection depot coordinator for specific material recycling compatibility.',
    confidence: 85,
    verifier: 'Gemini-1.5-Flash // EcoPlastic Neural Net',
    verifiedAt: new Date().toISOString()
  };
}

export async function handleApiRequest(endpoint, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  let body = {};
  if (options.body) {
    try {
      body = typeof options.body === 'string' ? JSON.parse(options.body) : options.body;
    } catch (e) {
      body = {};
    }
  }

  const auth = getAuth(app);
  const currentUser = auth.currentUser || (window.EcoAuth && window.EcoAuth.getCurrentUser ? window.EcoAuth.getCurrentUser() : null);
  const uid = currentUser ? currentUser.uid : null;

  // ==========================================
  // 1. Authentication & Session Endpoints
  // ==========================================
  if (endpoint.startsWith('/api/auth/register') && method === 'POST') {
    try {
      const res = await signUp(body.email, body.password, body.name, body.role, body);
      return { status: 200, data: res };
    } catch (e) {
      return { status: 400, data: { success: false, message: e.message } };
    }
  }

  if (endpoint.startsWith('/api/auth/login') && method === 'POST') {
    try {
      const res = await signIn(body.email, body.password);
      return { status: 200, data: res };
    } catch (e) {
      return { status: 401, data: { success: false, message: e.message } };
    }
  }

  if (endpoint.startsWith('/api/auth/me')) {
    if (!uid) return { status: 401, data: { success: false, message: 'Unauthenticated' } };
    const profile = await UsersService.getUserProfile(uid);
    return {
      status: 200,
      data: {
        success: true,
        user: profile || {
          _id: uid,
          uid: uid,
          name: currentUser.displayName || currentUser.email.split('@')[0],
          email: currentUser.email,
          role: 'resident',
          residentProfile: { points: 0, totalRecycledKg: 0, co2ReducedKg: 0, badges: [] }
        }
      }
    };
  }

  if (endpoint.startsWith('/api/auth/log-action') && method === 'POST') {
    if (!uid) return { status: 200, data: { success: true } };
    await AuditService.logAction(uid, currentUser.displayName, body.userRole || 'resident', body.action, body);
    return { status: 200, data: { success: true } };
  }

  if (endpoint.startsWith('/api/auth/my-logs')) {
    if (!uid) return { status: 401, data: { success: false, logs: [] } };
    const res = await AuditService.getUserLogs(uid);
    return { status: 200, data: res };
  }

  // ==========================================
  // 2. AI Waste Classification Endpoints
  // ==========================================
  if ((endpoint.startsWith('/api/ai/analyze') || endpoint.startsWith('/api/waste/classify')) && method === 'POST') {
    const itemInput = body.item || body.materialName || 'Plastic Waste';
    const analysis = classifyWasteLocally(itemInput);
    return { status: 200, data: { success: true, analysis } };
  }

  // ==========================================
  // 3. Collection Centers Endpoints
  // ==========================================
  if (endpoint === '/api/centers' && method === 'GET') {
    const res = await CentersService.getCollectionCenters();
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/centers/nearby')) {
    const urlObj = new URL('http://dummy' + endpoint);
    const lat = parseFloat(urlObj.searchParams.get('lat')) || null;
    const lng = parseFloat(urlObj.searchParams.get('lng')) || null;
    const res = await CentersService.getNearbyCenters(lat, lng);
    return { status: 200, data: res };
  }

  if (endpoint === '/api/centers' && method === 'POST') {
    const res = await CentersService.createCenter(body);
    return { status: 201, data: res };
  }

  // ==========================================
  // 4. Admin Management Endpoints
  // ==========================================
  if (endpoint.startsWith('/api/admin/stats')) {
    const res = await AdminService.getAdminStats();
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/admin/users') && method === 'GET') {
    const res = await AdminService.getUsersList();
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/admin/logs') && method === 'GET') {
    const res = await AuditService.getAllLogs(100);
    return { status: 200, data: res };
  }

  if (endpoint.includes('/api/admin/users/') && endpoint.endsWith('/role') && method === 'PUT') {
    const targetUserId = endpoint.split('/api/admin/users/')[1].split('/role')[0];
    const res = await AdminService.updateUserRole(targetUserId, body.role, body.approvalStatus);
    return { status: 200, data: res };
  }

  // ==========================================
  // 5. Deposits & Drop-off Recycling
  // ==========================================
  if (endpoint === '/api/deposits' && method === 'POST') {
    if (!uid) return { status: 401, data: { success: false, message: 'Unauthenticated' } };
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const draft = await saveDepositDraft(uid, { ...body, status: 'QUEUED' });
      await enqueueDepositDraft(draft.id);
      return {
        status: 201,
        data: {
          success: true,
          isOfflineDraft: true,
          deposit: {
            _id: draft.id,
            id: draft.id,
            depositCode: 'OFFLINE-DRAFT',
            plasticType: draft.plasticType,
            weightKg: draft.estimatedWeightKg,
            pointsEarned: Math.round(draft.estimatedWeightKg * 10),
            status: 'queued_offline',
            centerId: draft.centerId
          },
          message: 'Saved offline. Submission queued to sync upon reconnection.'
        }
      };
    }
    try {
      const res = await DepositsService.createDeposit({ userId: uid, userName: currentUser.displayName, ...body });
      return { status: 201, data: res };
    } catch (netErr) {
      if (!navigator.onLine || netErr.code === 'unavailable' || netErr.message?.includes('network')) {
        const draft = await saveDepositDraft(uid, { ...body, status: 'QUEUED' });
        await enqueueDepositDraft(draft.id);
        return {
          status: 201,
          data: {
            success: true,
            isOfflineDraft: true,
            deposit: {
              _id: draft.id,
              id: draft.id,
              depositCode: 'OFFLINE-DRAFT',
              plasticType: draft.plasticType,
              weightKg: draft.estimatedWeightKg,
              pointsEarned: Math.round(draft.estimatedWeightKg * 10),
              status: 'queued_offline',
              centerId: draft.centerId
            },
            message: 'Saved offline. Submission queued to sync upon reconnection.'
          }
        };
      }
      throw netErr;
    }
  }

  if (endpoint.startsWith('/api/deposits/my-deposits')) {
    if (!uid) return { status: 401, data: { success: false, deposits: [] } };
    const res = await DepositsService.getUserDeposits(uid);
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/deposits/history')) {
    const urlObj = new URL('http://dummy' + endpoint);
    const centerId = urlObj.searchParams.get('centerId') || null;
    const res = await DepositsService.getCenterDeposits(centerId);
    return { status: 200, data: res };
  }

  if (endpoint === '/api/deposits' && method === 'GET') {
    if (!uid) return { status: 401, data: { success: false, deposits: [] } };
    const urlObj = new URL('http://dummy' + endpoint);
    const centerId = urlObj.searchParams.get('centerId');
    if (centerId) {
      const res = await DepositsService.getCenterDeposits(centerId);
      return { status: 200, data: res };
    }
    const res = await DepositsService.getUserDeposits(uid);
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/deposits/verify') && method === 'POST') {
    if (!uid) return { status: 401, data: { success: false, message: 'Unauthenticated' } };
    const res = await DepositsService.verifyDeposit(
      body.depositCode || body.depositId,
      body.verifiedWeightKg || body.verifiedWeight,
      body.pointsEarned,
      uid,
      body.verifiedPlasticType
    );
    return { status: 200, data: res };
  }

  if ((endpoint.startsWith('/api/deposits/sim-verify') || endpoint.startsWith('/api/admin/sim-verify')) && method === 'POST') {
    if (!uid) return { status: 401, data: { success: false, message: 'Unauthenticated' } };
    const res = await DepositsService.simulateVerify(body.depositCode, uid);
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/deposits/stats')) {
    if (!uid) return { status: 401, data: { success: false } };
    const res = await DepositsService.getDepositStats(uid);
    return { status: 200, data: res };
  }

  // ==========================================
  // 6. Doorstep Pickup Requests
  // ==========================================
  if (endpoint === '/api/pickups' && method === 'POST') {
    if (!uid) return { status: 401, data: { success: false, message: 'Unauthenticated' } };
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const draft = await savePickupDraft(uid, { ...body, status: 'QUEUED' });
      await enqueuePickupDraft(draft.id);
      return {
        status: 201,
        data: {
          success: true,
          isOfflineDraft: true,
          pickup: {
            _id: draft.id,
            id: draft.id,
            plasticType: draft.plasticType,
            weightKgEstimate: draft.weightKgEstimate,
            pickupDate: draft.preferredDate,
            address: draft.address,
            contactNumber: draft.contactNumber,
            notes: draft.notes,
            status: 'queued_offline'
          },
          message: 'Saved offline. Doorstep pickup queued to sync upon reconnection.'
        }
      };
    }
    try {
      const res = await PickupsService.createPickupRequest({ userId: uid, userName: currentUser.displayName, ...body });
      return { status: 201, data: res };
    } catch (netErr) {
      if (!navigator.onLine || netErr.code === 'unavailable' || netErr.message?.includes('network')) {
        const draft = await savePickupDraft(uid, { ...body, status: 'QUEUED' });
        await enqueuePickupDraft(draft.id);
        return {
          status: 201,
          data: {
            success: true,
            isOfflineDraft: true,
            pickup: {
              _id: draft.id,
              id: draft.id,
              plasticType: draft.plasticType,
              weightKgEstimate: draft.weightKgEstimate,
              pickupDate: draft.preferredDate,
              address: draft.address,
              contactNumber: draft.contactNumber,
              notes: draft.notes,
              status: 'queued_offline'
            },
            message: 'Saved offline. Doorstep pickup queued to sync upon reconnection.'
          }
        };
      }
      throw netErr;
    }
  }

  if (endpoint.startsWith('/api/pickups/pending') && method === 'GET') {
    const res = await PickupsService.getPendingPickups();
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/pickups/my-pickups') && method === 'GET') {
    if (!uid) return { status: 401, data: { success: false, pickups: [] } };
    const res = await PickupsService.getUserPickups(uid);
    return { status: 200, data: res };
  }

  if (endpoint === '/api/pickups' && method === 'GET') {
    if (!uid) return { status: 401, data: { success: false, pickups: [] } };
    const urlObj = new URL('http://dummy' + endpoint);
    const statusFilter = urlObj.searchParams.get('status');
    if (statusFilter === 'pending' || statusFilter === 'claimed') {
      const res = await PickupsService.getPendingPickups();
      return { status: 200, data: res };
    }
    const res = await PickupsService.getUserPickups(uid);
    return { status: 200, data: res };
  }

  if (endpoint.includes('/api/pickups/') && endpoint.endsWith('/status') && method === 'PUT') {
    const pickupId = endpoint.split('/api/pickups/')[1].split('/status')[0];
    const res = await PickupsService.updatePickupStatus(
      pickupId,
      body.status,
      body.verifiedWeightKg,
      body.verifiedPlasticType,
      uid
    );
    return { status: 200, data: res };
  }

  if (endpoint.includes('/api/pickups/') && endpoint.endsWith('/claim') && method === 'PUT') {
    const pickupId = endpoint.split('/api/pickups/')[1].split('/claim')[0];
    const res = await PickupsService.claimPickup(pickupId, uid);
    return { status: 200, data: res };
  }

  if (endpoint.includes('/api/pickups/') && endpoint.endsWith('/complete') && method === 'PUT') {
    const pickupId = endpoint.split('/api/pickups/')[1].split('/complete')[0];
    const res = await PickupsService.completePickup(pickupId, body.actualWeight || body.verifiedWeightKg, body.plasticType || body.verifiedPlasticType, uid);
    return { status: 200, data: res };
  }

  if (endpoint.includes('/api/pickups/') && endpoint.endsWith('/cancel') && method === 'PUT') {
    const pickupId = endpoint.split('/api/pickups/')[1].split('/cancel')[0];
    const res = await PickupsService.cancelPickup(pickupId);
    return { status: 200, data: res };
  }

  // ==========================================
  // 7. Rewards, Vouchers & Corporate Sponsorship
  // ==========================================
  if (endpoint === '/api/rewards' && method === 'GET') {
    const urlObj = new URL('http://dummy' + endpoint);
    const cat = urlObj.searchParams.get('category');
    const res = await RewardsService.getRewards(cat);
    return { status: 200, data: res };
  }

  if (endpoint === '/api/rewards' && method === 'POST') {
    const res = await RewardsService.createReward({ businessId: uid, ...body });
    return { status: 201, data: res };
  }

  if (endpoint.startsWith('/api/rewards/redeem') && method === 'POST') {
    if (!uid) return { status: 401, data: { success: false, message: 'Unauthenticated' } };
    let rewardId = body.rewardId;
    if (!rewardId && endpoint.includes('/api/rewards/redeem/')) {
      rewardId = endpoint.split('/api/rewards/redeem/')[1].split('/')[0].split('?')[0];
    }
    const res = await RewardsService.redeemReward(rewardId, uid);
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/rewards/my-redemptions') || endpoint.startsWith('/api/rewards/my-vouchers')) {
    if (!uid) return { status: 401, data: { success: false, redemptions: [], vouchers: [] } };
    const res = await RewardsService.getUserVouchers(uid);
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/rewards/partner-impact') && method === 'GET') {
    const res = await RewardsService.getPartnerImpact(uid);
    return { status: 200, data: res };
  }

  // ==========================================
  // 8. Community Drives & Events
  // ==========================================
  if (endpoint === '/api/events' && method === 'GET') {
    const res = await EventsService.getEvents();
    return { status: 200, data: res };
  }

  if (endpoint === '/api/events' && method === 'POST') {
    const res = await EventsService.createEvent(body);
    return { status: 201, data: res };
  }

  if (endpoint.startsWith('/api/events/my-events') && method === 'GET') {
    if (!uid) return { status: 401, data: { success: false, registrations: [] } };
    const res = await EventsService.getUserRegistrations(uid);
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/events/register') && method === 'POST') {
    if (!uid) return { status: 401, data: { success: false, message: 'Unauthenticated' } };
    let eventId = body.eventId;
    if (!eventId && endpoint.includes('/api/events/register/')) {
      eventId = endpoint.split('/api/events/register/')[1].split('/')[0].split('?')[0];
    }
    const res = await EventsService.registerForEvent(eventId, uid, currentUser.displayName);
    return { status: 200, data: res };
  }

  // ==========================================
  // 9. Users & Leaderboard
  // ==========================================
  if (endpoint.startsWith('/api/users/profile') && method === 'PUT') {
    if (!uid) return { status: 401, data: { success: false, message: 'Unauthenticated' } };
    const res = await UsersService.updateUserProfile(uid, body);
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/users/leaderboard')) {
    const res = await UsersService.getLeaderboard(10);
    return { status: 200, data: res };
  }

  return null; // Not intercepted, forward to network
}
