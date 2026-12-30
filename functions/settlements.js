const { FieldPath, FieldValue } = require('firebase-admin/firestore');
const { HttpsError } = require('firebase-functions/v2/https');

function validId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

function validFriendshipId(value) {
  return typeof value === 'string' && value.length <= 512 && value.length > 0 &&
    !value.includes('/') && value !== '.' && value !== '..';
}
function moneyInCents(value) {
  const cents = Math.round(value * 100);
  if (typeof value !== 'number' || cents <= 0 || !Number.isSafeInteger(cents) || Math.abs(cents - value * 100) > 1e-7) {
    throw new HttpsError('invalid-argument', 'Enter an amount with up to two decimal places.');
  }
  return cents;
}

function updateFriend(transaction, ref, payer, receiver, amount) {
  transaction.update(ref, new FieldPath('balances', payer), FieldValue.increment(amount),
    new FieldPath('balances', receiver), FieldValue.increment(-amount));
}

async function recordSettlement(db, uid, data = {}) {
  const { operationId, otherUid, kind, accountId, requestId, currency = 'INR' } = data;
  const requested = kind === 'request';
  if (!validId(operationId) || !validId(otherUid) || uid === otherUid ||
      (!requested && kind !== 'payment') || (!requested && !validId(accountId)) ||
      !['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'CHF', 'CNY', 'HKD',
        'IDR', 'JPY', 'KRW', 'MYR', 'NZD', 'PHP', 'SAR', 'SGD', 'THB', 'TRY', 'VND', 'ZAR'].includes(currency) ||
      (requestId !== undefined && (!validId(requestId) || requested))) {
    throw new HttpsError('invalid-argument', 'Check the settlement details.');
  }
  const cents = moneyInCents(data.amount);
  const amount = cents / 100;
  const note = typeof data.note === 'string' ? data.note.trim().slice(0, 500) : '';
  const intent = JSON.stringify([otherUid, kind, cents, accountId ?? null, requestId ?? null, note, currency]);
  const settlement = db.collection('settlements').doc(uid + '_' + operationId);
  const operation = db.collection('settlementOperations').doc(settlement.id);
  const payer = requested ? otherUid : uid;
  const receiver = requested ? uid : otherUid;

  await db.runTransaction(async transaction => {
    const previous = await transaction.get(operation);
    if (previous.exists) {
      if (previous.get('intent') !== intent) throw new HttpsError('already-exists', 'This operation was recorded with different details.');
      return;
    }
    const friendshipQuery = db.collection('friendships').where('users', 'array-contains', uid);
    const [friends, payerProfile, receiverProfile, existing] = await Promise.all([
      transaction.get(friendshipQuery),
      transaction.get(db.collection('users').doc(payer)),
      transaction.get(db.collection('users').doc(receiver)),
      transaction.get(settlement),
    ]);
    if (existing.exists) throw new HttpsError('already-exists', 'This settlement already exists.');
    const friend = friends.docs.find(entry => entry.get('users').includes(otherUid));
    if (!friend) throw new HttpsError('failed-precondition', 'Friendship no longer exists.');
    const balance = Math.round((friend.get('balances')?.[uid] ?? 0) * 100);
    if (!Number.isSafeInteger(balance) || (requested ? balance < cents : -balance < cents)) {
      throw new HttpsError('failed-precondition', 'Amount exceeds the current outstanding balance.');
    }

    const wallet = requested ? null : await transaction.get(db.collection('accounts').doc(accountId));
    if (wallet && (!wallet.exists || wallet.get('userId') !== payer || !Number.isFinite(wallet.get('balance')))) {
      throw new HttpsError('failed-precondition', 'Payment account is unavailable.');
    }
    if (wallet?.get('currency') && wallet.get('currency') !== currency) {
      throw new HttpsError('failed-precondition', 'Choose a wallet in the settlement currency.');
    }
    const linked = requestId ? await transaction.get(db.collection('settlements').doc(requestId)) : null;
    let remaining = 0;
    if (linked) {
      if (!linked.exists || linked.get('status') !== 'requested' ||
          linked.get('payerId') !== payer || linked.get('receiverId') !== receiver ||
          (linked.get('currency') && linked.get('currency') !== currency)) {
        throw new HttpsError('failed-precondition', 'Payment request is no longer available.');
      }
      remaining = moneyInCents(linked.get('amount')) - cents;
      if (remaining < 0) throw new HttpsError('failed-precondition', 'Amount exceeds the request.');
    }

    const now = Date.now();
    transaction.create(settlement, {
      payerId: payer, receiverId: receiver, users: [payer, receiver],
      payerName: payerProfile.get('displayName') || 'Payer', receiverName: receiverProfile.get('displayName') || 'Recipient',
      amount, currency, status: requested ? 'requested' : 'pending', ledgerManaged: true,
      timestamp: new Date(now).toISOString(), expiresAt: new Date(now + 15 * 86400000).toISOString(),
      autoApproved: false, ...(note ? { note } : {}), ...(wallet ? { accountId } : {}), ...(linked ? { requestId } : {}),
    });
    transaction.create(operation, {
      intent, actor: uid, payer, receiver, amount,
      friendshipId: friend.id, ...(wallet ? { accountId } : {}), ...(linked ? { requestId } : {}),
    });
    if (linked) {
      transaction.update(linked.ref, remaining > 0 ? { amount: remaining / 100 } : { status: 'completed' });
    }
    if (wallet) {
      updateFriend(transaction, friend.ref, payer, receiver, amount);
      transaction.update(wallet.ref, { balance: FieldValue.increment(-amount), currency });
    }
  });
  return { id: settlement.id };
}

