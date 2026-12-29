import { auth } from '@/config/firebase';
import {
    GoogleAuthProvider,
    linkWithCredential,
    reauthenticateWithCredential,
    signInWithCredential,
    type AuthCredential,
    type User,
    type UserCredential,
} from 'firebase/auth';
import Constants from 'expo-constants';
import { Platform, TurboModuleRegistry } from 'react-native';

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || Constants.expoConfig?.extra?.googleWebClientId;
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || Constants.expoConfig?.extra?.googleIosClientId;
const sdkAvailable = () => !!TurboModuleRegistry.get('RNGoogleSignin');

export const googleSignInAvailable = !!webClientId &&
    (Platform.OS === 'android' || (Platform.OS === 'ios' && !!iosClientId)) && sdkAvailable();

async function withGoogleCredential(
    operation: (credential: AuthCredential) => Promise<UserCredential>,
    expectedEmail?: string,
) {
    if (!googleSignInAvailable) throw new Error('Google sign-in is unavailable in this build.');

    const { GoogleSignin, isErrorWithCode, statusCodes } = await import('@react-native-google-signin/google-signin');
    let accountSelected = false;
    try {
        GoogleSignin.configure({ webClientId, iosClientId });
        if (Platform.OS === 'android') {
            await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
        }

        const result = await GoogleSignin.signIn();
        if (result.type === 'cancelled') return null;
        accountSelected = true;
        if (expectedEmail && result.data.user.email.toLowerCase() !== expectedEmail.toLowerCase()) {
            throw new Error('Choose the Google account with your Budgett email address.');
        }
        if (!result.data.idToken) throw new Error('Google sign-in did not receive an ID token.');
        return await operation(GoogleAuthProvider.credential(result.data.idToken));
    } catch (error) {
        if (accountSelected) await GoogleSignin.signOut().catch(() => {});
        if (isErrorWithCode(error)) {
            if (error.code === statusCodes.SIGN_IN_CANCELLED) return null;
            if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
                throw new Error('Update Google Play services to continue with Google.');
            }
            if (error.code === '10' || error.code === 'DEVELOPER_ERROR') {
                throw new Error('Google sign-in is not configured for this build. Contact Budgett support.');
            }
        }
        throw error;
    }
}

export function signInToFirebaseWithGoogle() {
    return withGoogleCredential(credential => signInWithCredential(auth, credential));
}

export function linkFirebaseUserWithGoogle(user: User) {
    const email = user.email;
    if (!email) throw new Error('Add an email address to your Budgett account first.');
    return withGoogleCredential(credential => {
        if (auth.currentUser?.uid !== user.uid || auth.currentUser.email !== email) {
            throw new Error('Your signed-in account changed. Open your sign-in settings and try again.');
        }
        return linkWithCredential(user, credential);
    }, email);
}

export function reauthenticateFirebaseUserWithGoogle(user: User) {
    return withGoogleCredential(credential => {
        if (auth.currentUser?.uid !== user.uid) throw new Error('The signed-in account changed.');
        return reauthenticateWithCredential(user, credential);
    }, user.email ?? undefined);
}

export async function clearGoogleSession() {
    if (!googleSignInAvailable) return;
    const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
    // A restarted app can restore Firebase before Google has been configured.
    GoogleSignin.configure({ webClientId, iosClientId });
    if (GoogleSignin.hasPreviousSignIn()) await GoogleSignin.signOut();
}
