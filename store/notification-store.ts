import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type NotificationStatus = 'pending' | 'approved' | 'expired';

export interface Notification {
  id: string;
  type: 'transaction' | 'settlement' | 'friend_request' | 'reminder' | 'system';
  title: string;
  message: string;
  data?: Record<string, any>;
  read: boolean;
  createdAt: Date;
  // New fields for approval system
  status: NotificationStatus;
  expiresAt: Date; // 15 days from creation
  hidden: boolean; // For archived notifications
  relatedTransactionId?: string; // Link to shared transaction
  fromUid?: string; // Who created this notification
  ownerUid?: string; // Sign-in account that owns this local inbox event
}

export function isInboxEventForUser(item: Notification, uid?: string) {
  return !!uid && !item.hidden && (item.ownerUid ?? item.fromUid) === uid;
}

interface NotificationState {
  notifications: Notification[];
  unreadCount: number;

  // Actions
  addNotification: (notification: Omit<Notification, 'id' | 'read' | 'createdAt' | 'status' | 'expiresAt' | 'hidden'>) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  removeNotification: (id: string) => void;
  clearAll: () => void;

  // New approval actions
  approveNotification: (id: string) => void;
  archiveExpired: () => void;
  getActiveNotifications: () => Notification[];
  getHiddenNotifications: () => Notification[];
}

const EXPIRY_DAYS = 15;
let notificationSequence = 0;

export const useNotificationStore = create<NotificationState>()(
  persist(
    (set, get) => ({
      notifications: [],
      unreadCount: 0,

      addNotification: (notification) => {
        const now = new Date();
        const expiresAt = new Date(now.getTime() + EXPIRY_DAYS * 24 * 60 * 60 * 1000);

        const newNotification: Notification = {
          ...notification,
          id: `${now.getTime()}-${notificationSequence++}`,
          read: false,
          createdAt: now,
          status: 'pending',
          expiresAt,
          hidden: false,
        };

        set((state) => ({
          notifications: [newNotification, ...state.notifications],
          unreadCount: state.unreadCount + 1,
        }));
      },

      markAsRead: (id) => {
        set((state) => {
          const notification = state.notifications.find((n) => n.id === id);
          if (notification && !notification.read) {
            return {
              notifications: state.notifications.map((n) =>
                n.id === id ? { ...n, read: true } : n
              ),
              unreadCount: Math.max(0, state.unreadCount - 1),
            };
          }
          return state;
        });
      },

      markAllAsRead: () => {
        set((state) => ({
          notifications: state.notifications.map((n) => ({ ...n, read: true })),
          unreadCount: 0,
        }));
      },

      removeNotification: (id) => {
        set((state) => {
          const notification = state.notifications.find((n) => n.id === id);
          return {
            notifications: state.notifications.filter((n) => n.id !== id),
            unreadCount: notification && !notification.read
              ? Math.max(0, state.unreadCount - 1)
              : state.unreadCount,
          };
        });
      },

      clearAll: () => {
        set({ notifications: [], unreadCount: 0 });
      },

      // Approve a transaction notification
      approveNotification: (id) => {
        set((state) => ({
          notifications: state.notifications.map((n) =>
            n.id === id ? { ...n, status: 'approved' as NotificationStatus, read: true } : n
          ),
          unreadCount: state.notifications.find((n) => n.id === id && !n.read)
            ? Math.max(0, state.unreadCount - 1)
            : state.unreadCount,
        }));
      },



      // Archive notifications older than 15 days
      archiveExpired: () => {
        const now = new Date();
        set((state) => ({
          notifications: state.notifications.map((n) => {
            // Check if expired and pending
            if (n.status === 'pending' && new Date(n.expiresAt) < now) {
              // Auto-approve expired pending notifications
              return { ...n, status: 'approved' as NotificationStatus, hidden: true, read: true };
            }
            // Hide already processed notifications older than 15 days
            if (n.status !== 'pending' && new Date(n.expiresAt) < now) {
              return { ...n, hidden: true };
            }
            return n;
          }),
          unreadCount: state.notifications.filter(
            (n) => !n.read && !(n.status === 'pending' && new Date(n.expiresAt) < now)
          ).length,
        }));
      },

      // Get active (non-hidden) notifications
      getActiveNotifications: () => {
        return get().notifications.filter((n) => !n.hidden);
      },

      // Get hidden/archived notifications
      getHiddenNotifications: () => {
        return get().notifications.filter((n) => n.hidden);
      },
    }),
    {
      name: 'notification-storage',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
