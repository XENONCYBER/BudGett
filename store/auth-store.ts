import { auth } from '@/config/firebase';
import {
    clearGoogleSession,
    linkFirebaseUserWithGoogle,
    reauthenticateFirebaseUserWithGoogle,
    signInToFirebaseWithGoogle,
} from '@/config/google-auth';
import {
    createUserWithEmailAndPassword,
    EmailAuthProvider,
    GoogleAuthProvider,
    signOut as firebaseSignOut,
    type User as FirebaseUser,
    onAuthStateChanged,
    reauthenticateWithCredential,
    reload,
    sendPasswordResetEmail,
    signInWithEmailAndPassword,
    updatePassword,
} from 'firebase/auth';
import { create } from 'zustand';
import { emailError } from './auth-email';

interface User {
    uid: string;
    email: string | null;
    displayName: string | null;
    hasPassword: boolean;
    hasGoogle: boolean;
}

interface AuthState {
    user: User | null;
    loading: boolean;
    googleLoading: boolean;
    error: string | null;
    initialized: boolean;

    // Actions
    setUser: (user: User | null) => void;
    setLoading: (loading: boolean) => void;
    setError: (error: string | null) => void;
    setInitialized: (initialized: boolean) => void;

    // Auth operations
    signIn: (email: string, password: string) => Promise<void>;
    signInWithGoogle: () => Promise<void>;
    connectGoogle: () => Promise<boolean>;
    refreshSignInMethods: () => Promise<void>;
    signUp: (email: string, password: string) => Promise<void>;
    signOut: () => Promise<void>;
    resetPassword: (email: string) => Promise<void>;
    addPasswordWithGoogle: (password: string) => Promise<boolean>;
    changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
    initializeAuth: () => () => void;
}

// Map Firebase User to our User type
const mapFirebaseUser = (firebaseUser: FirebaseUser | null): User | null => {
    if (!firebaseUser) return null;
    return {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        displayName: firebaseUser.displayName,
        hasPassword: firebaseUser.providerData.some(provider => provider.providerId === EmailAuthProvider.PROVIDER_ID),
        hasGoogle: firebaseUser.providerData.some(provider => provider.providerId === GoogleAuthProvider.PROVIDER_ID),
    };
};

