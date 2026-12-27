const { createHash } = require('node:crypto');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { onDocumentCreated, onDocumentWritten } = require('firebase-functions/v2/firestore');
const { HttpsError } = require('firebase-functions/v2/https');

const region = 'asia-south1';
const categories = ['transaction', 'settlement', 'friend_request'];
const staleAfter = 45 * 86400000;

async function updateDevice(uid, data = {}) {
  const { token, enabled, preferences } = data;
  if (typeof token !== 'string' || !/^[A-Za-z0-9_:\-]{25,1024}$/.test(token) || typeof enabled !== 'boolean') {
    throw new HttpsError('invalid-argument', 'Invalid device registration.');
  }
  const db = getFirestore();
  const id = createHash('sha256').update(token).digest('hex');
  const ref = db.collection('notificationDevices').doc(id);
  await db.runTransaction(async transaction => {
    const previous = await transaction.get(ref);
    if (!enabled) {
      if (previous.get('uid') === uid) transaction.delete(ref);
      return;
    }
    transaction.set(ref, {
      uid, token,
      enabledKinds: categories.filter(kind => preferences?.[kind] === true),
      refreshedAt: Date.now(),
      registeredAt: previous.get('uid') === uid ? previous.get('registeredAt') ?? Date.now() : Date.now(),
    });
  });
  return { enabled };
}

async function send(event, uid, kind, title, body, screen) {
  if (!uid || typeof uid !== 'string') return;
  const eventTime = Date.parse(event.time);
  if (Date.now() - eventTime > 86400000) return;
  const db = getFirestore();
  const devices = await db.collection('notificationDevices').where('uid', '==', uid).get();
  const active = devices.docs.filter(device => device.get('enabledKinds')?.includes(kind) &&
    device.get('refreshedAt') > Date.now() - staleAfter && !(device.get('registeredAt') > eventTime));
  if (!active.length) return;
  const tag = createHash('sha256').update(event.id).digest('hex').slice(0, 32);
  for (let offset = 0; offset < active.length; offset += 500) {
    const batch = active.slice(offset, offset + 500);
    const result = await getMessaging().sendEachForMulticast({
      tokens: batch.map(device => device.get('token')),
      notification: { title, body },
      data: { screen, kind },
      android: { priority: 'high', ttl: 86400000, notification: { channelId: 'budgett-' + kind, tag } },
    });
    await Promise.all(result.responses.map(async (response, index) => {
      if (response.success) return;
      const code = response.error?.code;
      if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') {
        const device = batch[index];
        await db.runTransaction(async transaction => {
          const current = await transaction.get(device.ref);
          if (current.exists && current.updateTime?.isEqual(device.updateTime)) transaction.delete(device.ref);
        });
      } else {
        console.warn('Budgett push failed', code);
      }
    }));
  }
}

const notifySplit = onDocumentCreated({ document: 'sharedTransactions/{id}', region }, event => {
  const row = event.data?.data();
  if (!row || row.status !== 'pending' || row.participantUid === row.creatorUid) return;
  return send(event, row.participantUid, 'transaction', 'New shared expense', 'Open Budgett to see your share.', 'people');
});

const notifyFriendRequest = onDocumentCreated({ document: 'friendRequests/{id}', region }, event => {
  const row = event.data?.data();
  if (!row || row.status !== 'pending' || row.toUid === row.fromUid) return;
  return send(event, row.toUid, 'friend_request', 'New friend request', 'Open Budgett to review it.', 'people');
});

const notifySettlement = onDocumentWritten({ document: 'settlements/{id}', region }, event => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!after || after.payerId === after.receiverId) return;
  if (!before && after.status === 'requested') {
    return send(event, after.payerId, 'settlement', 'Payment requested', 'Open Budgett to review the request.', 'settlements');
  }
  if (!before && after.status === 'pending') {
    return send(event, after.receiverId, 'settlement', 'Payment recorded', 'Open Budgett to review the payment.', 'settlements');
  }
  if (before?.status === 'pending' && ['completed', 'rejected'].includes(after.status)) {
    return send(event, after.payerId, 'settlement', 'Settlement updated', 'Open Budgett to see the result.', 'settlements');
  }
});

module.exports = { updateDevice, notifySplit, notifyFriendRequest, notifySettlement };
