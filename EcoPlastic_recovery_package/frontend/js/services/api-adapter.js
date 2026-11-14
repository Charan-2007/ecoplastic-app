// EcoPlastic — Transparent API-to-Firestore Service Adapter
// Seamlessly routes all 27 original API endpoints to Cloud Firestore

import { app } from '/js/firebase-config.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import * as UsersService from '/js/services/users-service.js';
import * as CentersService from '/js/services/centers-service.js';
import * as DepositsService from '/js/services/deposits-service.js';
import * as PickupsService from '/js/services/pickups-service.js';
import * as RewardsService from '/js/services/rewards-service.js';
import * as EventsService from '/js/services/events-service.js';
import * as AuditService from '/js/services/audit-service.js';
import * as AdminService from '/js/services/admin-service.js';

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

// Deterministic Local Waste Classifier (Phase 4 bridge until Phase 5 Gemini Developer API)
function classifyWasteLocally(materialName = '', notes = '') {
  const text = `${materialName} ${notes}`.toLowerCase();
  if (text.includes('water bottle') || text.includes('soda') || text.includes('pet')) {
    return {
      materialType: 'Plastic',
      plasticCategory: 'PET #1',
      recyclable: true,
      confidence: 0.96,
      estimatedPoints: 10,
      recyclingInstructions: 'Rinse, crush bottle, and keep the cap attached for proper depot sorting.'
    };
  } else if (text.includes('milk') || text.includes('shampoo') || text.includes('hdpe') || text.includes('detergent')) {
    return {
      materialType: 'Plastic',
      plasticCategory: 'HDPE #2',
      recyclable: true,
      confidence: 0.94,
      estimatedPoints: 12,
      recyclingInstructions: 'Empty all liquids completely and rinse thoroughly.'
    };
  } else if (text.includes('pipe') || text.includes('vinyl') || text.includes('pvc')) {
    return {
      materialType: 'Plastic',
      plasticCategory: 'PVC #3',
      recyclable: false,
      confidence: 0.88,
      estimatedPoints: 0,
      recyclingInstructions: 'PVC is not accepted for curbside recycling. Take to specialized industrial drops.'
    };
  } else if (text.includes('bag') || text.includes('wrap') || text.includes('ldpe') || text.includes('film')) {
    return {
      materialType: 'Plastic',
      plasticCategory: 'LDPE #4',
      recyclable: true,
      confidence: 0.91,
      estimatedPoints: 8,
      recyclingInstructions: 'Bundle clean plastic bags together into a single bag before deposit.'
    };
  } else if (text.includes('yogurt') || text.includes('straw') || text.includes('pp') || text.includes('container')) {
    return {
      materialType: 'Plastic',
      plasticCategory: 'PP #5',
      recyclable: true,
      confidence: 0.93,
      estimatedPoints: 10,
      recyclingInstructions: 'Scrape food residues and rinse clean.'
    };
  }
  return {
    materialType: 'Plastic',
    plasticCategory: 'Mixed / Other #7',
    recyclable: true,
    confidence: 0.82,
    estimatedPoints: 5,
    recyclingInstructions: 'Check with your local collection partner at the depot for compatibility.'
  };
}

