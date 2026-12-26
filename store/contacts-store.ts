import { db } from "@/config/firebase";
import {
    addDoc,
    collection,
    doc,
    onSnapshot,
    query,
    updateDoc,
    where,
} from "firebase/firestore";
import { create } from "zustand";
import { useAuthStore } from "./auth-store";
import { changeContactEntries, createContactEntry, deleteContactWithHistory, linkedContactEntryIds, settleContact } from "./contact-ledger";

// Contact = offline person (not an app user)
export interface Contact {
    id: string;
    name: string;
    phone?: string;
    email?: string;
    avatarColor: string;
    balance: number; // positive = they owe you, negative = you owe them
    createdAt: Date;
    updatedAt: Date;
}

// Transaction with a contact
export interface ContactTransaction {
    id: string;
    contactId: string;
    type: "gave" | "received"; // explicit type for display
    amount: number; // always positive, type determines direction
    description: string;
    note?: string;
    date: Date;
    settled: boolean;
    linkedTransactionId?: string; // Link to main transaction if created via tagging
}

interface ContactsState {
    contacts: Contact[];
    transactions: ContactTransaction[];
    loading: boolean;

    // Contact actions
    addContact: (contact: Omit<Contact, "id" | "createdAt" | "updatedAt">) => Promise<string>;
    updateContact: (id: string, data: Partial<Contact>) => Promise<void>;
    deleteContact: (id: string) => Promise<void>;

    // Transaction actions
    addTransaction: (
        contactId: string,
        data: { type: "gave" | "received"; amount: number; description?: string; note?: string; linkedTransactionId?: string }
    ) => Promise<string>;
    updateTransaction: (
        transactionId: string,
        data: { type?: "gave" | "received"; amount?: number; description?: string; note?: string }
    ) => Promise<void>;
    deleteTransaction: (transactionId: string) => Promise<void>;
    deleteMultipleTransactions: (transactionIds: string[]) => Promise<void>;
    deleteByLinkedTransactionId: (linkedTransactionId: string) => Promise<void>;
    markTransactionSettled: (transactionId: string, settled: boolean) => Promise<void>;
    markMultipleSettled: (transactionIds: string[], settled: boolean) => Promise<void>;
    settleUp: (contactId: string, amount?: number) => Promise<void>;

    // Firebase
    subscribeToContacts: (userId: string) => () => void;
    subscribeToTransactions: (userId: string, contactId: string) => () => void;
}

// Generate random avatar color
const AVATAR_COLORS = [
    "#FF6B6B", "#4ECDC4", "#45B7D1", "#96CEB4", "#FFEAA7",
    "#DDA0DD", "#98D8C8", "#F7DC6F", "#BB8FCE", "#85C1E9",
];

const getRandomColor = () =>
    AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

export const useContactsStore = create<ContactsState>((set, get) => ({
    contacts: [],
    transactions: [],
    loading: false,

    addContact: async (contactData) => {
        const user = useAuthStore.getState().user;
        if (!user) throw new Error("Not authenticated");

        // Filter out undefined values (Firestore doesn't accept undefined)
        const cleanData: Record<string, any> = {};
        Object.entries(contactData).forEach(([key, value]) => {
            if (value !== undefined) {
                cleanData[key] = value;
            }
        });

        const newContact = {
            ...cleanData,
            avatarColor: contactData.avatarColor || getRandomColor(),
            balance: contactData.balance || 0,
            userId: user.uid,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };

        const docRef = await addDoc(collection(db, "contacts"), newContact);
        return docRef.id;
    },

    updateContact: async (id, data) => {
        await updateDoc(doc(db, "contacts", id), {
            ...data,
            updatedAt: new Date().toISOString(),
        });
    },

    deleteContact: async (id) => {
        const user = useAuthStore.getState().user;
        if (!user) throw new Error("Not authenticated");
        await deleteContactWithHistory(user.uid, id);
    },

    addTransaction: async (contactId, data) => {
        const user = useAuthStore.getState().user;
        if (!user) throw new Error("Not authenticated");
        return createContactEntry(user.uid, contactId, data);
    },

    updateTransaction: async (id, data) => {
        const user = useAuthStore.getState().user;
        if (!user) throw new Error("Not authenticated");
        await changeContactEntries(user.uid, [id], { kind: "edit", data });
    },

    deleteTransaction: async (id) => {
        const user = useAuthStore.getState().user;
        if (!user) throw new Error("Not authenticated");
        await changeContactEntries(user.uid, [id], { kind: "delete" });
    },

    deleteMultipleTransactions: async (ids) => {
        const user = useAuthStore.getState().user;
        if (!user) throw new Error("Not authenticated");
        await changeContactEntries(user.uid, ids, { kind: "delete" });
    },

    deleteByLinkedTransactionId: async (id) => {
        const user = useAuthStore.getState().user;
        if (!user) throw new Error("Not authenticated");
        const ids = await linkedContactEntryIds(user.uid, id);
        await changeContactEntries(user.uid, ids, { kind: "delete" });
    },

    markTransactionSettled: async (id, settled) => {
        const user = useAuthStore.getState().user;
        if (!user) throw new Error("Not authenticated");
        await changeContactEntries(user.uid, [id], { kind: "settled", settled });
    },

    markMultipleSettled: async (ids, settled) => {
        const user = useAuthStore.getState().user;
        if (!user) throw new Error("Not authenticated");
        await changeContactEntries(user.uid, ids, { kind: "settled", settled });
    },

    settleUp: async (contactId, amount) => {
        const user = useAuthStore.getState().user;
        if (!user) throw new Error("Not authenticated");
        await settleContact(user.uid, contactId, amount);
    },

    subscribeToContacts: (userId: string) => {
        const q = query(
            collection(db, "contacts"),
            where("userId", "==", userId)
        );

        return onSnapshot(q, (snapshot) => {
            const contacts: Contact[] = snapshot.docs.map((doc) => ({
                id: doc.id,
                name: doc.data().name,
                phone: doc.data().phone,
                email: doc.data().email,
                avatarColor: doc.data().avatarColor,
                balance: doc.data().balance || 0,
                createdAt: new Date(doc.data().createdAt),
                updatedAt: new Date(doc.data().updatedAt),
            }));
            set({ contacts });
        }, (error) => {
            console.error("Contacts subscription error:", error);
        });
    },

    subscribeToTransactions: (userId: string, contactId: string) => {
        const q = query(
            collection(db, "contactTransactions"),
            where("userId", "==", userId),
            where("contactId", "==", contactId)
        );

        set({ transactions: [] });
        return onSnapshot(q, (snapshot) => {
            const transactions: ContactTransaction[] = snapshot.docs.map((doc) => ({
                id: doc.id,
                contactId: doc.data().contactId,
                type: doc.data().type || (doc.data().amount >= 0 ? "gave" : "received"),
                amount: Math.abs(doc.data().amount),
                description: doc.data().description || "",
                note: doc.data().note || "",
                date: new Date(doc.data().date),
                settled: doc.data().settled || false,
                linkedTransactionId: doc.data().linkedTransactionId || undefined,
            }));
            set({ transactions });
        }, (error) => {
            console.error("Contact transactions subscription error:", error);
        });
    },
}));
