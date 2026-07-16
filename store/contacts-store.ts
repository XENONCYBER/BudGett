import { db } from "@/config/firebase";
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    increment,
    onSnapshot,
    query,
    updateDoc,
    where,
    writeBatch,
} from "firebase/firestore";
import { create } from "zustand";
import { useAuthStore } from "./auth-store";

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
    subscribeToTransactions: (userId: string) => () => void;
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
        // Delete contact + all its transactions in one atomic batch
        const { transactions } = get();
        const batch = writeBatch(db);
        transactions
            .filter((t) => t.contactId === id)
            .forEach((tx) => batch.delete(doc(db, "contactTransactions", tx.id)));
        batch.delete(doc(db, "contacts", id));
        await batch.commit();
    },

    addTransaction: async (contactId, data) => {
        const user = useAuthStore.getState().user;
        if (!user) throw new Error("Not authenticated");

        // Calculate balance change based on type:
        // "gave" = you gave money, they owe you = positive balance
        // "received" = you received money, you owe them = negative balance
        const balanceChange = data.type === "gave" ? data.amount : -data.amount;

        // Add transaction - store absolute amount and type separately
        const docRef = await addDoc(collection(db, "contactTransactions"), {
            contactId,
            type: data.type,
            amount: data.amount, // always positive
            description: data.description || "",
            note: data.note || "",
            userId: user.uid,
            date: new Date().toISOString(),
            settled: false,
            ...(data.linkedTransactionId && { linkedTransactionId: data.linkedTransactionId }),
        });

        // Update contact balance atomically (avoids stale-state races)
        await updateDoc(doc(db, "contacts", contactId), {
            balance: increment(balanceChange),
            updatedAt: new Date().toISOString(),
        });

        return docRef.id;
    },

    updateTransaction: async (transactionId, data) => {
        const { transactions } = get();
        const tx = transactions.find((t) => t.id === transactionId);
        if (!tx) throw new Error("Transaction not found");

        const newType = data.type ?? tx.type;
        const newAmount = data.amount ?? tx.amount;

        // Adjust the contact balance for the delta (only unsettled entries count)
        const batch = writeBatch(db);
        if (!tx.settled) {
            const oldValue = tx.type === "gave" ? tx.amount : -tx.amount;
            const newValue = newType === "gave" ? newAmount : -newAmount;
            const delta = newValue - oldValue;
            if (delta !== 0) {
                batch.update(doc(db, "contacts", tx.contactId), {
                    balance: increment(delta),
                    updatedAt: new Date().toISOString(),
                });
            }
        }

        const updates: Record<string, any> = {};
        if (data.type !== undefined) updates.type = data.type;
        if (data.amount !== undefined) updates.amount = data.amount;
        if (data.description !== undefined) updates.description = data.description;
        if (data.note !== undefined) updates.note = data.note;
        batch.update(doc(db, "contactTransactions", transactionId), updates);
        await batch.commit();
    },

    deleteTransaction: async (transactionId) => {
        const { transactions } = get();
        const tx = transactions.find((t) => t.id === transactionId);

        if (tx && !tx.settled) {
            // Reverse the balance effect before deleting
            const txBalanceValue = tx.type === "gave" ? tx.amount : -tx.amount;
            await updateDoc(doc(db, "contacts", tx.contactId), {
                balance: increment(-txBalanceValue),
                updatedAt: new Date().toISOString(),
            });
        }

        await deleteDoc(doc(db, "contactTransactions", transactionId));
    },

    deleteMultipleTransactions: async (transactionIds) => {
        const { transactions } = get();
        const txsToDelete = transactions.filter((t) => transactionIds.includes(t.id));

        // Group by contactId and calculate balance adjustments for unsettled transactions
        const balanceAdjustments: Record<string, number> = {};

        for (const tx of txsToDelete) {
            if (!tx.settled) {
                const txBalanceValue = tx.type === "gave" ? tx.amount : -tx.amount;
                balanceAdjustments[tx.contactId] =
                    (balanceAdjustments[tx.contactId] || 0) - txBalanceValue;
            }
        }

        // Single atomic batch: deletes + balance adjustments
        const batch = writeBatch(db);
        transactionIds.forEach((id) => batch.delete(doc(db, "contactTransactions", id)));
        for (const [contactId, adjustment] of Object.entries(balanceAdjustments)) {
            batch.update(doc(db, "contacts", contactId), {
                balance: increment(adjustment),
                updatedAt: new Date().toISOString(),
            });
        }
        await batch.commit();
    },

    deleteByLinkedTransactionId: async (linkedTransactionId) => {
        const { transactions } = get();
        // Find all contact transactions linked to this main transaction
        const linkedTxs = transactions.filter((t) => t.linkedTransactionId === linkedTransactionId);

        if (linkedTxs.length === 0) return;

        // Calculate balance adjustments for unsettled linked transactions
        const balanceAdjustments: Record<string, number> = {};

        for (const tx of linkedTxs) {
            if (!tx.settled) {
                const txBalanceValue = tx.type === "gave" ? tx.amount : -tx.amount;
                balanceAdjustments[tx.contactId] =
                    (balanceAdjustments[tx.contactId] || 0) - txBalanceValue;
            }
        }

        // Single atomic batch: deletes + balance adjustments
        const batch = writeBatch(db);
        linkedTxs.forEach((tx) => batch.delete(doc(db, "contactTransactions", tx.id)));
        for (const [contactId, adjustment] of Object.entries(balanceAdjustments)) {
            batch.update(doc(db, "contacts", contactId), {
                balance: increment(adjustment),
                updatedAt: new Date().toISOString(),
            });
        }
        await batch.commit();
    },

    markTransactionSettled: async (transactionId, settled) => {
        const { transactions } = get();
        const tx = transactions.find((t) => t.id === transactionId);

        const batch = writeBatch(db);
        if (tx) {
            // Settling reverses the balance effect; un-settling restores it
            const txBalanceValue = tx.type === "gave" ? tx.amount : -tx.amount;
            const adjustment = settled ? -txBalanceValue : txBalanceValue;
            batch.update(doc(db, "contacts", tx.contactId), {
                balance: increment(adjustment),
                updatedAt: new Date().toISOString(),
            });
        }
        batch.update(doc(db, "contactTransactions", transactionId), { settled });
        await batch.commit();
    },

    markMultipleSettled: async (transactionIds, settled) => {
        const { transactions } = get();

        // Get the transactions being updated
        const txsToUpdate = transactions.filter((t) => transactionIds.includes(t.id));

        // Group by contactId and calculate balance adjustments
        const balanceAdjustments: Record<string, number> = {};

        for (const tx of txsToUpdate) {
            // gave = positive balance (they owe you), received = negative (you owe them).
            // Settling reverses the effect; un-settling restores it.
            const txBalanceValue = tx.type === "gave" ? tx.amount : -tx.amount;
            const adjustment = settled ? -txBalanceValue : txBalanceValue;
            balanceAdjustments[tx.contactId] =
                (balanceAdjustments[tx.contactId] || 0) + adjustment;
        }

        // Single atomic batch: settled flags + balance adjustments
        const batch = writeBatch(db);
        transactionIds.forEach((id) =>
            batch.update(doc(db, "contactTransactions", id), { settled })
        );
        for (const [contactId, adjustment] of Object.entries(balanceAdjustments)) {
            batch.update(doc(db, "contacts", contactId), {
                balance: increment(adjustment),
                updatedAt: new Date().toISOString(),
            });
        }
        await batch.commit();
    },

    settleUp: async (contactId, amount) => {
        const contact = get().contacts.find((c) => c.id === contactId);
        if (!contact) throw new Error("Contact not found");

        const user = useAuthStore.getState().user;
        if (!user) throw new Error("Not authenticated");

        // Amount to settle (default: full balance)
        const settleAmount = amount ?? Math.abs(contact.balance);
        const adjustedAmount = contact.balance > 0 ? -settleAmount : settleAmount;

        // Add settlement transaction - keep schema consistent with addTransaction:
        // positive amount + explicit type
        await addDoc(collection(db, "contactTransactions"), {
            contactId,
            type: adjustedAmount >= 0 ? "gave" : "received",
            amount: Math.abs(adjustedAmount),
            description: "Settlement",
            userId: user.uid,
            date: new Date().toISOString(),
            settled: true,
        });

        // Update contact balance atomically
        await updateDoc(doc(db, "contacts", contactId), {
            balance: increment(adjustedAmount),
            updatedAt: new Date().toISOString(),
        });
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

    subscribeToTransactions: (userId: string) => {
        const q = query(
            collection(db, "contactTransactions"),
            where("userId", "==", userId)
        );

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
