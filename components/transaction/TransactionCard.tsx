import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import {
    Categories,
    CategoryKey,
    foregroundOnTint,
    Group,
    GroupPosition,
    Shape,
    Spacing,
    Typography,
    groupedCorners,
} from "@/constants/theme";
import { useCategoryStore } from "@/store/category-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import React from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";

// Pastel avatar palette (matches the theme's tone-80 set)
const avatarColorPalette = [
  "#D0BCFF",
  "#CBDD87",
  "#FFB68F",
  "#8FCDE6", // Sky
  "#A6D48E", // Green
  "#F5B7CE", // Pink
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
  context?: string;
  participants?: Participant[];
  formatCurrency: (n: number) => string;
  /** M3E connected-group position — cards on the same date share seams */
  groupPosition?: GroupPosition;
}

// Memoized: rendered per-row in transaction lists
export const TransactionCard = React.memo(function TransactionCard({
  title,
  amount,
  category,
  date,
  isExpense,
  note,
  context,
  participants = [],
  formatCurrency,
  groupPosition = "single",
}: TransactionCardProps) {
  const Colors = useColors();
  const styles = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.3;
  const getCategoryById = useCategoryStore((s) => s.getCategoryById);

  // Get category info (built-in or custom)
  const isCustomCategory =
    typeof category === "string" && category.startsWith("custom_");
  const customCat = isCustomCategory ? getCategoryById(category) : null;
  const builtInCat = !isCustomCategory
    ? Categories[category as CategoryKey]
    : null;

  const ionIconName = customCat?.icon || builtInCat?.ionIcon || null;
  const categoryColor =
    customCat?.color || builtInCat?.color || Colors.text.muted;

  const timeString = new Date(date).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  const displayAmount = formatCurrency(Math.abs(amount));

  // People involved (max 3 shown, then +n for remaining)
  const hasParticipants = participants.length > 0;
  const maxVisible = participants.length > 3 ? 3 : participants.length;
  const visibleParticipants = participants.slice(0, maxVisible);
  const extraCount = participants.length - maxVisible;

  return (
    <View style={[styles.card, groupedCorners(groupPosition)]}>
      <View style={styles.cardContent}>
        {/* Left: Icon */}
        <CategoryIcon
          name={ionIconName || "dots-hexagon"}
          color={categoryColor}
          size={22}
          contained
          style={styles.iconContainer}
        />

        <View style={[styles.columns, stacked && styles.stacked]}>
          <View style={[styles.infoSection, !stacked && styles.grow]}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{title}</Text>
              {context ? <Text style={styles.context} numberOfLines={1}>{context}</Text> : null}
            </View>
            <View style={styles.subtitleRow}>
              <Text style={styles.time}>{timeString}</Text>
              {/* Split participants — subtle avatar stack in the meta row */}
              {hasParticipants && (
                <View style={styles.participantsRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  {visibleParticipants.map((p, index) => {
                    const bgColor =
                      p.avatarColor || getColorFromName(p.displayName);
                    return (
                      <View
                        key={p.uid}
                        style={[
                          styles.participantAvatar,
                          {
                            marginLeft: index > 0 ? -8 : 0,
                            zIndex: 10 - index,
                            backgroundColor: bgColor,
                          },
                        ]}
                      >
                        <Text style={[styles.participantInitial, { color: foregroundOnTint(bgColor, Colors.text.primary) }]}>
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
                        { marginLeft: -8 },
                      ]}
                    >
                      <Text style={styles.extraCountText}>+{extraCount}</Text>
                    </View>
                  )}
                </View>
              )}
            </View>
          </View>

          <View style={[styles.rightSection, stacked && styles.stackedAmount]}>
            {note ? (
              <>
                <View style={styles.noteBadge}>
                  <MaterialCommunityIcons
                    name="note-edit-outline"
                    size={16}
                    color={Colors.text.secondary}
                  />
                </View>
              </>
            ) : null}
            <Text
              accessibilityLabel={`${isExpense ? "Expense" : "Income"}, ${displayAmount}`}
              style={[
                styles.amount,
                { color: isExpense ? Colors.expense : Colors.income },
              ]}
            >
              {displayAmount}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
});

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  card: {
    marginBottom: Group.gap,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.surface.container,
  },
  cardContent: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
  },
  columns: { flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm },
  stacked: { flexDirection: "column", flexWrap: "nowrap", alignItems: "stretch" },
  grow: { flexBasis: 104, flexGrow: 1, flexShrink: 1 },
  stackedAmount: { alignSelf: "flex-start", marginStart: 0 },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  infoSection: {
    minWidth: 0,
    gap: Spacing.sm,
    justifyContent: "center",
  },
  title: {
    ...Typography.titleMedium,
    fontSize: 18,
    color: Colors.text.primary,
    fontWeight: "700",
    flexShrink: 1,
  },
  subtitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: Spacing.xs,
  },
  titleRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: Spacing.sm },
  context: { ...Typography.labelSmall, color: Colors.text.secondary, maxWidth: "100%" },
  time: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  participantsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginLeft: 2,
  },
  participantAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: Colors.surface.container,
  },
  participantInitial: {
    fontSize: 10,
    fontWeight: "700",
  },
  extraCount: {
    backgroundColor: Colors.surface.containerHighest,
  },
  extraCountText: {
    fontSize: 9,
    fontWeight: "700",
    color: Colors.text.secondary,
  },
  rightSection: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "flex-end",
    maxWidth: "100%",
    flexShrink: 0,
    marginStart: "auto",
    columnGap: Spacing.md,
    rowGap: Spacing.xs,
  },
  noteBadge: {
    width: 28,
    height: 28,
    flexShrink: 0,
    borderRadius: Shape.xs,
    backgroundColor: Colors.surface.containerHighest,
    alignItems: "center",
    justifyContent: "center",
  },
  amount: {
    ...Typography.financialValue,
    fontSize: 19,
    lineHeight: 24,
    maxWidth: "100%",
    flexShrink: 0,
    textAlign: "right",
  },
}));
