import { auth } from '@/config/firebase';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

export const googleSignInAvailable = !!auth.config.authDomain &&
    auth.config.authDomain !== 'domain-not-set';

export async function signInToFirebaseWithGoogle() {
    if (!googleSignInAvailable) throw new Error('Google sign-in is unavailable in this build.');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
        return await signInWithPopup(auth, provider);
    } catch (error) {
        const code = (error as { code?: string }).code;
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
        if (code === 'auth/popup-blocked') throw new Error('Allow pop-ups for this site and try again.');
        throw error;
    }
}

export async function clearGoogleSession() {
    // Firebase closes the app session. The next Google popup asks which account to use.
}
