const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { setGlobalOptions } = require('firebase-functions/v2');

initializeApp();
setGlobalOptions({ region: 'asia-south1', maxInstances: 5 });

const settlements = require('./settlements');
const notifications = require('./notifications');

function requireUser(request) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to Budgett.');
  return request.auth.uid;
}

exports.recordSettlement = onCall(request => settlements.recordSettlement(getFirestore(), requireUser(request), request.data));
exports.resolveSettlement = onCall(request => settlements.resolveSettlement(getFirestore(), requireUser(request), request.data));
exports.updateNotificationDevice = onCall(request => notifications.updateDevice(requireUser(request), request.data));
exports.notifySplit = notifications.notifySplit;
exports.notifyFriendRequest = notifications.notifyFriendRequest;
exports.notifySettlement = notifications.notifySettlement;
