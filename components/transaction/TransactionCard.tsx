import { Card } from "@/components/ui/GlassCard";
import {
    Categories,
    CategoryKey,
    Colors,
    Shape,
    Spacing,
    Typography,
} from "@/constants/theme";
import { useCategoryStore } from "@/store/category-store";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

// Avatar color palette for participants
const avatarColorPalette = [
  Colors.primary.main,
  Colors.secondary.main,
  Colors.tertiary.main,
  "#F97316", // Orange
  "#10B981", // Green
  "#3B82F6", // Blue
];

function getColorFromName(name: string): string {
  const charCode = name.charCodeAt(0) || 0;
  return avatarColorPalette[charCode % avatarColorPalette.length];
}

interface Participant {
  uid: string;
  displayName: string;
  amount: number;
  avatarColor?: string;
}

interface TransactionCardProps {
  title: string;
  amount: number;
  category: CategoryKey | string;
  date: Date;
  isExpense: boolean;
  note?: string | null;
  participants?: Participant[];
  formatCurrency: (n: number) => string;
}

export function TransactionCard({
  title,
  amount,
  category,
  date,
  isExpense,
  note,
  participants = [],
  formatCurrency,
}: TransactionCardProps) {
  const { getCategoryById } = useCategoryStore();

  // Get category info (built-in or custom)
  const isCustomCategory =
    typeof category === "string" && category.startsWith("custom_");
  const customCat = isCustomCategory ? getCategoryById(category) : null;
  const builtInCat = !isCustomCategory
    ? Categories[category as CategoryKey]
    : null;

  // Prefer Ionicons over emoji
  const ionIconName = customCat?.icon || builtInCat?.ionIcon || null;
  const categoryColor =
    customCat?.color || builtInCat?.color || Colors.text.muted;
  const categoryLabel = customCat?.name || builtInCat?.label || "Other";

  // Get time string
  const timeString = new Date(date).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  // People involved (max 2 shown, then +n for remaining)
  const hasParticipants = participants.length > 0;
  const maxVisible = participants.length > 2 ? 2 : participants.length;
  const visibleParticipants = participants.slice(0, maxVisible);
  const extraCount = participants.length - maxVisible;

  return (
    <Card variant="filled" style={styles.card}>
      <View style={styles.cardContent}>
        {/* Left: Icon */}
        <View
          style={[
            styles.iconContainer,
            { backgroundColor: categoryColor + "20" },
          ]}
        >
          {ionIconName ? (
            <Ionicons
              name={ionIconName as any}
              size={22}
              color={categoryColor}
            />
          ) : (
            <Ionicons name="receipt-outline" size={22} color={categoryColor} />
          )}
        </View>

        {/* Middle: Info */}
        <View style={styles.infoSection}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <View style={styles.subtitleRow}>
            <Text style={styles.category}>{categoryLabel}</Text>
            <Text style={styles.timeDot}>•</Text>
            <Text style={styles.time}>{timeString}</Text>
          </View>
        </View>

        {/* Right: Amount with meta icons */}
        <View style={styles.rightSection}>
          <View style={styles.amountRow}>
            {/* Participant Avatars */}
            {hasParticipants && (
              <>
                <View style={styles.participantsRow}>
                  {visibleParticipants.map((p, index) => {
                    const bgColor =
                      p.avatarColor || getColorFromName(p.displayName);
                    return (
                      <View
                        key={p.uid}
                        style={[
                          styles.participantAvatar,
                          {
                            marginLeft: index > 0 ? -6 : 0,
                            zIndex: 10 - index,
                            backgroundColor: bgColor + "30",
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.participantInitial,
                            { color: bgColor },
                          ]}
                        >
                          {p.displayName?.charAt(0).toUpperCase() || "?"}
                        </Text>
                      </View>
                    );
                  })}
                  {extraCount > 0 && (
                    <View
                      style={[
                        styles.participantAvatar,
                        styles.extraCount,
                        { marginLeft: -6 },
                      ]}
                    >
                      <Text style={styles.extraCountText}>+{extraCount}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.pipeSeparator}>|</Text>
              </>
            )}

            {/* Note Icon */}
            {note && (
              <Ionicons
                name="document-text"
                size={18}
                color={Colors.text.secondary}
                style={styles.noteIcon}
              />
            )}

            {/* Amount */}
            <Text
              style={[
                styles.amount,
                { color: isExpense ? Colors.expense : Colors.income },
              ]}
            >
              {isExpense ? "▼" : "▲"} {formatCurrency(Math.abs(amount))}
            </Text>
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  cardContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: Shape.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  infoSection: {
    flex: 1,
    justifyContent: "center",
  },
  title: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    fontWeight: "600",
    marginBottom: 2,
  },
  subtitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  category: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  timeDot: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  time: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  participantsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  participantAvatar: {
    width: 39,
    height: 39,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: Colors.surface.container,
  },
  participantInitial: {
    ...Typography.labelSmall,
    fontWeight: "600",
    fontSize: 13,
  },
  extraCount: {
    backgroundColor: Colors.surface.containerHigh,
  },
  extraCountText: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    fontSize: 8,
  },
  pipeSeparator: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
    marginHorizontal: Spacing.xs,
    opacity: 0.5,
  },
  rightSection: {
    alignItems: "flex-end",
    justifyContent: "center",
  },
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  noteIcon: {
    marginRight: Spacing.xs,
  },
  amount: {
    ...Typography.titleMedium,
    fontWeight: "700",
  },
});
