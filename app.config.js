/* global __dirname */
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { parseEnv } = require('node:util');

const firebaseFields = {
  apiKey: 'API_KEY',
  authDomain: 'AUTH_DOMAIN',
  projectId: 'PROJECT_ID',
  storageBucket: 'STORAGE_BUCKET',
  messagingSenderId: 'MESSAGING_SENDER_ID',
  appId: 'APP_ID',
  measurementId: 'MEASUREMENT_ID',
};

module.exports = ({ config }) => {
  const localPath = join(__dirname, 'env.local');
  const local = existsSync(localPath) ? parseEnv(readFileSync(localPath, 'utf8')) : {};
  const firebase = Object.fromEntries(Object.entries(firebaseFields).map(([field, name]) => {
    const key = `EXPO_PUBLIC_FIREBASE_${name}`;
    return [field, process.env[key] || local[key]];
  }));

  const plugins = (config.plugins ?? []).map((plugin) => {
    if (process.env.BUDGETT_ANDROID_ARM64 !== '1' ||
        !Array.isArray(plugin) || plugin[0] !== 'expo-build-properties') return plugin;
    const [name, options] = plugin;
    return [name, { ...options, android: { ...options.android, buildArchs: ['arm64-v8a'] } }];
  });
  plugins.push('./plugins/withAndroidNavigationBlur');

  if (process.env.BUDGETT_ANDROID_PROFILEABLE === '1') {
    plugins.push('./plugins/withAndroidProfiling');
  }

  const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || local.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
    '475417108980-9cag80u7h8pmic0e7psuio3gdnts6b77.apps.googleusercontent.com';
  const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || local.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (googleIosClientId) {
    const suffix = '.apps.googleusercontent.com';
    if (!googleIosClientId.endsWith(suffix)) throw new Error('EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID must be an iOS OAuth client ID.');
    const iosUrlScheme = `com.googleusercontent.apps.${googleIosClientId.slice(0, -suffix.length)}`;
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme }]);
  }

  return {
    ...config,
    extra: {
      ...config.extra,
      firebase,
      googleWebClientId,
      googleIosClientId,
      budgettBackendEnabled: process.env.EXPO_PUBLIC_BUDGETT_SERVER_ENABLED === '1',
    },
    plugins,
  };
};
