import { auth } from '@/config/firebase';
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import Constants from 'expo-constants';
import { Platform, TurboModuleRegistry } from 'react-native';

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || Constants.expoConfig?.extra?.googleWebClientId;
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || Constants.expoConfig?.extra?.googleIosClientId;
const sdkAvailable = () => !!TurboModuleRegistry.get('RNGoogleSignin');

export const googleSignInAvailable = !!webClientId &&
    (Platform.OS === 'android' || (Platform.OS === 'ios' && !!iosClientId)) && sdkAvailable();

export async function signInToFirebaseWithGoogle() {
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
        if (!result.data.idToken) throw new Error('Google sign-in did not receive an ID token.');
        return await signInWithCredential(auth, GoogleAuthProvider.credential(result.data.idToken));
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

export async function clearGoogleSession() {
    if (!googleSignInAvailable) return;
    const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
    // A restarted app can restore Firebase before Google has been configured.
    GoogleSignin.configure({ webClientId, iosClientId });
    if (GoogleSignin.hasPreviousSignIn()) await GoogleSignin.signOut();
}
