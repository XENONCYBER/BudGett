import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";

// Available icons for custom categories (using MaterialCommunityIcons names)
export const CATEGORY_ICONS = [
  // Food & Drinks
  "silverware-fork-knife",
  "food",
  "coffee",
  "pizza",
  "beer",
  "glass-wine",
  "ice-cream",
  // Shopping
  "cart",
  "shopping",
  "tag",
  "gift",
  "tshirt-crew",
  // Transport
  "car",
  "bus",
  "train",
  "bicycle",
  "airplane",
  "ferry",
  // Entertainment
  "filmstrip",
  "music-note",
  "gamepad-variant",
  "headphones",
  "television",
  "ticket",
  // Health & Fitness
  "dumbbell",
  "medical-bag",
  "heart",
  "heart-pulse",
  "bandage",
  // Home & Utilities
  "home",
  "lightbulb",
  "water",
  "fire",
  "wifi",
  "cellphone",
  // Work & Education
  "briefcase",
  "school",
  "library",
  "laptop",
  "file-document",
  // Finance
  "wallet",
  "credit-card",
  "cash",
  "trending-up",
  "trending-down",
  // Other
  "dots-horizontal",
  "star",
  "bookmark",
  "flag",
  "cube",
  "layers",
  "apps",
  "grid",
  "cog",
  "wrench",
  "hammer-wrench",
  "hammer",
  "key",
  "lock",
  "shield",
  "flash",
  "white-balance-sunny",
  "moon-waning-crescent",
  "cloud",
  "umbrella",
  "leaf",
  "flower",
  "paw",
  "earth",
  "map",
  "map-marker",
  "navigation",
  "compass",
  "calendar",
  "clock",
  "alarm",
  "timer",
  "timer-sand",
  "camera",
  "image",
  "image-multiple",
  "video",
  "microphone",
  "bullhorn",
  "chat",
  "email",
  "send",
  "paperclip",
  "link",
  "share-variant",
  "account-group",
  "account",
  "human",
  "emoticon-happy",
  "emoticon-sad",
  "human-wheelchair",
] as const;

export type CategoryIconName = (typeof CATEGORY_ICONS)[number];

// Available colors for categories — pastel tone-80 set, harmonious with the
// M3 Expressive dark theme (see Colors.categoryColors in constants/theme.ts)
export const CATEGORY_COLORS = [
  "#D0BCFF", // Lavender
  "#FFB68F", // Peach
  "#E7C449", // Gold
  "#A6D48E", // Green
  "#8FCDE6", // Sky
  "#A9C7FF", // Blue
  "#DFB8E8", // Lilac
  "#F5B7CE", // Pink
  "#FFB4AB", // Coral
  "#8CD5C3", // Mint
  "#CBDD87", // Lime
  "#EADDFF", // Pale Lavender
  "#938F99", // Gray
  "#E2F3A2", // Pale Lime
  "#FFDBC8", // Pale Peach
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
