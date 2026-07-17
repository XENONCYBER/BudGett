import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
    Auth,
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

// Firebase configuration from environment variables
const firebaseConfig = {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || 'api-key-not-set',
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'domain-not-set',
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'project-not-set',
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || 'bucket-not-set',
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || 'sender-not-set',
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || 'app-id-not-set',
    measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Initialize Firebase
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Initialize Auth with AsyncStorage persistence for React Native
// This ensures the user stays logged in across app restarts
let auth: Auth;
try {
    auth = initializeAuth(app, {
        persistence: getReactNativePersistence(AsyncStorage),
    });
} catch (error: any) {
    // Auth already initialized, get existing instance
    // This can happen during hot reload
    if (error.code === 'auth/already-initialized') {
        auth = getAuth(app);
    } else {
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
} catch (error) {
    // Firestore already initialized (e.g. hot reload)
    db = getFirestore(app);
}

export { app, auth, db };

