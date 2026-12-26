import { db } from '@/config/firebase';
import { doc, getDoc, runTransaction } from 'firebase/firestore';
import { create } from 'zustand';
import { useAuthStore } from './auth-store';

// Avatar color palette for new users
const AVATAR_COLORS = [
    '#FF0054', // Pink
    '#00D9FF', // Cyan
    '#FF9500', // Orange
    '#4ADE80', // Green
    '#8B5CF6', // Purple
    '#F97316', // Deep Orange
    '#3B82F6', // Blue
    '#EC4899', // Magenta
    '#10B981', // Emerald
    '#F59E0B', // Amber
];

export const getRandomAvatarColor = (): string => {
    return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
};

export interface UserProfile {
    uid: string;
    username: string;
    displayName: string;
    email: string;
    avatarUrl?: string;
    avatarColor?: string; // Random color assigned on profile creation
    createdAt: Date;
    stats: {
        totalOwedToMe: number;
        totalIOwe: number;
    };
}

interface UserState {
    profile: UserProfile | null;
    loading: boolean;
    error: string | null;

    // Actions
    setProfile: (profile: UserProfile | null) => void;
    setLoading: (loading: boolean) => void;

    // Operations
    createProfile: (data: {
        username: string;
        displayName: string;
        email: string;
    }) => Promise<void>;
    updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
    checkUsernameAvailable: (username: string) => Promise<boolean>;
    fetchProfile: (uid: string) => Promise<UserProfile | null>;
}

const pendingProfiles = new Map<string, Promise<UserProfile | null>>();

export const useUserStore = create<UserState>((set, get) => ({
    profile: null,
    loading: false,
    error: null,

    setProfile: (profile) => set({ profile }),
    setLoading: (loading) => set({ loading }),

    createProfile: async ({ username, displayName, email }) => {
        set({ loading: true, error: null });
        try {
            const authUser = useAuthStore.getState().user;
            if (!authUser) throw new Error('No authenticated user');

            const normalized = username.trim().toLowerCase();
            const newProfile: UserProfile = {
                uid: authUser.uid, username: normalized, displayName, email,
                avatarColor: getRandomAvatarColor(), createdAt: new Date(),
                stats: { totalOwedToMe: 0, totalIOwe: 0 },
            };
            await runTransaction(db, async tx => {
                const nameRef = doc(db, 'usernames', normalized);
                const profileRef = doc(db, 'users', authUser.uid);
                const [name, profile] = await Promise.all([tx.get(nameRef), tx.get(profileRef)]);
                if (name.exists() && name.data().uid !== authUser.uid) throw new Error('Username is already taken');
                if (profile.exists()) throw new Error('Profile already exists');
                tx.set(profileRef, { ...newProfile, createdAt: newProfile.createdAt.toISOString() });
                tx.set(nameRef, { uid: authUser.uid });
            });

            set({ profile: newProfile, loading: false });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    updateProfile: async (updates) => {
        set({ loading: true, error: null });
        try {
            const currentProfile = get().profile;
            if (!currentProfile) throw new Error('No profile to update');

            const next = { ...updates };
            const newUsername = next.username?.trim().toLowerCase();
            if (newUsername) next.username = newUsername;
            await runTransaction(db, async tx => {
                const profileRef = doc(db, 'users', currentProfile.uid);
                const profile = await tx.get(profileRef);
                if (!profile.exists()) throw new Error('Profile no longer exists');
                const oldUsername = profile.data().username as string;
                if (newUsername && newUsername !== oldUsername) {
                    const newRef = doc(db, 'usernames', newUsername);
                    const oldRef = doc(db, 'usernames', oldUsername);
                    const [target, previous] = await Promise.all([tx.get(newRef), tx.get(oldRef)]);
                    if (target.exists() && target.data().uid !== currentProfile.uid) throw new Error('Username is already taken');
                    if (previous.exists() && previous.data().uid === currentProfile.uid) tx.delete(oldRef);
                    tx.set(newRef, { uid: currentProfile.uid });
                }
                tx.update(profileRef, next);
            });

            set({
                profile: { ...currentProfile, ...next },
                loading: false,
            });
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },

    checkUsernameAvailable: async (username: string) => {
        try {
            const usernameDoc = await getDoc(doc(db, 'usernames', username.toLowerCase()));
            return !usernameDoc.exists();
        } catch (error) {
            console.error('Error checking username:', error);
            return false;
        }
    },

    fetchProfile: (uid) => {
        const pending = pendingProfiles.get(uid);
        if (pending) return pending;
        set({ loading: true, error: null });
        const task = (async () => {
            try {
                const userDoc = await getDoc(doc(db, 'users', uid));
                if (!userDoc.exists()) {
                    if (useAuthStore.getState().user?.uid === uid) set({ profile: null, loading: false });
                    return null;
                }
                const data = userDoc.data();
                const profile: UserProfile = {
                    uid: data.uid, username: data.username, displayName: data.displayName,
                    email: data.email, avatarUrl: data.avatarUrl,
                    avatarColor: data.avatarColor || getRandomAvatarColor(),
                    createdAt: new Date(data.createdAt),
                    stats: data.stats || { totalOwedToMe: 0, totalIOwe: 0 },
                };
                if (useAuthStore.getState().user?.uid === uid) set({ profile, loading: false });
                return profile;
            } catch (error: any) {
                if (useAuthStore.getState().user?.uid === uid) set({ error: error.message, loading: false });
                throw error;
            } finally {
                pendingProfiles.delete(uid);
            }
        })();
        pendingProfiles.set(uid, task);
        return task;
    },
}));
