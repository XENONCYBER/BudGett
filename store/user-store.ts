import { db } from '@/config/firebase';
import {
    deleteDoc,
    doc,
    getDoc,
    setDoc,
    updateDoc
} from 'firebase/firestore';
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

            // Check username availability
            const isAvailable = await get().checkUsernameAvailable(username);
            if (!isAvailable) {
                throw new Error('Username is already taken');
            }

            const newProfile: UserProfile = {
                uid: authUser.uid,
                username: username.toLowerCase(),
                displayName,
                email,
                avatarColor: getRandomAvatarColor(),
                createdAt: new Date(),
                stats: {
                    totalOwedToMe: 0,
                    totalIOwe: 0,
                },
            };

            // Create user document in Firestore
            await setDoc(doc(db, 'users', authUser.uid), {
                ...newProfile,
                createdAt: new Date().toISOString(),
            });

            // Also create a username lookup document for uniqueness
            await setDoc(doc(db, 'usernames', username.toLowerCase()), {
                uid: authUser.uid,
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

            // Handle username change with uniqueness check
            if (updates.username && updates.username !== currentProfile.username) {
                const newUsername = updates.username.toLowerCase();

                // Check if new username is available
                const isAvailable = await get().checkUsernameAvailable(newUsername);
                if (!isAvailable) {
                    set({ loading: false });
                    throw new Error('Username is already taken');
                }

                // Delete old username document
                await deleteDoc(doc(db, 'usernames', currentProfile.username.toLowerCase()));

                // Create new username document
                await setDoc(doc(db, 'usernames', newUsername), {
                    uid: currentProfile.uid,
                });

                // Ensure username is lowercase
                updates.username = newUsername;
            }

            // Update in Firestore
            await updateDoc(doc(db, 'users', currentProfile.uid), updates);

            set({
                profile: { ...currentProfile, ...updates },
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

    fetchProfile: async (uid: string) => {
        set({ loading: true, error: null });
        try {
            const userDoc = await getDoc(doc(db, 'users', uid));

            if (userDoc.exists()) {
                const data = userDoc.data();
                const profile: UserProfile = {
                    uid: data.uid,
                    username: data.username,
                    displayName: data.displayName,
                    email: data.email,
                    avatarUrl: data.avatarUrl,
                    avatarColor: data.avatarColor || getRandomAvatarColor(),
                    createdAt: new Date(data.createdAt),
                    stats: data.stats || { totalOwedToMe: 0, totalIOwe: 0 },
                };
                set({ profile, loading: false });
                return profile;
            } else {
                set({ profile: null, loading: false });
                return null;
            }
        } catch (error: any) {
            set({ error: error.message, loading: false });
            throw error;
        }
    },
}));