export async function handleApiRequest(endpoint, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  let body = {};
  if (options.body) {
    try { body = typeof options.body === 'string' ? JSON.parse(options.body) : options.body; } catch (e) {}
  }

  const auth = getAuth(app);
  const currentUser = auth.currentUser || (window.EcoAuth && window.EcoAuth.getCurrentUser ? window.EcoAuth.getCurrentUser() : null);
  const uid = currentUser ? currentUser.uid : null;

  // 1. Authentication
  if (endpoint.startsWith('/api/auth/me')) {
    if (!uid) return { status: 401, data: { success: false, message: 'Unauthenticated' } };
    const profile = await UsersService.getUserProfile(uid);
    return { status: 200, data: { success: true, user: profile || { _id: uid, email: currentUser.email, role: 'resident' } } };
  }

  if (endpoint.startsWith('/api/auth/log-action')) {
    if (!uid) return { status: 200, data: { success: true } };
    await AuditService.logAction(uid, currentUser.displayName, body.userRole || 'resident', body.action, body);
    return { status: 200, data: { success: true } };
  }

  if (endpoint.startsWith('/api/auth/my-logs')) {
    if (!uid) return { status: 401, data: { success: false, logs: [] } };
    const res = await AuditService.getUserLogs(uid);
    return { status: 200, data: res };
  }

  // 2. Users & Leaderboard
  if (endpoint.startsWith('/api/users/profile') && method === 'PUT') {
    if (!uid) return { status: 401, data: { success: false, message: 'Unauthenticated' } };
    const res = await UsersService.updateUserProfile(uid, body);
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/users/leaderboard')) {
    const res = await UsersService.getLeaderboard(10);
    return { status: 200, data: res };
  }

  // 3. Collection Centers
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

  // 4. Deposits
  if (endpoint === '/api/deposits' && method === 'POST') {
    if (!uid) return { status: 401, data: { success: false, message: 'Unauthenticated' } };
    const res = await DepositsService.createDeposit({ userId: uid, userName: currentUser.displayName, ...body });
    return { status: 201, data: res };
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
    const res = await DepositsService.verifyDeposit(body.depositId, body.verifiedWeight, body.pointsEarned, uid);
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/deposits/stats')) {
    if (!uid) return { status: 401, data: { success: false } };
    const res = await DepositsService.getDepositStats(uid);
    return { status: 200, data: res };
  }

  // 5. Pickup Requests
  if (endpoint === '/api/pickups' && method === 'POST') {
    if (!uid) return { status: 401, data: { success: false, message: 'Unauthenticated' } };
    const res = await PickupsService.createPickupRequest({ userId: uid, userName: currentUser.displayName, ...body });
    return { status: 201, data: res };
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

  if (endpoint.includes('/api/pickups/') && endpoint.endsWith('/claim') && method === 'PUT') {
    const pickupId = endpoint.split('/api/pickups/')[1].split('/claim')[0];
    const res = await PickupsService.claimPickup(pickupId, uid);
    return { status: 200, data: res };
  }

  if (endpoint.includes('/api/pickups/') && endpoint.endsWith('/complete') && method === 'PUT') {
    const pickupId = endpoint.split('/api/pickups/')[1].split('/complete')[0];
    const res = await PickupsService.completePickup(pickupId, body.actualWeight, body.notes);
    return { status: 200, data: res };
  }

  if (endpoint.includes('/api/pickups/') && endpoint.endsWith('/cancel') && method === 'PUT') {
    const pickupId = endpoint.split('/api/pickups/')[1].split('/cancel')[0];
    const res = await PickupsService.cancelPickup(pickupId);
    return { status: 200, data: res };
  }

  // 6. Rewards & Vouchers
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
    const res = await RewardsService.redeemReward(body.rewardId, uid);
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/rewards/my-vouchers')) {
    if (!uid) return { status: 401, data: { success: false, vouchers: [] } };
    const res = await RewardsService.getUserVouchers(uid);
    return { status: 200, data: res };
  }

  // 7. Cleanup Drives & Events
  if (endpoint === '/api/events' && method === 'GET') {
    const res = await EventsService.getEvents();
    return { status: 200, data: res };
  }

  if (endpoint === '/api/events' && method === 'POST') {
    const res = await EventsService.createEvent(body);
    return { status: 201, data: res };
  }

  if (endpoint.startsWith('/api/events/register') && method === 'POST') {
    if (!uid) return { status: 401, data: { success: false, message: 'Unauthenticated' } };
    const res = await EventsService.registerForEvent(body.eventId, uid, currentUser.displayName);
    return { status: 200, data: res };
  }

  // 8. Admin Panel
  if (endpoint.startsWith('/api/admin/stats')) {
    const res = await AdminService.getAdminStats();
    return { status: 200, data: res };
  }

  if (endpoint.startsWith('/api/admin/users') && method === 'GET') {
    const res = await AdminService.getUsersList();
    return { status: 200, data: res };
  }

  if (endpoint.includes('/api/admin/users/') && endpoint.endsWith('/role') && method === 'PUT') {
    const targetUserId = endpoint.split('/api/admin/users/')[1].split('/role')[0];
    const res = await AdminService.updateUserRole(targetUserId, body.role, body.approvalStatus);
    return { status: 200, data: res };
  }

  // 9. Waste Classification
  if (endpoint.startsWith('/api/waste/classify') && method === 'POST') {
    const classification = classifyWasteLocally(body.materialName, body.notes);
    return { status: 200, data: { success: true, classification } };
  }

  return null; // Not intercepted, forward to network
}
