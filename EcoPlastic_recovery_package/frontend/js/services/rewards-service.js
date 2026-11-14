// EcoPlastic — Rewards & Voucher Redemption Service (Firestore)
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
    const rewards = snap.docs.map(d => {
      const data = d.data();
      const stock = data.stock ?? 0;
      const cost = data.costPoints ?? data.pointsCost ?? 100;
      return {
        _id: d.id,
        id: d.id,
        ...data,
        costPoints: cost,
        pointsCost: cost,
        stock: stock,
        isActive: stock > 0,
        expiryDate: data.expiryDate || new Date(Date.now() + 30*86400000).toISOString().split('T')[0],
        sponsorId: { name: data.sponsorName || data.businessName || 'Eco Sponsor' }
      };
    });
    return { success: true, rewards };
  } catch (err) {
    console.error('[RewardsService] getRewards error:', err);
    return { success: true, rewards: [] };
  }
}

export async function createReward(rewardData) {
  try {
    const cost = Number(rewardData.costPoints || rewardData.pointsCost || 100);
    const stock = Number(rewardData.stock || 50);
    const pattern = rewardData.voucherCodePattern || 'ECO-XXXX-XXXX';
    const expiry = rewardData.expiryDate || new Date(Date.now() + 60*86400000).toISOString().split('T')[0];

    const docRef = await addDoc(collection(db, 'rewards'), {
      businessId: rewardData.businessId || '',
      businessName: rewardData.businessName || rewardData.sponsorName || 'Corporate Partner',
      sponsorName: rewardData.sponsorName || rewardData.businessName || 'Corporate Partner',
      title: rewardData.title,
      description: rewardData.description || '',
      category: rewardData.category || 'Eco Goods',
      costPoints: cost,
      pointsCost: cost,
      voucherCodePattern: pattern,
      stock: stock,
      expiryDate: expiry,
      isActive: stock > 0,
      createdAt: serverTimestamp()
    });

    return {
      success: true,
      reward: {
        _id: docRef.id,
        id: docRef.id,
        title: rewardData.title,
        costPoints: cost,
        stock: stock,
        category: rewardData.category,
        isActive: true
      }
    };
  } catch (err) {
    console.error('[RewardsService] createReward error:', err);
    throw err;
  }
}

export async function redeemReward(rewardId, userId) {
  try {
    const rewardRef = doc(db, 'rewards', rewardId);
    const userRef = doc(db, 'users', userId);
    const redemptionRef = doc(collection(db, 'voucherRedemptions'));
    const redemptionId = redemptionRef.id;

    let voucherCode = '';
    let rewardTitle = '';
    let cost = 0;
    let expiryDate = '';
    let remainingPoints = 0;

    await runTransaction(db, async (transaction) => {
      // 1. Read reward
      const rewSnap = await transaction.get(rewardRef);
      if (!rewSnap.exists()) {
        throw new Error('Reward not found');
      }
      const reward = rewSnap.data();
      const stock = reward.stock ?? 0;
      if (stock <= 0) {
        throw new Error('Reward is out of stock');
      }

      // 2. Read user profile for points verification
      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User profile not found');
      }
      const userData = userSnap.data();
      cost = Number(reward.costPoints ?? reward.pointsCost ?? 100);
      const currentPoints = userData?.residentProfile?.points || 0;

      if (currentPoints < cost) {
        throw new Error(`Insufficient points. You have ${currentPoints} but need ${cost}`);
      }

      rewardTitle = reward.title;
      const pattern = reward.voucherCodePattern || 'ECO-XXXX-XXXX';
      const randomCode = pattern.replace(/XXXX/g, () => Math.floor(1000 + Math.random() * 9000).toString());
      voucherCode = randomCode.includes('X') ? ('ECO-' + Math.floor(100000 + Math.random() * 900000)) : randomCode;
      expiryDate = reward.expiryDate || new Date(Date.now() + 30*86400000).toISOString();
      remainingPoints = currentPoints - cost;

      // 3. Decrement reward stock atomically with lastRedemptionId pointer
      transaction.update(rewardRef, {
        stock: increment(-1),
        lastRedemptionId: redemptionId
      });

      // 4. Create immutable voucher redemption document
      transaction.set(redemptionRef, {
        userId: userId,
        userName: userData.displayName || userData.name || 'Resident',
        rewardId: rewardId,
        rewardTitle: reward.title,
        businessId: reward.businessId || '',
        businessName: reward.sponsorName || reward.businessName || 'Eco Sponsor',
        pointsSpent: cost,
        voucherCode: voucherCode,
        code: voucherCode,
        status: 'active',
        redeemedAt: serverTimestamp(),
        expiryDate: expiryDate,
        expiresAt: expiryDate
      });

      // 5. Decrement user points atomically with lastRedemptionId pointer
      transaction.update(userRef, {
        'residentProfile.points': increment(-cost),
        lastRedemptionId: redemptionId,
        updatedAt: serverTimestamp()
      });
    });

    return {
      success: true,
      voucherCode: voucherCode,
      pointsRemaining: remainingPoints,
      rewardTitle: rewardTitle,
      expiresAt: expiryDate,
      redemptionId: redemptionId
    };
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
    const vouchers = snap.docs.map(d => {
      const data = d.data();
      return {
        _id: d.id,
        id: d.id,
        voucherCode: data.voucherCode || data.code || 'ECO-VOUCHER',
        code: data.voucherCode || data.code || 'ECO-VOUCHER',
        pointsSpent: data.pointsSpent || 0,
        redeemedAt: data.redeemedAt?.toDate ? data.redeemedAt.toDate().toISOString() : (data.redeemedAt || new Date().toISOString()),
        rewardId: {
          _id: data.rewardId,
          title: data.rewardTitle || 'Eco Impact Reward',
          expiryDate: data.expiryDate || data.expiresAt || new Date(Date.now() + 30*86400000).toISOString(),
          sponsorId: { name: data.businessName || data.sponsorName || 'Corporate Partner' }
        }
      };
    });
    vouchers.sort((a, b) => new Date(b.redeemedAt || 0) - new Date(a.redeemedAt || 0));
    return { success: true, redemptions: vouchers, vouchers: vouchers };
  } catch (err) {
    console.error('[RewardsService] getUserVouchers error:', err);
    return { success: true, redemptions: [], vouchers: [] };
  }
}