export const useAuthStore = create<AuthState>((set, get) => ({
    user: null,
    loading: false,
    googleLoading: false,
    error: null,
    initialized: false,

    setUser: (user) => set({ user }),
    setLoading: (loading) => set({ loading }),
    setError: (error) => set({ error }),
    setInitialized: (initialized) => set({ initialized }),

    signIn: async (email: string, password: string) => {
        if (get().loading || get().googleLoading) return;
        set({ loading: true, error: null });
        try {
            const userCredential = await signInWithEmailAndPassword(auth, email.trim(), password);
            set({
                user: mapFirebaseUser(userCredential.user),
                loading: false
            });
        } catch (error: any) {
            let errorMessage = 'Sign in failed';
            if (['auth/user-not-found', 'auth/wrong-password', 'auth/invalid-credential'].includes(error.code)) {
                errorMessage = 'Email or password is incorrect.';
            } else if (error.code === 'auth/invalid-email') {
                errorMessage = 'Invalid email address';
            } else if (error.code === 'auth/too-many-requests') {
                errorMessage = 'Too many attempts. Please try again later';
            } else if (error.code === 'auth/network-request-failed') {
                errorMessage = 'Check your internet connection and try again.';
            } else if (error.code === 'auth/user-disabled') {
                errorMessage = 'This account is disabled. Contact Budgett support.';
            } else if (error.code === 'auth/operation-not-allowed') {
                errorMessage = 'Email sign-in is unavailable for this build.';
            } else if (error.code === 'auth/invalid-api-key' || error.code === 'auth/app-not-authorized') {
                errorMessage = 'This build cannot connect to the sign-in service. Contact Budgett support.';
            }
            set({ error: errorMessage, loading: false });
            throw new Error(errorMessage);
        }
    },

    signInWithGoogle: async () => {
        if (get().googleLoading || get().loading) return;
        set({ googleLoading: true, error: null });
        try {
            const result = await signInToFirebaseWithGoogle();
            if (result) set({ user: mapFirebaseUser(result.user) });
        } catch (error) {
            const code = (error as { code?: string }).code;
            let message: string;
            switch (code) {
                case 'auth/account-exists-with-different-credential':
                    message = 'Sign in with your existing method, then open Profile → Profile and sign-in → Connect Google.';
                    break;
                case 'auth/operation-not-allowed':
                case 'auth/unauthorized-domain':
                case 'auth/invalid-api-key':
                case 'auth/invalid-credential':
                    message = 'Google sign-in is unavailable for this build. Contact Budgett support.';
                    break;
                case 'auth/network-request-failed':
                    message = 'Check your internet connection and try again.';
                    break;
                case undefined:
                    message = error instanceof Error ? error.message : 'Google sign-in failed. Please try again.';
                    break;
                default:
                    message = 'Google sign-in failed. Please try again.';
            }
            set({ error: message });
            throw new Error(message);
        } finally {
            set({ googleLoading: false });
        }
    },

    connectGoogle: async () => {
        if (get().googleLoading || get().loading) return false;
        const user = auth.currentUser;
        if (!user?.email) throw new Error('Sign in to your Budgett account first.');
        set({ googleLoading: true });
        try {
            const result = await linkFirebaseUserWithGoogle(user);
            if (!result) return false;
            if (auth.currentUser?.uid !== user.uid) return false;
            set({ user: mapFirebaseUser(result.user) });
            return true;
        } catch (error) {
            const code = (error as { code?: string }).code;
            if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
                throw new Error('This Google account is already connected to a different Budgett account.');
            }
            if (code === 'auth/provider-already-linked' && auth.currentUser?.uid === user.uid) {
                set({ user: mapFirebaseUser(user) });
                return true;
            }
            throw error;
        } finally {
            set({ googleLoading: false });
        }
    },

    refreshSignInMethods: async () => {
        const user = auth.currentUser;
        if (!user || get().loading || get().googleLoading) return;
        await reload(user);
        if (auth.currentUser?.uid === user.uid && get().user?.uid === user.uid) {
            set({ user: mapFirebaseUser(user) });
        }
    },

    signUp: async (email: string, password: string) => {
        if (get().loading || get().googleLoading) return;
        set({ loading: true, error: null });
        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
            set({
                user: mapFirebaseUser(userCredential.user),
                loading: false
            });
        } catch (error: any) {
            let errorMessage = 'Sign up failed';
            if (error.code === 'auth/email-already-in-use') {
                errorMessage = 'An account already exists with this email. Sign in to that account. If you used Google, you can add a password under Profile and sign-in.';
            } else if (error.code === 'auth/weak-password') {
                errorMessage = 'Password should be at least 6 characters';
            } else if (error.code === 'auth/invalid-email') {
                errorMessage = 'Invalid email address';
            } else if (error.code === 'auth/network-request-failed') {
                errorMessage = 'Check your internet connection and try again.';
            } else if (error.code === 'auth/operation-not-allowed' || error.code === 'auth/app-not-authorized') {
                errorMessage = 'Email sign-up is unavailable for this build.';
            }
            set({ error: errorMessage, loading: false });
            throw new Error(errorMessage);
        }
    },

    resetPassword: async (email) => {
        const validationError = emailError(email);
        if (validationError) throw new Error(validationError);
        try {
            // The link uses Firebase's hosted reset page.
            await sendPasswordResetEmail(auth, email.trim());
        } catch (error) {
            const code = (error as { code?: string }).code;
            // Return the same result for unknown addresses on older Firebase projects.
            if (code === 'auth/user-not-found') return;
            if (code === 'auth/invalid-email') throw new Error('Enter a valid email address.');
            if (code === 'auth/network-request-failed') throw new Error('Check your internet connection and try again.');
            if (code === 'auth/too-many-requests') throw new Error('Too many attempts. Wait a while and try again.');
            if (code === 'auth/invalid-api-key' || code === 'auth/operation-not-allowed') {
                throw new Error('Password reset is unavailable for this build. Contact Budgett support.');
            }
            throw new Error('Could not request a password reset. Please try again.');
        }
    },

    addPasswordWithGoogle: async (password) => {
        if (get().loading || get().googleLoading) return false;
        const user = auth.currentUser;
        if (!user?.email || !mapFirebaseUser(user)?.hasGoogle) throw new Error('Sign in with your connected Google account first.');
        if (mapFirebaseUser(user)?.hasPassword) throw new Error('This account already has a password. Use Change password.');
        set({ googleLoading: true });
        try {
            const renewed = await reauthenticateFirebaseUserWithGoogle(user);
            if (!renewed) return false;
            if (auth.currentUser?.uid !== user.uid) throw new Error('The signed-in account changed.');
            if (mapFirebaseUser(user)?.hasPassword) throw new Error('This account already has a password. Use Change password.');
            await updatePassword(user, password);
            if (auth.currentUser?.uid === user.uid) set({ user: mapFirebaseUser(user) });
            return true;
        } catch (error) {
            const code = (error as { code?: string }).code;
            if (code === 'auth/weak-password' || code === 'auth/password-does-not-meet-requirements') {
                throw new Error('Choose a stronger password.');
            }
            if (code === 'auth/user-mismatch' || code === 'auth/invalid-credential') {
                throw new Error('Choose the Google account already connected to this Budgett account.');
            }
            if (code === 'auth/network-request-failed') throw new Error('Check your internet connection and try again.');
            throw error;
        } finally {
            set({ googleLoading: false });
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
            if (auth.currentUser?.uid !== currentUser.uid) throw new Error('The signed-in account changed.');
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

            if (auth.currentUser?.providerData.some(provider => provider.providerId === 'google.com')) {
                await clearGoogleSession().catch(() => {});
            }
            const uid = auth.currentUser?.uid;
            if (uid) {
                const { detachDeviceNotifications } = await import('./device-notifications');
                await detachDeviceNotifications(uid).catch(() => {});
            }
            await firebaseSignOut(auth);
            useUserStore.getState().setProfile(null);
            useTransactionStore.setState({ transactions: [], settlements: [] });
            useAccountStore.setState({ accounts: [], accountSnapshot: undefined });
            useFriendsStore.getState().clearSearch();
            useFriendsStore.setState({ friends: [], incomingRequests: [], outgoingRequests: [] });
            useContactsStore.setState({ contacts: [], transactions: [] });
            useSharedTransactionStore.setState({ sharedTransactions: [] });
            useNotificationStore.setState({ notifications: [], unreadCount: 0 });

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

        }, (error) => {
            // Handle auth state errors gracefully
            // Don't log out user on network errors
            console.error('Auth state change error:', error);
            set({ initialized: true, loading: false });
        });
        return unsubscribe;
    },
}));
