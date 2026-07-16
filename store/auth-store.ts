import { auth } from '@/config/firebase';
import {
    createUserWithEmailAndPassword,
    EmailAuthProvider,
    signOut as firebaseSignOut,
    User as FirebaseUser,
    onAuthStateChanged,
    reauthenticateWithCredential,
    sendPasswordResetEmail,
    signInWithEmailAndPassword,
    updatePassword,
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
    resetPassword: (email: string) => Promise<void>;
    changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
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

    resetPassword: async (email: string) => {
        set({ loading: true, error: null });
        try {
            await sendPasswordResetEmail(auth, email);
            set({ loading: false });
        } catch (error: any) {
            let errorMessage = 'Failed to send reset email';
            if (error.code === 'auth/user-not-found') {
                errorMessage = 'No account found with this email';
            } else if (error.code === 'auth/invalid-email') {
                errorMessage = 'Invalid email address';
            } else if (error.code === 'auth/too-many-requests') {
                errorMessage = 'Too many attempts. Please try again later';
            }
            set({ error: errorMessage, loading: false });
            throw new Error(errorMessage);
        }
    },

    changePassword: async (currentPassword: string, newPassword: string) => {
        set({ loading: true, error: null });
        try {
            const currentUser = auth.currentUser;
            if (!currentUser || !currentUser.email) {
                throw new Error('Not signed in');
            }
            // Re-authenticate before the sensitive operation (Firebase requirement)
            const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
            await reauthenticateWithCredential(currentUser, credential);
            await updatePassword(currentUser, newPassword);
            set({ loading: false });
        } catch (error: any) {
            let errorMessage = 'Failed to change password';
            if (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
                errorMessage = 'Current password is incorrect';
            } else if (error.code === 'auth/weak-password') {
                errorMessage = 'New password should be at least 6 characters';
            } else if (error.code === 'auth/too-many-requests') {
                errorMessage = 'Too many attempts. Please try again later';
            }
            set({ error: errorMessage, loading: false });
            throw new Error(errorMessage);
        }
    },

    signOut: async () => {
        set({ loading: true });
        try {
            await firebaseSignOut(auth);

            // Clear all user-related stores so the next account on this
            // device doesn't inherit the previous user's data
            const [
                { useUserStore },
                { useTransactionStore },
                { useAccountStore },
                { useFriendsStore },
                { useContactsStore },
                { useSharedTransactionStore },
                { useNotificationStore },
            ] = await Promise.all([
                import('./user-store'),
                import('./transaction-store'),
                import('./account-store'),
                import('./friends-store'),
                import('./contacts-store'),
                import('./shared-transaction-store'),
                import('./notification-store'),
            ]);

            useUserStore.getState().setProfile(null);
            useTransactionStore.setState({ transactions: [], settlements: [] });
            useAccountStore.setState({ accounts: [] });
            useFriendsStore.setState({ friends: [], incomingRequests: [], outgoingRequests: [] });
            useContactsStore.setState({ contacts: [], transactions: [] });
            useSharedTransactionStore.setState({ sharedTransactions: [] });
            useNotificationStore.setState({ notifications: [] });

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
