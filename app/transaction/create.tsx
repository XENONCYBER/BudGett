import {
  SplitMode,
  SplitOptionModal,
} from "@/components/transaction/SplitOptionModal";
import { Avatar } from "@/components/ui/Avatar";
import { GradientButton } from "@/components/ui/Button";
import {
  Categories,
  CategoryKey,
  Colors,
  Shape,
  Spacing,
  Typography,
} from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { useSettingsStore } from "@/store/settings-store";
import { Participant, useTransactionStore } from "@/store/transaction-store";
import { useUserStore } from "@/store/user-store";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Local Type Definition if not exported
type TransactionType = "expense" | "income";

// Interface for suggestion
interface TransactionSuggestion {
  title: string;
  amount: number;
  category: CategoryKey;
  accountId: string;
  type: TransactionType;
  count: number; // How many times this was used
}

export default function CreateTransactionScreen() {
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [transactionType, setTransactionType] =
    useState<TransactionType>("expense");
  const [category, setCategory] = useState<CategoryKey>("other");
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null
  );
  const [showAccountPicker, setShowAccountPicker] = useState(false);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [selectedContacts, setSelectedContacts] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Split Logic
  const [splitType, setSplitType] = useState<SplitMode>("equal");
  const [splitAmounts, setSplitAmounts] = useState<Record<string, number>>({});
  const [showSplitModal, setShowSplitModal] = useState(false);

  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);

  const { friends } = useFriendsStore();
  const { contacts } = useContactsStore();
  const { addTransaction, transactions } = useTransactionStore();
  const { accounts } = useAccountStore();
  const { getCurrencySymbol, defaultAccountId } = useSettingsStore();
  const { user } = useAuthStore();
  const { profile } = useUserStore();

  const activeAccountId =
    selectedAccountId || defaultAccountId || accounts[0]?.id;
  const activeAccount = accounts.find((a) => a.id === activeAccountId);
  const selectedCategory = Categories[category];

  const totalAmount = parseFloat(amount) || 0;
  const symbol = getCurrencySymbol();

  // Calculate equal split (total / number of people including self)
  const totalPeople = selectedFriends.length + selectedContacts.length + 1;
  const equalSplit = totalAmount / totalPeople;

  // Generate suggestions based on past transactions
  const suggestions = useMemo<TransactionSuggestion[]>(() => {
    if (title.length < 2) return [];

    const searchTerm = title.toLowerCase();
    const suggestionMap = new Map<string, TransactionSuggestion>();

    // Group transactions by title and count occurrences
    transactions.forEach((t) => {
      const tTitle = t.title.toLowerCase();
      if (
        tTitle.includes(searchTerm) ||
        searchTerm.includes(tTitle.substring(0, 3))
      ) {
        const key = t.title.toLowerCase();
        const existing = suggestionMap.get(key);
        if (existing) {
          existing.count++;
          // Use the most recent values
          existing.amount = Math.abs(t.amount);
          existing.category = t.category;
          existing.accountId = t.accountId;
          existing.type = t.type;
        } else {
          suggestionMap.set(key, {
            title: t.title,
            amount: Math.abs(t.amount),
            category: t.category,
            accountId: t.accountId,
            type: t.type,
            count: 1,
          });
        }
      }
    });

    // Sort by frequency and return top 5
    return Array.from(suggestionMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [title, transactions]);

  // Apply suggestion to form
  const applySuggestion = (suggestion: TransactionSuggestion) => {
    setTitle(suggestion.title);
    setAmount(suggestion.amount.toString());
    setCategory(suggestion.category);
    setTransactionType(suggestion.type);
    if (accounts.find((a) => a.id === suggestion.accountId)) {
      setSelectedAccountId(suggestion.accountId);
    }
    setShowSuggestions(false);
  };

  // Handle title change
  const handleTitleChange = (text: string) => {
    setTitle(text);
    setShowSuggestions(text.length >= 2);
  };

  const toggleFriend = (uid: string) => {
    setSelectedFriends((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const toggleContact = (contactId: string) => {
    setSelectedContacts((prev) =>
      prev.includes(contactId)
        ? prev.filter((id) => id !== contactId)
        : [...prev, contactId]
    );
  };

  const handleCreate = async () => {
    if (!title.trim()) {
      Alert.alert("Error", "Please enter a title");
      return;
    }
    if (!amount || parseFloat(amount) <= 0) {
      Alert.alert("Error", "Please enter a valid amount");
      return;
    }
    if (!activeAccountId) {
      Alert.alert("Error", "Please select an account");
      return;
    }

    setLoading(true);

    try {
      let participants: Participant[] = [];

      // Calculate participants logic for friends
      if (transactionType === "expense" && selectedFriends.length > 0) {
        // We include friends in the participants list if they owe money
        participants = selectedFriends.map((uid) => {
          const friend = friends.find((f) => f.uid === uid);
          let myAmount = 0;

          if (splitType === "equal") {
            // Equal split: Total / (all people including self)
            myAmount = equalSplit;
          } else {
            // Custom split
            myAmount = splitAmounts[uid] || 0;
          }

          return {
            uid,
            displayName: friend?.displayName || "Unknown",
            username: friend?.username || "unknown",
            amount: myAmount,
            status: "active" as const,
          };
        });
      }

      // Handle contacts - create contact transactions for each selected contact
      if (transactionType === "expense" && selectedContacts.length > 0) {
        const { addTransaction: addContactTransaction } =
          useContactsStore.getState();

        for (const contactId of selectedContacts) {
          const contact = contacts.find((c) => c.id === contactId);
          if (contact) {
            let contactAmount = 0;

            if (splitType === "equal") {
              contactAmount = equalSplit;
            } else {
              contactAmount = splitAmounts[contactId] || 0;
            }

            // "gave" because you paid and they owe you their share
            await addContactTransaction(contactId, {
              type: "gave",
              amount: contactAmount,
              description: title.trim(),
              note: note.trim() || undefined,
            });
          }
        }
      }

      await addTransaction({
        title: title.trim(),
        amount: transactionType === "expense" ? -totalAmount : totalAmount,
        category,
        date: new Date(),
        createdBy: user?.uid || "unknown",
        createdByName: profile?.displayName || "You",
        participants,
        // @ts-ignore
        accountId: activeAccountId,
        type: transactionType,
        note: note.trim() || null,
      });

      setLoading(false);
      router.back();
    } catch (error: any) {
      setLoading(false);
      console.error(error);
      Alert.alert("Error", `Failed to create transaction: ${error.message}`);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
      <SplitOptionModal
        visible={showSplitModal}
        onClose={() => setShowSplitModal(false)}
        onConfirm={(mode, amounts) => {
          setSplitType(mode);
          setSplitAmounts(amounts);
        }}
        totalAmount={totalAmount}
        selectedFriendIds={selectedFriends}
        selectedContactIds={selectedContacts}
        currentMode={splitType}
        currentAmounts={splitAmounts}
      />
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="close" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>New Transaction</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.flex}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Transaction Type Toggle */}
          <Animated.View
            entering={FadeInDown.delay(100)}
            style={styles.typeToggle}
          >
            <TouchableOpacity
              onPress={() => setTransactionType("expense")}
              style={[
                styles.typeBtn,
                transactionType === "expense" && styles.typeBtnExpense,
              ]}
            >
              <Ionicons
                name="arrow-up"
                size={18}
                color={
                  transactionType === "expense" ? "#FFFFFF" : Colors.text.muted
                }
              />
              <Text
                style={[
                  styles.typeText,
                  transactionType === "expense" && styles.typeTextActive,
                ]}
              >
                Expense
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setTransactionType("income")}
              style={[
                styles.typeBtn,
                transactionType === "income" && styles.typeBtnIncome,
              ]}
            >
              <Ionicons
                name="arrow-down"
                size={18}
                color={
                  transactionType === "income" ? "#FFFFFF" : Colors.text.muted
                }
              />
              <Text
                style={[
                  styles.typeText,
                  transactionType === "income" && styles.typeTextActive,
                ]}
              >
                Income
              </Text>
            </TouchableOpacity>
          </Animated.View>

          {/* Amount Input */}
          <Animated.View
            entering={FadeInDown.delay(150)}
            style={styles.amountSection}
          >
            <Text style={styles.amountLabel}>Amount</Text>
            <View style={styles.amountRow}>
              <Text
                style={[
                  styles.currencySymbol,
                  {
                    color:
                      transactionType === "expense"
                        ? Colors.expense
                        : Colors.income,
                  },
                ]}
              >
                {transactionType === "expense" ? "-" : "+"}
                {symbol}
              </Text>
              <TextInput
                style={styles.amountInput}
                placeholder="0"
                placeholderTextColor={Colors.text.muted}
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
              />
            </View>
          </Animated.View>

          {/* Title Input */}
          <Animated.View entering={FadeInDown.delay(200)} style={styles.field}>
            <Text style={styles.fieldLabel}>Title</Text>
            <View style={styles.inputContainer}>
              <Ionicons
                name="create-outline"
                size={20}
                color={Colors.text.muted}
              />
              <TextInput
                style={styles.textInput}
                placeholder="What's this for?"
                placeholderTextColor={Colors.text.muted}
                value={title}
                onChangeText={handleTitleChange}
                onFocus={() => title.length >= 2 && setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
              />
              {title.length > 0 && (
                <TouchableOpacity
                  onPress={() => {
                    setTitle("");
                    setShowSuggestions(false);
                  }}
                >
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={Colors.text.muted}
                  />
                </TouchableOpacity>
              )}
            </View>

            {/* Suggestions Dropdown */}
            {showSuggestions && suggestions.length > 0 && (
              <Animated.View
                entering={FadeIn}
                style={styles.suggestionsContainer}
              >
                {suggestions.map((suggestion, index) => {
                  const catInfo =
                    Categories[suggestion.category] || Categories.other;
                  const account = accounts.find(
                    (a) => a.id === suggestion.accountId
                  );
                  return (
                    <TouchableOpacity
                      key={`${suggestion.title}-${index}`}
                      style={styles.suggestionItem}
                      onPress={() => applySuggestion(suggestion)}
                    >
                      <View style={styles.suggestionLeft}>
                        <View
                          style={[
                            styles.suggestionIcon,
                            { backgroundColor: catInfo.color + "20" },
                          ]}
                        >
                          <Text style={styles.suggestionEmoji}>
                            {catInfo.icon}
                          </Text>
                        </View>
                        <View style={styles.suggestionInfo}>
                          <Text style={styles.suggestionTitle}>
                            {suggestion.title}
                          </Text>
                          <Text style={styles.suggestionMeta}>
                            {catInfo.label} • {account?.name || "Unknown"}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.suggestionRight}>
                        <Text
                          style={[
                            styles.suggestionAmount,
                            {
                              color:
                                suggestion.type === "expense"
                                  ? Colors.expense
                                  : Colors.income,
                            },
                          ]}
                        >
                          {suggestion.type === "expense" ? "-" : "+"}
                          {symbol}
                          {suggestion.amount.toFixed(2)}
                        </Text>
                        <Text style={styles.suggestionCount}>
                          Used {suggestion.count}x
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </Animated.View>
            )}
          </Animated.View>

          {/* Account Selector */}
          <Animated.View entering={FadeInDown.delay(250)} style={styles.field}>
            <Text style={styles.fieldLabel}>Account</Text>
            <TouchableOpacity
              style={styles.selector}
              onPress={() => setShowAccountPicker(true)}
            >
              <View style={styles.selectorContent}>
                <Text style={styles.selectorIcon}>
                  {activeAccount?.icon || "💳"}
                </Text>
                <Text style={styles.selectorText}>
                  {activeAccount?.name || "Select Account"}
                </Text>
              </View>
              <Ionicons
                name="chevron-down"
                size={20}
                color={Colors.text.muted}
              />
            </TouchableOpacity>
          </Animated.View>

          {/* Category Selector */}
          <Animated.View entering={FadeInDown.delay(300)} style={styles.field}>
            <Text style={styles.fieldLabel}>Category</Text>
            <TouchableOpacity
              style={styles.selector}
              onPress={() => setShowCategoryPicker(true)}
            >
              <View style={styles.selectorContent}>
                <Text style={styles.selectorIcon}>{selectedCategory.icon}</Text>
                <Text style={styles.selectorText}>
                  {selectedCategory.label}
                </Text>
              </View>
              <Ionicons
                name="chevron-down"
                size={20}
                color={Colors.text.muted}
              />
            </TouchableOpacity>
          </Animated.View>

          {/* Note Input */}
          <Animated.View entering={FadeInDown.delay(350)} style={styles.field}>
            <Text style={styles.fieldLabel}>Note (optional)</Text>
            <View style={[styles.inputContainer, styles.noteContainer]}>
              <TextInput
                style={[styles.textInput, styles.noteInput]}
                placeholder="Add details..."
                placeholderTextColor={Colors.text.muted}
                value={note}
                onChangeText={setNote}
                multiline
                numberOfLines={3}
              />
            </View>
          </Animated.View>

          {/* Split With (for expenses only) */}
          {transactionType === "expense" && (
            <Animated.View
              entering={FadeInDown.delay(400)}
              style={styles.field}
            >
              <View style={styles.splitHeader}>
                <Text style={styles.fieldLabel}>Split with</Text>
                {(selectedFriends.length > 0 ||
                  selectedContacts.length > 0) && (
                  <TouchableOpacity
                    onPress={() => setShowSplitModal(true)}
                    style={styles.splitOptionsBtn}
                  >
                    <Text style={styles.splitOptionsText}>
                      {splitType === "equal" ? "Equally" : "Unequally"}
                    </Text>
                    <Ionicons
                      name="options-outline"
                      size={16}
                      color={Colors.primary.main}
                    />
                  </TouchableOpacity>
                )}
              </View>

              {/* Friends Section */}
              {friends.length > 0 && (
                <View style={styles.splitSection}>
                  <Text style={styles.splitSectionLabel}>Friends</Text>
                  <View style={styles.friendsGrid}>
                    {friends.map((friend) => {
                      const isSelected = selectedFriends.includes(friend.uid);
                      return (
                        <TouchableOpacity
                          key={friend.uid}
                          onPress={() => toggleFriend(friend.uid)}
                          style={[
                            styles.friendChip,
                            isSelected && styles.friendChipSelected,
                          ]}
                        >
                          <Avatar name={friend.displayName} size="xs" />
                          <Text
                            style={[
                              styles.friendName,
                              isSelected && styles.friendNameSelected,
                            ]}
                          >
                            {friend.displayName.split(" ")[0]}
                          </Text>
                          {isSelected && (
                            <Ionicons
                              name="checkmark-circle"
                              size={16}
                              color="#FFFFFF"
                            />
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Contacts Section */}
              {contacts.length > 0 && (
                <View style={styles.splitSection}>
                  <Text style={styles.splitSectionLabel}>Contacts</Text>
                  <View style={styles.friendsGrid}>
                    {contacts.map((contact) => {
                      const isSelected = selectedContacts.includes(contact.id);
                      return (
                        <TouchableOpacity
                          key={contact.id}
                          onPress={() => toggleContact(contact.id)}
                          style={[
                            styles.friendChip,
                            isSelected && styles.contactChipSelected,
                          ]}
                        >
                          <Avatar name={contact.name} size="xs" />
                          <Text
                            style={[
                              styles.friendName,
                              isSelected && styles.friendNameSelected,
                            ]}
                          >
                            {contact.name.split(" ")[0]}
                          </Text>
                          {isSelected && (
                            <Ionicons
                              name="checkmark-circle"
                              size={16}
                              color="#FFFFFF"
                            />
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {friends.length === 0 && contacts.length === 0 && (
                <View style={styles.emptyFriends}>
                  <Ionicons
                    name="people-outline"
                    size={24}
                    color={Colors.text.muted}
                  />
                  <Text style={styles.emptyText}>
                    No friends or contacts yet
                  </Text>
                </View>
              )}
            </Animated.View>
          )}

          {/* Split Summary */}
          {(selectedFriends.length > 0 || selectedContacts.length > 0) && (
            <Animated.View entering={FadeIn} style={styles.splitSummary}>
              <Text style={styles.splitTitle}>
                Split {splitType === "equal" ? "equally" : "custom"} (
                {totalPeople} people)
              </Text>
              <Text style={styles.splitAmount}>
                {symbol}
                {equalSplit.toFixed(2)} each
              </Text>
            </Animated.View>
          )}
        </ScrollView>

        {/* Bottom Button */}
        <View
          style={[
            styles.bottomBar,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          <GradientButton
            title={transactionType === "expense" ? "Add Expense" : "Add Income"}
            size="lg"
            loading={loading}
            onPress={handleCreate}
          />
        </View>
      </KeyboardAvoidingView>

      {/* Category Picker Modal */}
      <Modal visible={showCategoryPicker} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowCategoryPicker(false)}
        >
          <Animated.View entering={FadeIn} style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Category</Text>
            <ScrollView style={styles.modalScroll}>
              {(Object.keys(Categories) as CategoryKey[]).map((key) => {
                const cat = Categories[key];
                const isSelected = category === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.modalItem,
                      isSelected && { backgroundColor: cat.color + "20" },
                    ]}
                    onPress={() => {
                      setCategory(key);
                      setShowCategoryPicker(false);
                    }}
                  >
                    <View style={styles.modalItemLeft}>
                      <Text style={styles.modalItemIcon}>{cat.icon}</Text>
                      <Text
                        style={[
                          styles.modalItemText,
                          isSelected && { color: cat.color },
                        ]}
                      >
                        {cat.label}
                      </Text>
                    </View>
                    {isSelected && (
                      <Ionicons name="checkmark" size={20} color={cat.color} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Animated.View>
        </TouchableOpacity>
      </Modal>

      {/* Account Picker Modal */}
      <Modal visible={showAccountPicker} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowAccountPicker(false)}
        >
          <Animated.View entering={FadeIn} style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Account</Text>
            {accounts.map((account) => {
              const isSelected = activeAccountId === account.id;
              return (
                <TouchableOpacity
                  key={account.id}
                  style={[
                    styles.modalItem,
                    isSelected && { backgroundColor: account.color + "20" },
                  ]}
                  onPress={() => {
                    setSelectedAccountId(account.id);
                    setShowAccountPicker(false);
                  }}
                >
                  <View style={styles.modalItemLeft}>
                    <Text style={styles.modalItemIcon}>{account.icon}</Text>
                    <View>
                      <Text
                        style={[
                          styles.modalItemText,
                          isSelected && { color: account.color },
                        ]}
                      >
                        {account.name}
                      </Text>
                      <Text style={styles.modalItemSub}>
                        {getCurrencySymbol()}
                        {account.balance.toLocaleString()}
                      </Text>
                    </View>
                  </View>
                  {isSelected && (
                    <Ionicons
                      name="checkmark"
                      size={20}
                      color={account.color}
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </Animated.View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: 120,
  },
  // Type Toggle
  typeToggle: {
    flexDirection: "row",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    padding: Spacing.xs,
    marginBottom: Spacing.xl,
  },
  typeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    borderRadius: Shape.md,
    gap: Spacing.xs,
  },
  typeBtnExpense: {
    backgroundColor: Colors.expense,
  },
  typeBtnIncome: {
    backgroundColor: Colors.income,
  },
  typeText: {
    ...Typography.labelLarge,
    color: Colors.text.muted,
  },
  typeTextActive: {
    color: "#FFFFFF",
  },
  // Amount
  amountSection: {
    alignItems: "center",
    marginBottom: Spacing.xxl,
  },
  amountLabel: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  currencySymbol: {
    ...Typography.displayMedium,
    marginRight: Spacing.xs,
  },
  amountInput: {
    ...Typography.displayMedium,
    color: Colors.text.primary,
    minWidth: 100,
  },
  // Fields
  field: {
    marginBottom: Spacing.lg,
    zIndex: 1,
  },
  fieldLabel: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.outline,
    gap: Spacing.md,
  },
  textInput: {
    flex: 1,
    ...Typography.bodyMedium,
    color: Colors.text.primary,
  },
  noteContainer: {
    alignItems: "flex-start",
    minHeight: 100,
  },
  noteInput: {
    textAlignVertical: "top",
    paddingTop: 0,
  },
  // Selector
  selector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  selectorContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  selectorIcon: {
    fontSize: 20,
  },
  selectorText: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
  },
  // Friends
  splitHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  splitSection: {
    marginBottom: Spacing.md,
  },
  splitSectionLabel: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginBottom: Spacing.xs,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  splitOptionsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary.container,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Shape.sm,
  },
  splitOptionsText: {
    ...Typography.labelSmall,
    color: Colors.primary.main,
  },
  emptyFriends: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  emptyText: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
  },
  friendsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  friendChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.container,
    gap: Spacing.sm,
  },
  friendChipSelected: {
    backgroundColor: Colors.primary.main,
  },
  contactChipSelected: {
    backgroundColor: Colors.income,
  },
  friendName: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  friendNameSelected: {
    color: "#FFFFFF",
  },
  // Split
  splitSummary: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    padding: Spacing.lg,
    marginTop: Spacing.sm,
  },
  splitTitle: {
    ...Typography.bodyMedium,
    color: Colors.text.secondary,
  },
  splitAmount: {
    ...Typography.titleMedium,
    color: Colors.primary.main,
  },
  // Bottom
  bottomBar: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    backgroundColor: Colors.surface.background,
    borderTopWidth: 1,
    borderTopColor: Colors.outline,
  },
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: Colors.surface.container,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxl,
    maxHeight: "70%",
  },
  modalTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    textAlign: "center",
    marginBottom: Spacing.lg,
  },
  modalScroll: {
    maxHeight: 400,
  },
  modalItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
  },
  modalItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.lg,
  },
  modalItemIcon: {
    fontSize: 24,
  },
  modalItemText: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
  },
  modalItemSub: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
  // Suggestions Styles
  suggestionsContainer: {
    position: "absolute",
    top: "100%",
    left: 0,
    right: 0,
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.md,
    marginTop: Spacing.xs,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 1000,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  suggestionItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.outline,
  },
  suggestionLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: Spacing.md,
  },
  suggestionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  suggestionEmoji: {
    fontSize: 18,
  },
  suggestionInfo: {
    flex: 1,
  },
  suggestionTitle: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  suggestionMeta: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
  suggestionRight: {
    alignItems: "flex-end",
  },
  suggestionAmount: {
    ...Typography.bodyMedium,
    fontWeight: "700",
  },
  suggestionCount: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginTop: 2,
  },
});
