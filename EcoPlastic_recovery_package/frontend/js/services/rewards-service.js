// EcoPlastic — Rewards & Voucher Redemption Service (Firestore)
import {
  db,
  doc,
  getDoc,
  collection,
  addDoc,
  getDocs,
  query,
  where,
  runTransaction,
  serverTimestamp,
  increment
} from '/js/services/firestore-db.js';

export async function getRewards(category = null) {
  try {
    let q = collection(db, 'rewards');
    if (category && category !== 'All') {
      q = query(q, where('category', '==', category));
    }
    const snap = await getDocs(q);
    const rewards = snap.docs.map(d => ({
      _id: d.id,
      id: d.id,
      ...d.data()
    }));
    return { success: true, rewards };
  } catch (err) {
    console.error('[RewardsService] getRewards error:', err);
    return { success: true, rewards: [] };
  }
}

export async function createReward(rewardData) {
  try {
    const docRef = await addDoc(collection(db, 'rewards'), {
      businessId: rewardData.businessId,
      businessName: rewardData.businessName || 'Sponsor',
      title: rewardData.title,
      description: rewardData.description || '',
      category: rewardData.category || 'Eco Goods',
      pointsCost: Number(rewardData.pointsCost || 100),
      discountValue: rewardData.discountValue || '10% OFF',
      stock: Number(rewardData.stock || 50),
      expiryDays: Number(rewardData.expiryDays || 30),
      imageUrl: rewardData.imageUrl || '',
      createdAt: serverTimestamp()
    });
    return { success: true, rewardId: docRef.id };
  } catch (err) {
    console.error('[RewardsService] createReward error:', err);
    throw err;
  }
}

export async function redeemReward(rewardId, userId) {
  try {
    const rewardRef = doc(db, 'rewards', rewardId);
    const userRef = doc(db, 'users', userId);

    const result = await runTransaction(db, async (transaction) => {
      // 1. Read reward
      const rewSnap = await transaction.get(rewardRef);
      if (!rewSnap.exists()) {
        throw new Error('Reward not found');
      }
      const reward = rewSnap.data();
      if ((reward.stock ?? 0) <= 0) {
        throw new Error('Reward is out of stock');
      }

      // 2. Read user
      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User profile not found');
      }
      const user = userSnap.data();
      const currentPoints = (user.residentProfile && user.residentProfile.points) || 0;
      if (currentPoints < reward.pointsCost) {
        throw new Error(`Insufficient points. You have ${currentPoints} but need ${reward.pointsCost}`);
      }

      // 3. Decrement reward stock
      transaction.update(rewardRef, {
        stock: increment(-1)
      });

      // 4. Deduct user points
      transaction.update(userRef, {
        'residentProfile.points': increment(-reward.pointsCost),
        updatedAt: serverTimestamp()
      });

      // 5. Generate coupon voucher
      const voucherCode = 'ECO-' + Math.random().toString(36).substring(2, 6).toUpperCase() + '-' + Math.random().toString(36).substring(2, 6).toUpperCase();
      const expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + (reward.expiryDays || 30));

      const redemptionRef = doc(collection(db, 'voucherRedemptions'));
      transaction.set(redemptionRef, {
        userId: userId,
        userName: user.displayName || user.name || 'Resident',
        rewardId: rewardId,
        rewardTitle: reward.title,
        businessId: reward.businessId || '',
        businessName: reward.businessName || 'Sponsor',
        pointsSpent: reward.pointsCost,
        discountValue: reward.discountValue || '',
        code: voucherCode,
        status: 'active',
        redeemedAt: serverTimestamp(),
        expiresAt: expiryDate.toISOString()
      });

      return {
        voucherCode,
        rewardTitle: reward.title,
        pointsRemaining: currentPoints - reward.pointsCost,
        expiresAt: expiryDate.toISOString()
      };
    });

    return { success: true, ...result };
  } catch (err) {
    console.error('[RewardsService] redeemReward error:', err);
    throw err;
  }
}

export async function getUserVouchers(uid) {
  try {
    const q = query(
      collection(db, 'voucherRedemptions'),
      where('userId', '==', uid)
    );
    const snap = await getDocs(q);
    const vouchers = snap.docs.map(d => ({
      _id: d.id,
      id: d.id,
      ...d.data(),
      redeemedAt: d.data().redeemedAt?.toDate ? d.data().redeemedAt.toDate().toISOString() : d.data().redeemedAt
    }));
    vouchers.sort((a, b) => new Date(b.redeemedAt || 0) - new Date(a.redeemedAt || 0));
    return { success: true, vouchers };
  } catch (err) {
    console.error('[RewardsService] getUserVouchers error:', err);
    return { success: true, vouchers: [] };
  }
}
