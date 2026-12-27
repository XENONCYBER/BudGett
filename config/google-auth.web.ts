import { auth } from '@/config/firebase';
import {
    GoogleAuthProvider,
    linkWithPopup,
    signInWithPopup,
    type User,
    type UserCredential,
} from 'firebase/auth';

export const googleSignInAvailable = !!auth.config.authDomain &&
    auth.config.authDomain !== 'domain-not-set';

async function withGooglePopup(
    operation: (provider: GoogleAuthProvider) => Promise<UserCredential>,
    email?: string | null,
) {
    if (!googleSignInAvailable) throw new Error('Google sign-in is unavailable in this build.');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account', ...(email ? { login_hint: email } : {}) });
    try {
        return await operation(provider);
    } catch (error) {
        const code = (error as { code?: string }).code;
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
        if (code === 'auth/popup-blocked') throw new Error('Allow pop-ups for this site and try again.');
        throw error;
    }
}

export function signInToFirebaseWithGoogle() {
    return withGooglePopup(provider => signInWithPopup(auth, provider));
}

export function linkFirebaseUserWithGoogle(user: User) {
    return withGooglePopup(provider => linkWithPopup(user, provider), user.email);
}

export async function clearGoogleSession() {
    // Firebase closes the app session. The next Google popup asks which account to use.
}
