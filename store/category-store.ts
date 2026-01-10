import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

// Available icons for custom categories (using Ionicons names)
export const CATEGORY_ICONS = [
  // Food & Drinks
  "restaurant",
  "fast-food",
  "cafe",
  "pizza",
  "beer",
  "wine",
  "ice-cream",
  // Shopping
  "cart",
  "bag",
  "pricetag",
  "gift",
  "shirt",
  // Transport
  "car",
  "bus",
  "train",
  "bicycle",
  "airplane",
  "boat",
  // Entertainment
  "film",
  "musical-notes",
  "game-controller",
  "headset",
  "tv",
  "ticket",
  // Health & Fitness
  "fitness",
  "medkit",
  "heart",
  "pulse",
  "bandage",
  // Home & Utilities
  "home",
  "bulb",
  "water",
  "flame",
  "wifi",
  "phone-portrait",
  // Work & Education
  "briefcase",
  "school",
  "library",
  "laptop",
  "document-text",
  // Finance
  "wallet",
  "card",
  "cash",
  "trending-up",
  "trending-down",
  // Other
  "ellipsis-horizontal",
  "star",
  "bookmark",
  "flag",
  "cube",
  "layers",
  "apps",
  "grid",
  "settings",
  "build",
  "construct",
  "hammer",
  "key",
  "lock-closed",
  "shield",
  "flash",
  "sunny",
  "moon",
  "cloud",
  "umbrella",
  "leaf",
  "flower",
  "paw",
  "globe",
  "map",
  "location",
  "navigate",
  "compass",
  "calendar",
  "time",
  "alarm",
  "stopwatch",
  "hourglass",
  "camera",
  "image",
  "images",
  "videocam",
  "mic",
  "megaphone",
  "chatbubble",
  "mail",
  "send",
  "attach",
  "link",
  "share",
  "people",
  "person",
  "body",
  "happy",
  "sad",
  "accessibility",
] as const;

export type CategoryIconName = (typeof CATEGORY_ICONS)[number];

// Available colors for categories
export const CATEGORY_COLORS = [
  "#FF0054", // Primary Pink
  "#FF9500", // Orange
  "#FBBF24", // Yellow
  "#4ADE80", // Green
  "#00D9FF", // Cyan
  "#3B82F6", // Blue
  "#8B5CF6", // Purple
  "#EC4899", // Pink
  "#EF4444", // Red
  "#14B8A6", // Teal
  "#F97316", // Deep Orange
  "#A855F7", // Violet
  "#6B7280", // Gray
  "#84CC16", // Lime
  "#06B6D4", // Light Cyan
];

export interface CustomCategory {
  id: string;
  name: string;
  icon: CategoryIconName;
  color: string;
  createdAt: Date;
}

interface CategoryState {
  customCategories: CustomCategory[];

  // Actions
  addCategory: (
    category: Omit<CustomCategory, "id" | "createdAt">
  ) => CustomCategory;
  updateCategory: (id: string, updates: Partial<CustomCategory>) => void;
  deleteCategory: (id: string) => void;
  getCategoryById: (id: string) => CustomCategory | undefined;
}

export const useCategoryStore = create<CategoryState>()(
  persist(
    (set, get) => ({
      customCategories: [],

      addCategory: (categoryData) => {
        const newCategory: CustomCategory = {
          ...categoryData,
          id: `custom_${Date.now()}`,
          createdAt: new Date(),
        };

        set((state) => ({
          customCategories: [...state.customCategories, newCategory],
        }));

        return newCategory;
      },

      updateCategory: (id, updates) => {
        set((state) => ({
          customCategories: state.customCategories.map((cat) =>
            cat.id === id ? { ...cat, ...updates } : cat
          ),
        }));
      },

      deleteCategory: (id) => {
        set((state) => ({
          customCategories: state.customCategories.filter(
            (cat) => cat.id !== id
          ),
        }));
      },

      getCategoryById: (id) => {
        return get().customCategories.find((cat) => cat.id === id);
      },
    }),
    {
      name: "budgett-categories",
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
