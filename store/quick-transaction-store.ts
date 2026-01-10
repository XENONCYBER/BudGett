import { CategoryKey } from "@/constants/theme";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface QuickTransaction {
  id: string;
  title: string;
  amount: number;
  category: CategoryKey | string; // Can be built-in or custom category
  accountId: string | null;
  type: "expense" | "income";
  note?: string;
  createdAt: Date;
  usageCount: number; // Track how often it's used
  lastUsed?: Date;
}

interface QuickTransactionState {
  quickTransactions: QuickTransaction[];

  // Actions
  addQuickTransaction: (
    data: Omit<QuickTransaction, "id" | "createdAt" | "usageCount">
  ) => QuickTransaction;
  updateQuickTransaction: (
    id: string,
    updates: Partial<QuickTransaction>
  ) => void;
  deleteQuickTransaction: (id: string) => void;
  recordUsage: (id: string) => void;
  getTopUsed: (limit?: number) => QuickTransaction[];
}

export const useQuickTransactionStore = create<QuickTransactionState>()(
  persist(
    (set, get) => ({
      quickTransactions: [],

      addQuickTransaction: (data) => {
        const newTransaction: QuickTransaction = {
          ...data,
          id: `quick_${Date.now()}`,
          createdAt: new Date(),
          usageCount: 0,
        };

        set((state) => ({
          quickTransactions: [...state.quickTransactions, newTransaction],
        }));

        return newTransaction;
      },

      updateQuickTransaction: (id, updates) => {
        set((state) => ({
          quickTransactions: state.quickTransactions.map((t) =>
            t.id === id ? { ...t, ...updates } : t
          ),
        }));
      },

      deleteQuickTransaction: (id) => {
        set((state) => ({
          quickTransactions: state.quickTransactions.filter((t) => t.id !== id),
        }));
      },

      recordUsage: (id) => {
        set((state) => ({
          quickTransactions: state.quickTransactions.map((t) =>
            t.id === id
              ? { ...t, usageCount: t.usageCount + 1, lastUsed: new Date() }
              : t
          ),
        }));
      },

      getTopUsed: (limit = 5) => {
        return [...get().quickTransactions]
          .sort((a, b) => b.usageCount - a.usageCount)
          .slice(0, limit);
      },
    }),
    {
      name: "budgett-quick-transactions",
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