async function resolveSettlement(db, uid, data = {}) {
  const { id, status } = data;
  if (!validId(id) || !['completed', 'rejected'].includes(status)) {
    throw new HttpsError('invalid-argument', 'Invalid settlement action.');
  }
  const ref = db.collection('settlements').doc(id);
  await db.runTransaction(async transaction => {
    const settlement = await transaction.get(ref);
    if (!settlement.exists) throw new HttpsError('not-found', 'Settlement no longer exists.');
    const current = settlement.data();
    if (uid !== current.payerId && uid !== current.receiverId) {
      throw new HttpsError('permission-denied', 'Settlement is unavailable.');
    }
    if (current.status === status) return;
    if (current.status === 'requested') {
      if (status !== 'rejected') throw new HttpsError('failed-precondition', 'Record a payment to fulfill this request.');
    } else if (current.status !== 'pending') {
      throw new HttpsError('failed-precondition', 'Settlement has already been resolved.');
    } else {
      if (uid !== current.receiverId) {
        throw new HttpsError('permission-denied', 'Only the recipient can resolve a payment.');
      }
      if (status === 'rejected') {
        const receipt = await transaction.get(db.collection('settlementOperations').doc(id));
        if (!receipt.exists) {
          throw new HttpsError('failed-precondition', 'This older payment needs manual review before its wallet can be refunded.');
        }
        const payment = receipt.data();
        if (payment.payer !== current.payerId || payment.receiver !== uid || payment.amount !== current.amount ||
            !validId(payment.accountId) || !validFriendshipId(payment.friendshipId)) {
          throw new HttpsError('failed-precondition', 'The original payment could not be verified.');
        }
        const [wallet, friend, request] = await Promise.all([
          transaction.get(db.collection('accounts').doc(payment.accountId)),
          transaction.get(db.collection('friendships').doc(payment.friendshipId)),
          payment.requestId ? transaction.get(db.collection('settlements').doc(payment.requestId)) : null,
        ]);
        const users = friend.get('users');
        if (!wallet.exists || wallet.get('userId') !== payment.payer || !Number.isFinite(wallet.get('balance')) ||
            !Array.isArray(users) || !users.includes(uid) || !users.includes(payment.payer)) {
          throw new HttpsError('failed-precondition', 'The payment wallet or friendship is unavailable.');
        }
        transaction.update(wallet.ref, { balance: FieldValue.increment(payment.amount) });
        updateFriend(transaction, friend.ref, payment.payer, uid, -payment.amount);
        if (request?.exists && request.get('payerId') === payment.payer && request.get('receiverId') === uid &&
            ['requested', 'completed'].includes(request.get('status'))) {
          const outstanding = request.get('status') === 'completed' ? 0 : moneyInCents(request.get('amount'));
          transaction.update(request.ref, { status: 'requested', amount: (outstanding + moneyInCents(payment.amount)) / 100 });
        }
      }
    }
    transaction.update(ref, { status, resolvedAt: new Date().toISOString() });
  });
  return { id, status };
}

module.exports = { recordSettlement, resolveSettlement, validId };
