import {
  SplitMode,
  SplitOptionModal,
} from "@/components/transaction/SplitOptionModal";
import { Avatar } from "@/components/ui/Avatar";
import { GradientButton } from "@/components/ui/Button";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import {
  Categories,
  CategoryKey,
  Colors,
  Shape,
  Spacing,
  Typography
} from "@/constants/theme";
import { getValidAccountIcon, useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { useSettingsStore } from "@/store/settings-store";
import { useSharedTransactionStore } from "@/store/shared-transaction-store";
import { Participant, useTransactionStore } from "@/store/transaction-store";
import { useUserStore } from "@/store/user-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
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
  FadeInDown
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Local Type Definition if not exported
type TransactionType = "expense" | "income";

// Helper for M3E connected grid corners (e.g. 3 per row)
function getGridCorners(index: number, total: number, columns: number = 3) {
  const isFirstRow = index < columns;
  const isLastRow = Math.floor(index / columns) === Math.floor((total - 1) / columns);
  const isFirstCol = index % columns === 0;
  const isLastCol = index % columns === columns - 1 || index === total - 1;

  return {
    borderTopLeftRadius: isFirstRow && isFirstCol ? Shape.xl : Shape.xs,
    borderTopRightRadius: isFirstRow && isLastCol ? Shape.xl : Shape.xs,
    borderBottomLeftRadius: isLastRow && isFirstCol ? Shape.xl : Shape.xs,
    borderBottomRightRadius: isLastRow && isLastCol ? Shape.xl : Shape.xs,
  };
}

export default function CreateTransactionScreen() {
  const insets = useSafeAreaInsets();
  // Read defaults once at mount so the form starts on the user's configured
  // default category/account (Settings → Manage Defaults)
  const { getCurrencySymbol, defaultAccountId, defaultCategoryId } =
    useSettingsStore();
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [transactionType, setTransactionType] =
    useState<TransactionType>("expense");
  const [category, setCategory] = useState<CategoryKey>(() =>
    defaultCategoryId && defaultCategoryId in Categories
      ? (defaultCategoryId as CategoryKey)
      : "other"
  );
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null
  );
  const [showAccountPicker, setShowAccountPicker] = useState(false);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [selectedContacts, setSelectedContacts] = useState<string[]>([]);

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
  const { addTransaction } = useTransactionStore();
  const { accounts } = useAccountStore();
  const { user } = useAuthStore();
  const { profile } = useUserStore();
  const activeAccountId =
    selectedAccountId || defaultAccountId || accounts[0]?.id;
  const activeAccount = accounts.find((a) => a.id === activeAccountId);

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
          <MaterialCommunityIcons name="close" size={24} color={Colors.text.primary} />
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
          {/* Type + Amount — M3E connected group: segmented toggle on top,
              tonal amount hero below, seams tight, outer corners big */}
          <Animated.View entering={FadeInDown.delay(100).springify()} style={styles.heroGroup}>
            <View style={styles.typeToggle}>
              <TouchableOpacity
                onPress={() => setTransactionType("expense")}
                style={[
                  styles.typeBtn,
                  styles.typeBtnLeft,
                  transactionType === "expense" && styles.typeBtnExpense,
                ]}
              >
                {transactionType === "expense" && (
                  <MaterialCommunityIcons
                    name="check"
                    size={16}
                    color={Colors.expense}
                  />
                )}
                <Text
                  style={[
                    styles.typeText,
                    transactionType === "expense" && {
                      color: Colors.expense,
                      fontWeight: "700",
                    },
                  ]}
                >
                  Expense
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setTransactionType("income")}
                style={[
                  styles.typeBtn,
                  styles.typeBtnRight,
                  transactionType === "income" && styles.typeBtnIncome,
                ]}
              >
                {transactionType === "income" && (
                  <MaterialCommunityIcons
                    name="check"
                    size={16}
                    color={Colors.income}
                  />
                )}
                <Text
                  style={[
                    styles.typeText,
                    transactionType === "income" && {
                      color: Colors.income,
                      fontWeight: "700",
                    },
                  ]}
                >
                  Income
                </Text>
              </TouchableOpacity>
            </View>

            {/* Amount hero */}
            <View
              style={[
                styles.amountHero,
                {
                  backgroundColor:
                    transactionType === "expense"
                      ? Colors.errorContainer
                      : Colors.successContainer,
                },
              ]}
            >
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
                  {transactionType === "expense" ? "−" : "+"}
                  {symbol}
                </Text>
                <TextInput
                  style={[
                    styles.amountInput,
                    {
                      color:
                        transactionType === "expense"
                          ? Colors.expense
                          : Colors.income,
                    },
                  ]}
                  placeholder="0"
                  placeholderTextColor={
                    transactionType === "expense"
                      ? Colors.expense + "66"
                      : Colors.income + "66"
                  }
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
          </Animated.View>

          {/* Title Input */}
          <Animated.View
            entering={FadeInDown.delay(200).springify()}
            style={styles.titleField}
          >
            <View style={styles.inputContainer}>
              <MaterialCommunityIcons
                name="pencil-outline"
                size={20}
                color={Colors.text.muted}
              />
              <TextInput
                style={styles.textInput}
                placeholder="What's this for?"
                placeholderTextColor={Colors.text.muted}
                value={title}
                onChangeText={setTitle}
              />
              {title.length > 0 && (
                <TouchableOpacity onPress={() => setTitle("")}>
                  <MaterialCommunityIcons
                    name="close-circle"
                    size={18}
                    color={Colors.text.muted}
                  />
                </TouchableOpacity>
              )}
            </View>
          </Animated.View>

          {/* Account Selector */}
          <Animated.View
            entering={FadeInDown.delay(250).springify()}
            style={styles.field}
          >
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
                        activeAccount?.color || Colors.primary.main,
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={getValidAccountIcon(activeAccount?.icon) as any}
                    size={18}
                    color={Colors.surface.background}
                  />
                </View>
                <Text style={styles.selectorText}>
                  {activeAccount?.name || "Select Account"}
                </Text>
              </View>
              <MaterialCommunityIcons
                name="chevron-down"
                size={20}
                color={Colors.text.muted}
              />
            </TouchableOpacity>
          </Animated.View>

          {/* Category — M3E wrapped grid */}
          <Animated.View
            entering={FadeInDown.delay(300).springify()}
            style={styles.field}
          >
            <View style={styles.categoryGrid}>
              {(Object.keys(Categories) as CategoryKey[]).map((key, i, arr) => {
                const cat = Categories[key];
                const isSelected = category === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.categoryChip,
                      getGridCorners(i, arr.length, 3),
                      isSelected && {
                        backgroundColor: Colors.surface.containerHighest,
                      },
                    ]}
                    onPress={() => setCategory(key)}
                    activeOpacity={0.7}
                  >
                    {isSelected && (
                      <MaterialCommunityIcons
                        name="check"
                        size={14}
                        color={cat.color}
                      />
                    )}
                    <CategoryIcon
                      name={cat.ionIcon}
                      size={16}
                      color={isSelected ? cat.color : Colors.text.secondary}
                    />
                    <Text
                      style={[
                        styles.categoryChipText,
                        isSelected && {
                          color: cat.color,
                          fontWeight: "700",
                        },
                      ]}
                    >
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Animated.View>

          {/* Note Input */}
          <Animated.View
            entering={FadeInDown.delay(350).springify()}
            style={styles.field}
          >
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
              entering={FadeInDown.delay(400).springify()}
              style={styles.field}
            >
              <View style={styles.splitHeader}>
                <MaterialCommunityIcons
                  name="account-group"
                  size={20}
                  color={Colors.text.primary}
                />
                <Text style={[styles.fieldLabel, { marginBottom: 0, marginLeft: Spacing.sm }]}>
                  Split with
                </Text>
                <View style={{ flex: 1 }} />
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
                  <MaterialCommunityIcons
                    name={showPeopleSearch ? "close" : "magnify"}
                    size={18}
                    color={
                      showPeopleSearch
                        ? Colors.secondary.onContainer
                        : Colors.text.secondary
                    }
                  />
                  <Text
                    style={[
                      styles.splitSearchText,
                      showPeopleSearch && {
                        color: Colors.secondary.onContainer,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    {showPeopleSearch ? "Close" : "Search"}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.splitContainer}>

                {/* Search Input */}
                {showPeopleSearch && (
                  <Animated.View
                    entering={FadeIn}
                    style={styles.peopleSearchContainer}
                  >
                    <MaterialCommunityIcons name="magnify" size={18} color={Colors.text.muted} />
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
                        <MaterialCommunityIcons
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
                      <MaterialCommunityIcons
                        name="account-group"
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
                      <MaterialCommunityIcons
                        name="delete-outline"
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
                      {filteredFriends.map((friend, i) => {
                        const isSelected = selectedFriends.includes(friend.uid);
                        return (
                          <TouchableOpacity
                            key={friend.uid}
                            onPress={() => toggleFriend(friend.uid)}
                            activeOpacity={0.7}
                            style={[
                              styles.friendChip,
                              getGridCorners(i, filteredFriends.length, 3),
                              isSelected && styles.friendChipSelected,
                            ]}
                          >
                            <Avatar name={friend.displayName} size="md" />
                            <Text
                              style={[
                                styles.friendName,
                                isSelected && styles.friendNameSelected,
                              ]}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                            >
                              {friend.displayName}
                            </Text>
                            {isSelected && (
                              <MaterialCommunityIcons
                                name="check-circle"
                                size={16}
                                color={Colors.primary.onContainer}
                                style={{ position: "absolute", top: Spacing.sm, right: Spacing.sm }}
                              />
                            )}
                          </TouchableOpacity>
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
                      {filteredContacts.map((contact, i) => {
                        const isSelected = selectedContacts.includes(contact.id);
                        return (
                          <TouchableOpacity
                            key={contact.id}
                            onPress={() => toggleContact(contact.id)}
                            activeOpacity={0.7}
                            style={[
                              styles.friendChip,
                              getGridCorners(i, filteredContacts.length, 3),
                              isSelected && styles.contactChipSelected,
                            ]}
                          >
                            <Avatar name={contact.name} size="md" />
                            <Text
                              style={[
                                styles.friendName,
                                isSelected && styles.contactNameSelected,
                              ]}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                            >
                              {contact.name}
                            </Text>
                            {isSelected && (
                              <MaterialCommunityIcons
                                name="check-circle"
                                size={16}
                                color={Colors.secondary.onContainer}
                                style={{ position: "absolute", top: Spacing.sm, right: Spacing.sm }}
                              />
                            )}
                          </TouchableOpacity>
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
                      <MaterialCommunityIcons
                        name="magnify"
                        size={24}
                        color={Colors.text.muted}
                      />
                      <Text style={styles.noResultsText}>
                        No matches for &quot;{peopleSearch}&quot;
                      </Text>
                    </View>
                  )}

                {friends.length === 0 && contacts.length === 0 && (
                  <View style={styles.emptyFriends}>
                    <MaterialCommunityIcons
                      name="account-group-outline"
                      size={24}
                      color={Colors.text.muted}
                    />
                    <Text style={styles.emptyText}>
                      No friends or contacts yet
                    </Text>
                  </View>
                )}
              </View>
            </Animated.View>
          )}

          {/* Split Summary - Only show for expenses */}
          {transactionType === "expense" &&
            (selectedFriends.length > 0 || selectedContacts.length > 0) && (
              <Animated.View entering={FadeIn} style={styles.splitSummary}>
                <View style={styles.splitSummaryTop}>
                  <View style={styles.splitSummaryInfo}>
                    <MaterialCommunityIcons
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
                    <MaterialCommunityIcons
                      name="tune-variant"
                      size={16}
                      color={Colors.primary.onMain}
                    />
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
                    isSelected && { backgroundColor: Colors.surface.containerHigh },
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
                        { backgroundColor: account.color },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={getValidAccountIcon(account.icon) as any}
                        size={20}
                        color={Colors.surface.background}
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
                    <MaterialCommunityIcons
                      name="check"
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
  // Hero group — connected type toggle + amount block
  heroGroup: {
    gap: 3,
    marginBottom: Spacing.xl,
  },
  typeToggle: {
    flexDirection: "row",
    gap: 3,
  },
  typeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    borderRadius: Shape.xs,
    gap: Spacing.xs,
    backgroundColor: Colors.surface.container,
  },
  typeBtnLeft: {
    borderTopLeftRadius: Shape.xxl,
  },
  typeBtnRight: {
    borderTopRightRadius: Shape.xxl,
  },
  typeBtnExpense: {
    backgroundColor: Colors.errorContainer,
  },
  typeBtnIncome: {
    backgroundColor: Colors.successContainer,
  },
  typeText: {
    ...Typography.labelLarge,
    color: Colors.text.muted,
  },
  // Amount hero
  amountHero: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
    borderTopLeftRadius: Shape.xs,
    borderTopRightRadius: Shape.xs,
    borderBottomLeftRadius: Shape.xxl,
    borderBottomRightRadius: Shape.xxl,
  },
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  currencySymbol: {
    ...Typography.amountLarge,
    marginRight: Spacing.xs,
  },
  amountInput: {
    ...Typography.amountLarge,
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
    ...Typography.titleSmall,
    color: Colors.text.primary,
    fontWeight: '600' as const,
    marginBottom: Spacing.md,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.xl,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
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
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.xl,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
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
  // Category grid (M3 connected buttons)
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 3,
  },
  categoryChip: {
    width: "32%", // 3 per row approximately
    flexGrow: 1,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surface.containerHigh,
  },
  categoryChipText: {
    ...Typography.labelSmall,
    color: Colors.text.secondary,
    textAlign: "center",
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
  splitContainer: {
    // Rows render as an M3E connected group directly on the background
  },
  splitSection: {
    marginBottom: Spacing.md,
  },
  splitSectionLabel: {
    ...Typography.labelLarge,
    color: Colors.text.secondary,
    fontWeight: '600' as const,
    marginBottom: Spacing.sm,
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
  // Split Search Button — M3E tonal pill with label, aligned to header baseline
  splitSearchBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    height: 36,
    paddingHorizontal: Spacing.md,
    borderRadius: Shape.lg,
    backgroundColor: Colors.surface.container,
  },
  splitSearchBtnActive: {
    backgroundColor: Colors.secondary.container,
  },
  splitSearchText: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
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
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.lg,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    gap: Spacing.sm,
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
    color: Colors.primary.onContainer,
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
    gap: 3,
  },
  friendChip: {
    width: "32%",
    flexGrow: 1,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    padding: Spacing.sm,
    backgroundColor: Colors.surface.container,
    position: "relative",
  },
  friendChipSelected: {
    backgroundColor: Colors.primary.container,
  },
  contactChipSelected: {
    backgroundColor: Colors.secondary.container,
  },
  friendName: {
    ...Typography.labelSmall,
    color: Colors.text.primary,
    fontWeight: "600",
    textAlign: "center",
  },
  friendNameSelected: {
    color: Colors.primary.onContainer,
    fontWeight: '700',
  },
  contactNameSelected: {
    color: Colors.secondary.onContainer,
    fontWeight: '700',
  },
  // Split Summary
  splitSummary: {
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.xl,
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
    borderRadius: Shape.full,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  adjustBtnText: {
    ...Typography.labelMedium,
    color: Colors.primary.onMain,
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
    backgroundColor: Colors.outlineVariant,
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
    borderBottomColor: Colors.outlineVariant,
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
    backgroundColor: Colors.successContainer,
  },
  splitPersonAvatarText: {
    ...Typography.labelMedium,
    color: Colors.primary.onContainer,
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
    fontWeight: "700",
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
});
