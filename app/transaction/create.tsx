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
import { getValidAccountIcon, useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { useSettingsStore } from "@/store/settings-store";
import { useSharedTransactionStore } from "@/store/shared-transaction-store";
import { Participant, useTransactionStore } from "@/store/transaction-store";
import { useUserStore } from "@/store/user-store";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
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
import Animated, {
  FadeIn,
  FadeInDown,
  SlideInRight,
} from "react-native-reanimated";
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

  // Split Logic - default to "exact" (custom) for more intuitive control
  const [splitType, setSplitType] = useState<SplitMode>("exact");
  const [splitAmounts, setSplitAmounts] = useState<Record<string, number>>({});
  const [showSplitModal, setShowSplitModal] = useState(false);

  // Search state for people
  const [peopleSearch, setPeopleSearch] = useState("");
  const [showPeopleSearch, setShowPeopleSearch] = useState(false);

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

  // Calculate custom split totals
  const othersTotal = useMemo(() => {
    if (splitType === "equal") {
      return (selectedFriends.length + selectedContacts.length) * equalSplit;
    }
    return Object.values(splitAmounts).reduce(
      (sum, amt) => sum + (amt || 0),
      0
    );
  }, [
    splitType,
    splitAmounts,
    selectedFriends.length,
    selectedContacts.length,
    equalSplit,
  ]);

  const yourShare = Math.max(0, totalAmount - othersTotal);

  // Filter people based on search
  const filteredFriends = useMemo(() => {
    if (!peopleSearch.trim()) return friends;
    const search = peopleSearch.toLowerCase();
    return friends.filter((f) => f.displayName.toLowerCase().includes(search));
  }, [friends, peopleSearch]);

  const filteredContacts = useMemo(() => {
    if (!peopleSearch.trim()) return contacts;
    const search = peopleSearch.toLowerCase();
    return contacts.filter((c) => c.name.toLowerCase().includes(search));
  }, [contacts, peopleSearch]);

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

      // Calculate participants logic for friends AND contacts
      if (transactionType === "expense") {
        // Add friends to participants
        if (selectedFriends.length > 0) {
          const friendParticipants = selectedFriends.map((uid) => {
            const friend = friends.find((f) => f.uid === uid);
            let myAmount = 0;

            if (splitType === "equal") {
              myAmount = equalSplit;
            } else {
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
          participants = [...participants, ...friendParticipants];
        }

        // Also add contacts to participants for display purposes
        if (selectedContacts.length > 0) {
          const contactParticipants = selectedContacts.map((contactId) => {
            const contact = contacts.find((c) => c.id === contactId);
            let myAmount = 0;

            if (splitType === "equal") {
              myAmount = equalSplit;
            } else {
              myAmount = splitAmounts[contactId] || 0;
            }

            return {
              uid: contactId, // Use contact id as uid
              displayName: contact?.name || "Unknown",
              username: "", // Contacts don't have usernames
              amount: myAmount,
              status: "active" as const,
            };
          });
          participants = [...participants, ...contactParticipants];
        }
      }

      // First create the main transaction to get its ID
      const transactionId = await addTransaction({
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

      // Update friend balances and create shared transactions for sync
      if (transactionType === "expense" && selectedFriends.length > 0) {
        const { updateFriendBalance } = useFriendsStore.getState();
        const { createSharedTransaction } = useSharedTransactionStore.getState();
        
        for (const uid of selectedFriends) {
          const friend = friends.find((f) => f.uid === uid);
          if (friend) {
            let friendAmount = 0;
            if (splitType === "equal") {
              friendAmount = equalSplit;
            } else {
              friendAmount = splitAmounts[uid] || 0;
            }
            // They owe you their share, so add to positive balance
            const newBalance = (friend.balance || 0) + friendAmount;
            await updateFriendBalance(uid, newBalance);
            
            // Create shared transaction for bidirectional sync
            // This also sends notification to the friend
            await createSharedTransaction({
              title: title.trim(),
              amount: totalAmount,
              category,
              note: note.trim() || undefined,
              creatorUid: user?.uid || "unknown",
              creatorName: profile?.displayName || "You",
              creatorAmount: splitType === "equal" ? equalSplit : (splitAmounts[user?.uid || ""] || 0),
              participantUid: uid,
              participantName: friend.displayName,
              participantAmount: friendAmount,
              linkedTransactionId: transactionId,
            });
          }
        }
      }

      // Handle contacts - create contact transactions linked to main transaction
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
            // Link to main transaction so deleting main tx also deletes this
            await addContactTransaction(contactId, {
              type: "gave",
              amount: contactAmount,
              description: title.trim(),
              note: note.trim() || undefined,
              linkedTransactionId: transactionId,
            });
          }
        }
      }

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
          <Animated.View
            entering={FadeInDown.delay(200)}
            style={styles.titleField}
          >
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
                <View
                  style={[
                    styles.accountIconWrap,
                    {
                      backgroundColor:
                        (activeAccount?.color || Colors.primary.main) + "20",
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={getValidAccountIcon(activeAccount?.icon) as any}
                    size={18}
                    color={activeAccount?.color || Colors.primary.main}
                  />
                </View>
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
                <View
                  style={[
                    styles.selectorIconBox,
                    { backgroundColor: selectedCategory.color + "20" },
                  ]}
                >
                  <Ionicons
                    name={selectedCategory.ionIcon as any}
                    size={18}
                    color={selectedCategory.color}
                  />
                </View>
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
                <TouchableOpacity
                  onPress={() => {
                    if (showPeopleSearch) {
                      setPeopleSearch("");
                    }
                    setShowPeopleSearch(!showPeopleSearch);
                  }}
                  style={[
                    styles.splitSearchBtn,
                    showPeopleSearch && styles.splitSearchBtnActive,
                  ]}
                >
                  <Ionicons
                    name={showPeopleSearch ? "close" : "search"}
                    size={16}
                    color={showPeopleSearch ? "#FFF" : Colors.text.muted}
                  />
                  <Text
                    style={[
                      styles.splitSearchBtnText,
                      showPeopleSearch && styles.splitSearchBtnTextActive,
                    ]}
                  >
                    {showPeopleSearch ? "Close" : "Search"}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Search Input */}
              {showPeopleSearch && (
                <Animated.View
                  entering={FadeIn}
                  style={styles.peopleSearchContainer}
                >
                  <Ionicons name="search" size={18} color={Colors.text.muted} />
                  <TextInput
                    style={styles.peopleSearchInput}
                    placeholder="Search friends & contacts..."
                    placeholderTextColor={Colors.text.muted}
                    value={peopleSearch}
                    onChangeText={setPeopleSearch}
                    autoFocus
                  />
                  {peopleSearch.length > 0 && (
                    <TouchableOpacity onPress={() => setPeopleSearch("")}>
                      <Ionicons
                        name="close-circle"
                        size={18}
                        color={Colors.text.muted}
                      />
                    </TouchableOpacity>
                  )}
                </Animated.View>
              )}

              {/* Selected People Info */}
              {(selectedFriends.length > 0 || selectedContacts.length > 0) && (
                <View style={styles.selectedPeopleRow}>
                  <View style={styles.selectedCountBadge}>
                    <Ionicons
                      name="people"
                      size={14}
                      color={Colors.primary.main}
                    />
                    <Text style={styles.selectedPeopleCount}>
                      {selectedFriends.length + selectedContacts.length}{" "}
                      selected
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => {
                      setSelectedFriends([]);
                      setSelectedContacts([]);
                    }}
                    style={styles.clearAllBtn}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={14}
                      color={Colors.error}
                    />
                    <Text style={styles.clearAllText}>Clear</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Friends Section */}
              {filteredFriends.length > 0 && (
                <View style={styles.splitSection}>
                  <Text style={styles.splitSectionLabel}>Friends</Text>
                  <View style={styles.friendsGrid}>
                    {filteredFriends.map((friend) => {
                      const isSelected = selectedFriends.includes(friend.uid);
                      return (
                        <Animated.View
                          key={friend.uid}
                          entering={SlideInRight.delay(50)}
                        >
                          <TouchableOpacity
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
                              numberOfLines={1}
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
                        </Animated.View>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Contacts Section */}
              {filteredContacts.length > 0 && (
                <View style={styles.splitSection}>
                  <Text style={styles.splitSectionLabel}>Contacts</Text>
                  <View style={styles.friendsGrid}>
                    {filteredContacts.map((contact) => {
                      const isSelected = selectedContacts.includes(contact.id);
                      return (
                        <Animated.View
                          key={contact.id}
                          entering={SlideInRight.delay(50)}
                        >
                          <TouchableOpacity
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
                              numberOfLines={1}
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
                        </Animated.View>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* No results */}
              {peopleSearch &&
                filteredFriends.length === 0 &&
                filteredContacts.length === 0 && (
                  <View style={styles.noResults}>
                    <Ionicons
                      name="search"
                      size={24}
                      color={Colors.text.muted}
                    />
                    <Text style={styles.noResultsText}>
                      No matches for "{peopleSearch}"
                    </Text>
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

          {/* Split Summary - Only show for expenses */}
          {transactionType === "expense" &&
            (selectedFriends.length > 0 || selectedContacts.length > 0) && (
              <Animated.View entering={FadeIn} style={styles.splitSummary}>
                <View style={styles.splitSummaryTop}>
                  <View style={styles.splitSummaryInfo}>
                    <Ionicons
                      name="wallet"
                      size={20}
                      color={Colors.primary.main}
                    />
                    <View>
                      <Text style={styles.splitTitle}>You pay</Text>
                      <Text style={styles.splitYourAmount}>
                        {symbol}
                        {yourShare.toFixed(2)}
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={() => setShowSplitModal(true)}
                    style={styles.adjustBtn}
                  >
                    <Ionicons name="options" size={16} color="#FFFFFF" />
                    <Text style={styles.adjustBtnText}>Adjust</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.splitDivider} />

                {/* Detailed Split Breakdown */}
                <View style={styles.splitBreakdown}>
                  <Text style={styles.splitBreakdownTitle}>Split Details:</Text>

                  {/* Selected Friends */}
                  {selectedFriends.map((friendId) => {
                    const friend = friends.find((f) => f.uid === friendId);
                    const friendAmount =
                      splitType === "equal"
                        ? equalSplit
                        : splitAmounts[friendId] || 0;
                    return (
                      <View key={friendId} style={styles.splitPersonRow}>
                        <View style={styles.splitPersonInfo}>
                          <View style={styles.splitPersonAvatar}>
                            <Text style={styles.splitPersonAvatarText}>
                              {friend?.displayName?.charAt(0).toUpperCase() ||
                                "?"}
                            </Text>
                          </View>
                          <Text style={styles.splitPersonName}>
                            {friend?.displayName || "Unknown"}
                          </Text>
                        </View>
                        <Text style={styles.splitPersonAmount}>
                          {symbol}
                          {friendAmount.toFixed(2)}
                        </Text>
                      </View>
                    );
                  })}

                  {/* Selected Contacts */}
                  {selectedContacts.map((contactId) => {
                    const contact = contacts.find((c) => c.id === contactId);
                    const contactAmount =
                      splitType === "equal"
                        ? equalSplit
                        : splitAmounts[contactId] || 0;
                    return (
                      <View key={contactId} style={styles.splitPersonRow}>
                        <View style={styles.splitPersonInfo}>
                          <View
                            style={[
                              styles.splitPersonAvatar,
                              styles.splitContactAvatar,
                            ]}
                          >
                            <Text style={styles.splitPersonAvatarText}>
                              {contact?.name?.charAt(0).toUpperCase() || "?"}
                            </Text>
                          </View>
                          <View>
                            <Text style={styles.splitPersonName}>
                              {contact?.name || "Unknown"}
                            </Text>
                            <Text style={styles.splitContactLabel}>
                              Contact
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.splitPersonAmount}>
                          {symbol}
                          {contactAmount.toFixed(2)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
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
                      <View
                        style={[
                          styles.categoryIconBox,
                          { backgroundColor: cat.color + "20" },
                        ]}
                      >
                        <Ionicons
                          name={cat.ionIcon as any}
                          size={20}
                          color={cat.color}
                        />
                      </View>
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
                    <View
                      style={[
                        styles.modalItemIconWrap,
                        { backgroundColor: account.color + "20" },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={getValidAccountIcon(account.icon) as any}
                        size={20}
                        color={account.color}
                      />
                    </View>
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
  titleField: {
    marginBottom: Spacing.lg,
    zIndex: 100,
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
  accountIconWrap: {
    width: 32,
    height: 32,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  selectorIconBox: {
    width: 32,
    height: 32,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
  },
  selectorText: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
  },
  // Modal item styles
  modalItemIconWrap: {
    width: 40,
    height: 40,
    borderRadius: Shape.lg,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  // Friends
  splitHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  splitHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  splitActionBtn: {
    width: 32,
    height: 32,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.container,
    alignItems: "center",
    justifyContent: "center",
  },
  splitActionBtnActive: {
    backgroundColor: Colors.primary.main,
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
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Shape.md,
  },
  splitOptionsText: {
    ...Typography.labelSmall,
    color: Colors.primary.main,
    fontWeight: "600",
  },
  // Split Search Button
  splitSearchBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.surface.container,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Shape.md,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  splitSearchBtnActive: {
    backgroundColor: Colors.primary.main,
    borderColor: Colors.primary.main,
  },
  splitSearchBtnText: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  splitSearchBtnTextActive: {
    color: "#FFFFFF",
  },
  // Selected People Row
  selectedPeopleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  selectedCountBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.primary.container,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Shape.full,
  },
  clearAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  // People Search
  peopleSearchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  peopleSearchInput: {
    flex: 1,
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    paddingVertical: Spacing.md,
  },
  // Selected People Summary
  selectedPeopleSummary: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.primary.container,
    borderRadius: Shape.md,
    marginBottom: Spacing.md,
  },
  selectedPeopleCount: {
    ...Typography.labelMedium,
    color: Colors.primary.main,
    fontWeight: "600",
  },
  clearAllText: {
    ...Typography.labelSmall,
    color: Colors.error,
  },
  // No Results
  noResults: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  noResultsText: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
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
    maxWidth: 150,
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
    flexShrink: 1,
  },
  friendNameSelected: {
    color: "#FFFFFF",
  },
  // Split Summary
  splitSummary: {
    backgroundColor: Colors.surface.container,
    borderRadius: Shape.lg,
    padding: Spacing.lg,
    marginTop: Spacing.sm,
  },
  splitSummaryTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  splitSummaryInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  splitSummaryBottom: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  adjustBtn: {
    backgroundColor: Colors.primary.main,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    shadowColor: Colors.primary.main,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  adjustBtnText: {
    ...Typography.labelMedium,
    color: "#FFFFFF",
    fontWeight: "700",
  },
  splitTitle: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
  },
  splitYourAmount: {
    ...Typography.titleLarge,
    color: Colors.primary.main,
    fontWeight: "700",
  },
  splitDivider: {
    height: 1,
    backgroundColor: Colors.outline,
    marginVertical: Spacing.sm,
  },
  // Split Breakdown
  splitBreakdown: {
    marginTop: Spacing.xs,
  },
  splitBreakdownTitle: {
    ...Typography.labelSmall,
    color: Colors.text.muted,
    marginBottom: Spacing.sm,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  splitPersonRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.outline + "40",
  },
  splitPersonInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    flex: 1,
  },
  splitPersonAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.primary.container,
    alignItems: "center",
    justifyContent: "center",
  },
  splitContactAvatar: {
    backgroundColor: Colors.income + "30",
  },
  splitPersonAvatarText: {
    ...Typography.labelMedium,
    color: Colors.primary.main,
    fontWeight: "600",
  },
  splitPersonName: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "500",
  },
  splitContactLabel: {
    ...Typography.labelSmall,
    color: Colors.income,
    fontSize: 10,
  },
  splitPersonAmount: {
    ...Typography.bodyMedium,
    color: Colors.text.secondary,
    fontWeight: "600",
  },
  splitAmountLabel: {
    ...Typography.bodySmall,
    color: Colors.text.secondary,
  },
  splitAmount: {
    ...Typography.titleMedium,
    color: Colors.primary.main,
    fontWeight: "700",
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
  categoryIconBox: {
    width: 36,
    height: 36,
    borderRadius: Shape.md,
    alignItems: "center",
    justifyContent: "center",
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
