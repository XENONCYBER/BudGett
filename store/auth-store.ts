import { auth } from '@/config/firebase';
import {
    createUserWithEmailAndPassword,
    signOut as firebaseSignOut,
    User as FirebaseUser,
    onAuthStateChanged,
    signInWithEmailAndPassword,
} from 'firebase/auth';
import { create } from 'zustand';

interface User {
    uid: string;
    email: string | null;
}

interface AuthState {
    user: User | null;
    loading: boolean;
    error: string | null;
    initialized: boolean;

    // Actions
    setUser: (user: User | null) => void;
    setLoading: (loading: boolean) => void;
    setError: (error: string | null) => void;
    setInitialized: (initialized: boolean) => void;

    // Auth operations
    signIn: (email: string, password: string) => Promise<void>;
    signUp: (email: string, password: string) => Promise<void>;
    signOut: () => Promise<void>;
    initializeAuth: () => () => void;
}

// Map Firebase User to our User type
const mapFirebaseUser = (firebaseUser: FirebaseUser | null): User | null => {
    if (!firebaseUser) return null;
    return {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
    };
};

export const useAuthStore = create<AuthState>((set, get) => ({
    user: null,
    loading: false,
    error: null,
    initialized: false,

    setUser: (user) => set({ user }),
    setLoading: (loading) => set({ loading }),
    setError: (error) => set({ error }),
    setInitialized: (initialized) => set({ initialized }),

    signIn: async (email: string, password: string) => {
        set({ loading: true, error: null });
        try {
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            set({
                user: mapFirebaseUser(userCredential.user),
                loading: false
            });
        } catch (error: any) {
            let errorMessage = 'Sign in failed';
            if (error.code === 'auth/user-not-found') {
                errorMessage = 'Account not found. Please sign up first.';
            } else if (error.code === 'auth/wrong-password') {
                errorMessage = 'Incorrect password';
            } else if (error.code === 'auth/invalid-email') {
                errorMessage = 'Invalid email address';
            } else if (error.code === 'auth/too-many-requests') {
                errorMessage = 'Too many attempts. Please try again later';
            }
            set({ error: errorMessage, loading: false });
            throw new Error(errorMessage);
        }
    },

    signUp: async (email: string, password: string) => {
        set({ loading: true, error: null });
        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            set({
                user: mapFirebaseUser(userCredential.user),
                loading: false
            });
        } catch (error: any) {
            let errorMessage = 'Sign up failed';
            if (error.code === 'auth/email-already-in-use') {
                errorMessage = 'An account already exists with this email';
            } else if (error.code === 'auth/weak-password') {
                errorMessage = 'Password should be at least 6 characters';
            } else if (error.code === 'auth/invalid-email') {
                errorMessage = 'Invalid email address';
            }
            set({ error: errorMessage, loading: false });
            throw new Error(errorMessage);
        }
    },

    signOut: async () => {
        set({ loading: true });
        try {
            await firebaseSignOut(auth);

            // Clear all user-related stores
            const { useUserStore } = await import('./user-store');
            const { useTransactionStore } = await import('./transaction-store');
            const { useAccountStore } = await import('./account-store');
            const { useFriendsStore } = await import('./friends-store');
            const { useContactsStore } = await import('./contacts-store');

            useUserStore.getState().setProfile(null);
            useTransactionStore.setState({ transactions: [], settlements: [] });
            useAccountStore.setState({ accounts: [] });
            useFriendsStore.setState({ friends: [], incomingRequests: [], outgoingRequests: [] });
            useContactsStore.setState({ contacts: [], transactions: [] });

            set({ user: null, loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    // Initialize auth listener - returns unsubscribe function
    // This uses Firebase's persistent auth state which survives app restarts
    initializeAuth: () => {
        const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
            // Only update user state, don't clear it on network errors
            // Firebase handles token refresh automatically
            set({
                user: mapFirebaseUser(firebaseUser),
                initialized: true,
                loading: false,
            });

            // Fetch profile if user is logged in
            if (firebaseUser) {
                import('./user-store').then(({ useUserStore }) => {
                    useUserStore.getState().fetchProfile(firebaseUser.uid);
                });
            }
        }, (error) => {
            // Handle auth state errors gracefully
            // Don't log out user on network errors
            console.error('Auth state change error:', error);
            set({ initialized: true, loading: false });
        });
        return unsubscribe;
    },
}));
