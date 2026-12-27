import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
    type Auth,
    getAuth,
    // @ts-ignore - getReactNativePersistence is available at runtime
    getReactNativePersistence,
    initializeAuth
} from 'firebase/auth';
import {
    getFirestore,
    initializeFirestore,
    persistentLocalCache,
    persistentMultipleTabManager
} from 'firebase/firestore';
import { Platform } from 'react-native';

// Expo loads .env.local normally. App config also supports the shared env.local file.
const local = Constants.expoConfig?.extra?.firebase;
const firebaseConfig = {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || local?.apiKey || 'api-key-not-set',
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || local?.authDomain || 'domain-not-set',
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || local?.projectId || 'project-not-set',
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || local?.storageBucket || 'bucket-not-set',
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || local?.messagingSenderId || 'sender-not-set',
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || local?.appId || 'app-id-not-set',
    measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID || local?.measurementId,
};

// Initialize Firebase
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Initialize Auth with AsyncStorage persistence for React Native
// This ensures the user stays logged in across app restarts
let auth: Auth;
if (Platform.OS === 'web') {
    auth = getAuth(app);
} else {
    try {
        auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
    } catch (error) {
        if ((error as { code?: string }).code !== 'auth/already-initialized') throw error;
        auth = getAuth(app);
    }
}

// Initialize Firestore
// NOTE: The web SDK has no disk persistence on React Native (persistentLocalCache
// requires IndexedDB) — the cache below is in-memory only. Subscriptions are
// therefore limited/targeted (see stores) to keep cold-start downloads small.
let db: ReturnType<typeof getFirestore>;
try {
    if (Platform.OS === 'web') {
        // Web uses multi-tab persistent cache (IndexedDB)
        db = initializeFirestore(app, {
            localCache: persistentLocalCache({
                tabManager: persistentMultipleTabManager()
            })
        });
    } else {
        db = initializeFirestore(app, {});
    }
} catch {
    // Firestore already initialized (e.g. hot reload)
    db = getFirestore(app);
}

export { app, auth, db };

