import { CategoryKey } from '@/constants/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface Budget {
  id: string;
  name: string;
  amount: number;
  spent: number;
  period: 'weekly' | 'monthly' | 'yearly';
  category?: CategoryKey;
  startDate: Date;
  color: string;
  isActive: boolean;
}

export interface RecurringTransaction {
  id: string;
  title: string;
  amount: number;
  category: CategoryKey;
  frequency: 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly';
  nextDueDate: Date;
  accountId: string;
  type: 'expense' | 'income';
  isActive: boolean;
  lastProcessed?: Date;
}

export interface Goal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  deadline?: Date;
  color: string;
  icon: string;
  isCompleted: boolean;
}

interface BudgetState {
  budgets: Budget[];
  recurringTransactions: RecurringTransaction[];
  goals: Goal[];
  
  // Budget actions
  addBudget: (budget: Omit<Budget, 'id' | 'spent'>) => void;
  updateBudget: (id: string, updates: Partial<Budget>) => void;
  deleteBudget: (id: string) => void;
  updateBudgetSpent: (category: CategoryKey, amount: number) => void;
  
  // Recurring transaction actions
  addRecurring: (recurring: Omit<RecurringTransaction, 'id'>) => void;
  updateRecurring: (id: string, updates: Partial<RecurringTransaction>) => void;
  deleteRecurring: (id: string) => void;
  processRecurring: (id: string) => void;
  
  // Goal actions
  addGoal: (goal: Omit<Goal, 'id' | 'isCompleted'>) => void;
  updateGoal: (id: string, updates: Partial<Goal>) => void;
  deleteGoal: (id: string) => void;
  contributeToGoal: (id: string, amount: number) => void;
}

export const useBudgetStore = create<BudgetState>()(
  persist(
    (set, get) => ({
      budgets: [],
      recurringTransactions: [],
      goals: [],

      // Budget actions
      addBudget: (budget) => {
        const newBudget: Budget = {
          ...budget,
          id: Date.now().toString(),
          spent: 0,
        };
        set((state) => ({
          budgets: [...state.budgets, newBudget],
        }));
      },

      updateBudget: (id, updates) => {
        set((state) => ({
          budgets: state.budgets.map((b) =>
            b.id === id ? { ...b, ...updates } : b
          ),
        }));
      },

      deleteBudget: (id) => {
        set((state) => ({
          budgets: state.budgets.filter((b) => b.id !== id),
        }));
      },

      updateBudgetSpent: (category, amount) => {
        set((state) => ({
          budgets: state.budgets.map((b) => {
            if (b.category === category && b.isActive) {
              return { ...b, spent: b.spent + amount };
            }
            return b;
          }),
        }));
      },

      // Recurring transaction actions
      addRecurring: (recurring) => {
        const newRecurring: RecurringTransaction = {
          ...recurring,
          id: Date.now().toString(),
        };
        set((state) => ({
          recurringTransactions: [...state.recurringTransactions, newRecurring],
        }));
      },

      updateRecurring: (id, updates) => {
        set((state) => ({
          recurringTransactions: state.recurringTransactions.map((r) =>
            r.id === id ? { ...r, ...updates } : r
          ),
        }));
      },

      deleteRecurring: (id) => {
        set((state) => ({
          recurringTransactions: state.recurringTransactions.filter((r) => r.id !== id),
        }));
      },

      processRecurring: (id) => {
        const recurring = get().recurringTransactions.find((r) => r.id === id);
        if (!recurring) return;

        // Calculate next due date
        const nextDate = new Date(recurring.nextDueDate);
        switch (recurring.frequency) {
          case 'daily':
            nextDate.setDate(nextDate.getDate() + 1);
            break;
          case 'weekly':
            nextDate.setDate(nextDate.getDate() + 7);
            break;
          case 'biweekly':
            nextDate.setDate(nextDate.getDate() + 14);
            break;
          case 'monthly':
            nextDate.setMonth(nextDate.getMonth() + 1);
            break;
          case 'yearly':
            nextDate.setFullYear(nextDate.getFullYear() + 1);
            break;
        }

        set((state) => ({
          recurringTransactions: state.recurringTransactions.map((r) =>
            r.id === id
              ? { ...r, nextDueDate: nextDate, lastProcessed: new Date() }
              : r
          ),
        }));
      },

      // Goal actions
      addGoal: (goal) => {
        const newGoal: Goal = {
          ...goal,
          id: Date.now().toString(),
          isCompleted: false,
        };
        set((state) => ({
          goals: [...state.goals, newGoal],
        }));
      },

      updateGoal: (id, updates) => {
        set((state) => ({
          goals: state.goals.map((g) =>
            g.id === id ? { ...g, ...updates } : g
          ),
        }));
      },

      deleteGoal: (id) => {
        set((state) => ({
          goals: state.goals.filter((g) => g.id !== id),
        }));
      },

      contributeToGoal: (id, amount) => {
        set((state) => ({
          goals: state.goals.map((g) => {
            if (g.id === id) {
              const newAmount = g.currentAmount + amount;
              return {
                ...g,
                currentAmount: newAmount,
                isCompleted: newAmount >= g.targetAmount,
              };
            }
            return g;
          }),
        }));
      },
    }),
    {
      name: 'budget-storage',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