export async function getPartnerImpact(businessId) {
  try {
    const [rewardsSnap, redemptionsSnap] = await Promise.all([
      getDocs(collection(db, 'rewards')),
      getDocs(collection(db, 'voucherRedemptions'))
    ]);

    const rewards = rewardsSnap.docs
      .map(d => {
        const data = d.data();
        const cost = data.costPoints ?? data.pointsCost ?? 100;
        return {
          _id: d.id,
          id: d.id,
          ...data,
          costPoints: cost,
          pointsCost: cost,
          stock: data.stock ?? 0,
          isActive: (data.stock ?? 0) > 0
        };
      })
      .filter(r => !businessId || r.businessId === businessId);

    const redemptions = redemptionsSnap.docs
      .map(d => {
        const data = d.data();
        return {
          _id: d.id,
          id: d.id,
          ...data,
          userId: { name: data.userName || 'Resident' },
          rewardId: { title: data.rewardTitle || 'Reward' },
          voucherCode: data.voucherCode || data.code,
          redeemedAt: data.redeemedAt?.toDate ? data.redeemedAt.toDate().toISOString() : data.redeemedAt
        };
      })
      .filter(red => !businessId || red.businessId === businessId);

    redemptions.sort((a, b) => new Date(b.redeemedAt || 0) - new Date(a.redeemedAt || 0));

    const totalRedeemed = redemptions.length;
    const totalPointsSpent = redemptions.reduce((acc, r) => acc + (r.pointsSpent || 0), 0);
    const equivalentPlasticKg = totalPointsSpent / 10;
    const equivalentCo2Saved = equivalentPlasticKg * 1.5;

    return {
      success: true,
      stats: {
        totalRedeemed: totalRedeemed,
        totalPointsSpent: totalPointsSpent,
        equivalentPlasticKg: Number(equivalentPlasticKg.toFixed(1)),
        equivalentCo2Saved: Number(equivalentCo2Saved.toFixed(1))
      },
      rewards: rewards,
      redemptions: redemptions
    };
  } catch (err) {
    console.error('[RewardsService] getPartnerImpact error:', err);
    return {
      success: true,
      stats: { totalRedeemed: 0, totalPointsSpent: 0, equivalentPlasticKg: 0, equivalentCo2Saved: 0 },
      rewards: [],
      redemptions: []
    };
  }
}
