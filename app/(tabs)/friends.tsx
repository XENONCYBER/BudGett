import { ChromeContent, ScrollHeader, useScrollChrome } from "@/components/navigation/ScrollChrome";
import { ConnectedSegments } from "@/components/ui/ConnectedSegments";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { useFinanceAction } from "@/components/finance/useFinanceAction";
import { Avatar } from "@/components/ui/Avatar";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { Card } from "@/components/ui/GlassCard";
import { SearchInput } from "@/components/ui/Input";
import {
    Group,
    GroupPosition,
    Shape,
    Spacing,
    Typography,
    groupPositionFor,
    groupedCorners,
} from "@/constants/theme";
import { useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { useSettingsStore } from "@/store/settings-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";


import { useShallow } from "zustand/react/shallow";

type TabType = "all" | "friends" | "contacts" | "requests";

// Unified person type for display
interface Person {
  id: string;
  type: "friend" | "contact";
  name: string;
  username?: string;
  phone?: string;
  avatarUrl?: string;
  avatarColor?: string;
  balance: number;
}

function PersonSeparator() {
  const styles = useStyles();
  return <View style={styles.personSeparator} />;
}

export default function PeopleScreen() {
  const Colors = useColors();
  const styles = useStyles();
  const chrome = useScrollChrome(true);
  const { section } = useLocalSearchParams<{ section?: string }>();
  const [activeTab, setActiveTab] = useState<TabType>(section === "requests" ? "requests" : "all");
  const [previousSection, setPreviousSection] = useState(section);
  if (previousSection !== section) {
    setPreviousSection(section);
    if (section === "requests") setActiveTab("requests");
  }

  useEffect(() => {
    if (section === "requests") router.setParams({ section: undefined });
  }, [section]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddContactModal, setShowAddContactModal] = useState(false);
  // Selection mode state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const { busy: requestBusy, error: requestError, run: runRequest } = useFinanceAction();

  const {
    friends,
    incomingRequests,
    outgoingRequests,
    searchResults,
    searchLoading,
    searchUsers,
    clearSearch,
    acceptRequest,
    rejectRequest,
    sendFriendRequest,
    deleteFriend,
  } = useFriendsStore(useShallow((s) => ({
    friends: s.friends,
    incomingRequests: s.incomingRequests,
    outgoingRequests: s.outgoingRequests,
    searchResults: s.searchResults,
    searchLoading: s.searchLoading,
    searchUsers: s.searchUsers,
    clearSearch: s.clearSearch,
    acceptRequest: s.acceptRequest,
    rejectRequest: s.rejectRequest,
    sendFriendRequest: s.sendFriendRequest,
    deleteFriend: s.deleteFriend,
  })));

  const { contacts, addContact, deleteContact, loading: contactsLoading } = useContactsStore(
    useShallow((s) => ({ contacts: s.contacts, addContact: s.addContact, deleteContact: s.deleteContact, loading: s.loading })),
  );
  const currency = useSettingsStore((s) => s.currency);
  const formatCurrency = useSettingsStore((s) => s.formatCurrency);

  useEffect(() => {
    clearSearch();
    const query = searchQuery.trim();
    if (query.length < 2 || activeTab === "requests" || activeTab === "contacts") return;
    const timer = setTimeout(() => void searchUsers(query), 250);
    return () => {
      clearTimeout(timer);
      clearSearch();
    };
  }, [activeTab, searchQuery, searchUsers, clearSearch]);

  // Combine friends and contacts into unified list
  const allPeople = useMemo<Person[]>(() => {
    // Deduplicate friends by uid in case of duplicate friendship documents
    const friendsByUid = new Map<string, (typeof friends)[number]>();
    friends.forEach((f) => {
      if (!friendsByUid.has(f.uid)) friendsByUid.set(f.uid, f);
    });
    const uniqueFriends = Array.from(friendsByUid.values());

    const friendsAsPeople: Person[] = uniqueFriends.map((f) => ({
      id: f.uid,
      type: "friend" as const,
      name: f.displayName,
      username: f.username,
      avatarUrl: f.avatarUrl,
      balance: f.balance,
    }));

    const contactsAsPeople: Person[] = contacts.map((c) => ({
      id: c.id,
      type: "contact" as const,
      name: c.name,
      phone: c.phone,
      avatarColor: c.avatarColor,
      balance: c.balance,
    }));

    return [...friendsAsPeople, ...contactsAsPeople].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [friends, contacts]);

  // Filter by active tab
  const displayPeople = useMemo(() => {
    let filtered = allPeople;

    if (activeTab === "friends") {
      filtered = allPeople.filter((p) => p.type === "friend");
    } else if (activeTab === "contacts") {
      filtered = allPeople.filter((p) => p.type === "contact");
    }

    // Apply search
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(query) ||
          p.username?.toLowerCase().includes(query)
      );
    }

    return filtered;
  }, [allPeople, activeTab, searchQuery]);

  // O(1) lookup sets for search results
  const friendUids = useMemo(
    () => new Set(friends.map((f) => f.uid)),
    [friends]
  );
  const outgoingUids = useMemo(
    () => new Set(outgoingRequests.map((r) => r.toUid)),
    [outgoingRequests]
  );
  const incomingUids = useMemo(
    () => new Set(incomingRequests.map((r) => r.fromUid)),
    [incomingRequests]
  );

  const handlePersonPress = (person: Person) => {
    if (selectionMode) {
      // Toggle selection in selection mode
      const newSelected = new Set(selectedIds);
      if (newSelected.has(person.id)) {
        newSelected.delete(person.id);
      } else {
        newSelected.add(person.id);
      }
      setSelectedIds(newSelected);
      // Exit selection mode if nothing selected
      if (newSelected.size === 0) {
        setSelectionMode(false);
      }
    } else {
      router.push({
        pathname: "/person/[id]",
        params: { id: person.id, type: person.type },
      });
    }
  };

  const handleLongPress = (person: Person) => {
    if (!selectionMode) {
      setSelectionMode(true);
      setSelectedIds(new Set([person.id]));
    }
  };

  const cancelSelection = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const handleDeleteSelected = async () => {
    setDeleteLoading(true);
    try {
      for (const id of Array.from(selectedIds)) {
        const person = allPeople.find((p) => p.id === id);
        if (person?.type === "contact") {
          await deleteContact(id);
        } else if (person?.type === "friend") {
          await deleteFriend(id);
        }
      }
      cancelSelection();
    } catch (error) {
      console.error("Delete failed:", error);
      Alert.alert("Error", "Failed to delete some items");
    } finally {
      setDeleteLoading(false);
      setShowDeleteConfirm(false);
    }
  };

  return (
    <View style={styles.container}>
      <ChromeContent chrome={chrome}>
        <FlatList
          onScroll={chrome.onScroll} scrollEventThrottle={32}
          style={styles.scrollView}
          contentContainerStyle={[styles.scrollContent, { paddingTop: chrome.headerHeight, paddingBottom: chrome.bottomPadding }]}
          data={activeTab === "requests" ? [] : displayPeople}
          keyExtractor={(person) => `${person.type}-${person.id}`}
          extraData={currency}
          ItemSeparatorComponent={PersonSeparator}
          renderItem={({ item: person, index }) => (
            <PersonCard
              person={person}
              formatCurrency={formatCurrency}
              onPress={() => handlePersonPress(person)}
              onLongPress={() => handleLongPress(person)}
              isSelected={selectedIds.has(person.id)}
              selectionMode={selectionMode}
              groupPosition={groupPositionFor(index, displayPeople.length)}
            />
        )}
        ListHeaderComponent={<>
        {!!requestError && <Text accessibilityLiveRegion="polite" style={styles.requestError}>{requestError}</Text>}
        {/* Search Results (when searching) */}
        {searchQuery.length >= 2 && (activeTab === "all" || activeTab === "friends") && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Search Results</Text>
            {searchLoading ? (
              <ActivityIndicator
                color={Colors.primary.main}
                style={styles.loader}
              />
            ) : searchResults.length > 0 ? (
              searchResults.map((user) => {
                // Check if already a friend
                const isAlreadyFriend = friendUids.has(user.uid);
                // Check if request already sent
                const isRequestPending = outgoingUids.has(user.uid);
                // Check if they sent us a request
                const hasIncomingRequest = incomingUids.has(user.uid);

                const buttonDisabled =
                  isAlreadyFriend || isRequestPending || hasIncomingRequest;
                const buttonText = isAlreadyFriend
                  ? "Friends"
                  : isRequestPending
                  ? "Pending"
                  : hasIncomingRequest
                  ? "Accept"
                  : "Add";

                return (
                  <Card key={user.uid} variant="filled" style={styles.card}>
                    <View style={styles.cardRow}>
                      <View style={styles.userInfo}>
                        <Avatar name={user.displayName} size="md" />
                        <View style={styles.userText}>
                          <Text style={styles.userName}>
                            {user.displayName}
                          </Text>
                          <Text style={styles.userHandle}>
                            @{user.username}
                          </Text>
                        </View>
                      </View>
                      <TouchableOpacity
                        style={[
                          styles.actionBtn,
                          buttonDisabled &&
                            !hasIncomingRequest &&
                            styles.actionBtnDisabled,
                        ]}
                        onPress={() => {
                          if (hasIncomingRequest) {
                            const request = incomingRequests.find(
                              (r) => r.fromUid === user.uid
                            );
                            if (request) void runRequest(() => acceptRequest(request.id));
                          } else if (!buttonDisabled) {
                            void runRequest(() => sendFriendRequest(user));
                          }
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`${buttonText} · ${user.displayName}`}
                        disabled={requestBusy || isAlreadyFriend || isRequestPending}
                      >
                        <Text
                          style={[
                            styles.actionBtnText,
                            buttonDisabled &&
                              !hasIncomingRequest &&
                              styles.actionBtnTextDisabled,
                          ]}
                        >
                          {buttonText}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </Card>
                );
              })
            ) : (
              <Card variant="filled" style={styles.emptyCard}>
                <MaterialCommunityIcons
                  name="magnify"
                  size={32}
                  color={Colors.text.muted}
                />
                <Text style={styles.emptyText}>No users found</Text>
              </Card>
            )}
          </View>
        )}

        {/* Requests Tab */}
        {activeTab === "requests" ? (
          <>
            {/* Incoming */}
            <Text accessibilityRole="header" style={styles.sectionTitle}>Incoming requests</Text>
            {incomingRequests.length === 0 ? (
              <Card variant="filled" style={styles.emptyCard}>
                <MaterialCommunityIcons
                  name="email-outline"
                  size={48}
                  color={Colors.text.muted}
                />
                <Text style={styles.emptyText}>No pending requests</Text>
              </Card>
            ) : (
              incomingRequests.map((request) => (
                <Card key={request.id} variant="filled" style={styles.card}>
                  <View style={styles.userInfo}>
                    <Avatar name={request.fromDisplayName} size="md" />
                    <View style={styles.userText}>
                      <Text style={styles.userName}>
                        {request.fromDisplayName}
                      </Text>
                      <Text style={styles.userHandle}>
                        @{request.fromUsername}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.requestActions}>
                    <TouchableOpacity
                      style={styles.acceptBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Accept request from ${request.fromDisplayName}`}
                      disabled={requestBusy}
                      onPress={() => void runRequest(() => acceptRequest(request.id))}
                    >
                      <Text style={styles.acceptBtnText}>Accept</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.declineBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Decline request from ${request.fromDisplayName}`}
                      disabled={requestBusy}
                      onPress={() => void runRequest(() => rejectRequest(request.id))}
                    >
                      <Text style={styles.declineBtnText}>Decline</Text>
                    </TouchableOpacity>
                  </View>
                </Card>
              ))
            )}

            {/* Outgoing */}
            {outgoingRequests.length > 0 && (
              <>
                <Text accessibilityRole="header" style={[styles.sectionTitle, { marginTop: Spacing.xl }]}>
                  Sent requests
                </Text>
                {outgoingRequests.map((request) => (
                  <Card key={request.id} variant="filled" style={styles.card}>
                    <View style={styles.cardRow}>
                      <View style={styles.userInfo}>
                        <Avatar name={request.toUsername || "User"} size="md" />
                        <View style={styles.userText}>
                          <Text style={styles.userName}>
                            @{request.toUsername}
                          </Text>
                          <Text style={styles.userHandle}>Pending...</Text>
                        </View>
                      </View>
                      <View style={styles.pendingBadge}>
                        <Text style={styles.pendingText}>Pending</Text>
                      </View>
                    </View>
                  </Card>
                ))}
              </>
            )}
          </>
        ) : displayPeople.length === 0 ? (
          <Card variant="filled" style={styles.emptyCard}>
            <MaterialCommunityIcons
              name="account-group-outline"
              size={48}
              color={Colors.text.muted}
            />
            <Text style={styles.emptyText}>
              {searchQuery.trim() ? "No matching people" : activeTab === "all"
                ? "No people yet"
                : activeTab === "friends"
                ? "No friends yet"
                : "No contacts yet"}
            </Text>
            <Text style={styles.emptySubtext}>
              {searchQuery.trim() ? "Try another name or username." : activeTab === "friends"
                ? "Search for a Budgett username to add a friend."
                : "Add a private contact to track a balance."}
            </Text>
          </Card>
        ) : null}
        </>}
      />
      </ChromeContent>
      <ScrollHeader chrome={chrome}>
        {/* Header - Normal or Selection Mode */}
        {selectionMode ? (
          <View style={styles.selectionHeader}>
            <TouchableOpacity onPress={cancelSelection} style={styles.cancelBtn}>
              <MaterialCommunityIcons name="close" size={24} color={Colors.text.primary} />
            </TouchableOpacity>
            <Text style={styles.selectionText}>{selectedIds.size} selected</Text>
            <TouchableOpacity
              onPress={() => setShowDeleteConfirm(true)}
              style={styles.deleteBtn}
            >
              <MaterialCommunityIcons name="delete" size={20} color={Colors.expense} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>People</Text>
            <TouchableOpacity
              style={styles.addBtnRed}
              accessibilityRole="button"
              accessibilityLabel="Settlements"
              onPress={() => router.push("/settle")}
            >
              <MaterialCommunityIcons name="cash-check" size={22} color={Colors.primary.onContainer} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.addBtnRed}
              accessibilityRole="button"
              accessibilityLabel="Add private contact"
              onPress={() => setShowAddContactModal(true)}
            >
              <MaterialCommunityIcons
                name="account-plus"
                size={22}
                color={Colors.primary.onContainer}
              />
            </TouchableOpacity>
          </View>
        )}

        {/* Search */}
        {activeTab !== "requests" && <View style={styles.searchContainer}>
          <SearchInput
            accessibilityLabel={activeTab === "contacts" ? "Search private contacts" : "Search people"}
            placeholder={activeTab === "contacts" ? "Search private contacts" : "Search people or find users"}
            value={searchQuery}
            onChangeText={setSearchQuery}
            onClear={() => {
              setSearchQuery("");
              clearSearch();
            }}
          />
        </View>}

        {/* Tabs — M3E connected button group (like home Quick/Settle/Stats) */}
        <View style={styles.tabsWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabs}
          >
            <ConnectedSegments items={[
              { value: "all", label: `All (${allPeople.length})` },
              { value: "friends", label: `Friends (${friends.length})` },
              { value: "contacts", label: `Private contacts (${contacts.length})` },
              { value: "requests", label: incomingRequests.length ? `Requests (${incomingRequests.length})` : "Requests" },
            ]} value={activeTab} onChange={setActiveTab} />
          </ScrollView>
        </View>

      </ScrollHeader>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        visible={showDeleteConfirm}
        title="Delete Selected?"
        message={`Delete ${selectedIds.size} selected ${selectedIds.size === 1 ? 'person' : 'people'}? This cannot be undone.`}
        confirmText="Delete"
        confirmColor={Colors.expense}
        onConfirm={handleDeleteSelected}
        onCancel={() => setShowDeleteConfirm(false)}
        loading={deleteLoading}
      />

      {/* Add Contact Modal */}
      <AddContactModal
        visible={showAddContactModal}
        onClose={() => setShowAddContactModal(false)}
        onAdd={async (name, phone, email) => {
          await addContact({ name, phone, email, avatarColor: "", balance: 0 });
          setShowAddContactModal(false);
        }}
        loading={contactsLoading}
      />
    </View>
  );
}

// Person Card — M3E grouped list item: tonal surface, connected corners,
// solid container chips (no alpha-tint glass)
function PersonCard({
  person,
  formatCurrency,
  onPress,
  onLongPress,
  isSelected,
  selectionMode,
  groupPosition = "single",
}: {
  person: Person;
  formatCurrency: (n: number) => string;
  onPress: () => void;
  onLongPress?: () => void;
  isSelected?: boolean;
  selectionMode?: boolean;
  groupPosition?: GroupPosition;
}) {
  const Colors = useColors();
  const styles = useStyles();
  const balance = Math.round(person.balance * 100) / 100;
  const isPositive = balance > 0;
  const isNegative = balance < 0;
  const balanceColor = isPositive
    ? Colors.income
    : isNegative
    ? Colors.expense
    : Colors.text.muted;
  const balanceLabel = isPositive ? `${person.name} owes you` : isNegative ? `You owe ${person.name}` : "Settled up";
  const subtitle = person.type === "friend" ? (person.username ? `@${person.username}` : undefined) : person.phone;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${person.name}, ${person.type === "friend" ? "friend" : "private contact"}, ${balanceLabel}${balance ? `, ${formatCurrency(Math.abs(balance))}` : ""}`}
      accessibilityState={{ selected: isSelected }}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      activeOpacity={0.8}
    >
      <View
        style={[
          styles.personCard,
          groupedCorners(groupPosition),
          isSelected && styles.personCardSelected,
        ]}
      >
        {/* Selection check */}
        {selectionMode && (
          <View
            style={[
              styles.selectCircle,
              isSelected && styles.selectCircleActive,
            ]}
          >
            {isSelected && (
              <MaterialCommunityIcons
                name="check"
                size={14}
                color={Colors.primary.onMain}
              />
            )}
          </View>
        )}

        <Avatar
          name={person.name}
          size="md"
          imageUrl={person.avatarUrl}
          color={person.avatarColor}
        />

        <View style={styles.personInfo}>
          <Text style={styles.personName} >
            {person.name}
          </Text>
          {!!subtitle && <Text style={styles.personHandle} numberOfLines={1}>{subtitle}</Text>}
        </View>

        <View style={styles.balanceContainer}>
          {balance !== 0 && <Text style={[styles.balanceAmount, { color: balanceColor }]}>
            {formatCurrency(Math.abs(balance))}
          </Text>}
          <Text style={[styles.balanceLabel, { color: balanceColor }]} numberOfLines={2}>
            {balanceLabel}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

// Add Contact Modal
function AddContactModal({
  visible,
  onClose,
  onAdd,
  loading,
}: {
  visible: boolean;
  onClose: () => void;
  onAdd: (name: string, phone?: string, email?: string) => Promise<void>;
  loading: boolean;
}) {
  const Colors = useColors();
  const styles = useStyles();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [focusedField, setFocusedField] = useState<"name" | "phone" | "email">();
  const [saving, setSaving] = useState(false);
  const [issue, setIssue] = useState("");
  const pending = useRef(false);
  const busy = loading || saving;
  const close = () => {
    if (pending.current) return;
    setIssue("");
    setFocusedField(undefined);
    onClose();
  };

  const handleAdd = async () => {
    if (pending.current || !name.trim()) return;
    pending.current = true;
    setSaving(true);
    setIssue("");
    try {
      await onAdd(name.trim(), phone.trim() || undefined, email.trim() || undefined);
      setName("");
      setPhone("");
      setEmail("");
    } catch {
      setIssue("Could not add the contact. Try again.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return (
    <OptionSheet visible={visible} title="Add Contact" tonal onClose={close} footer={
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Add Contact"
        style={[
          styles.addContactSubmit,
          (busy || !name.trim()) && { opacity: 0.38 },
        ]}
        disabled={busy || !name.trim()}
        onPress={handleAdd}
      >
        <MaterialCommunityIcons
          name="check"
          size={20}
          color={Colors.primary.onMain}
        />
        <Text style={styles.addContactSubmitText}>
          {saving ? "Adding…" : "Add Contact"}
        </Text>
      </TouchableOpacity>
    }>
      <View style={styles.contactForm}>
        {/* Hero — who you're adding */}
        <View style={styles.addContactHero}>
          <View style={styles.addContactHeroIcon}>
            <MaterialCommunityIcons
              name="account-plus"
              size={28}
              color={Colors.primary.onMain}
            />
          </View>
          <Text style={styles.addContactHeroText}>
            Track debts with someone who isn&apos;t on the app
          </Text>
        </View>

        {/* Inputs — vertical connected group */}
        <View style={styles.inputStack}>
          <View style={[styles.inputRow, groupedCorners("first"), focusedField === "name" && styles.inputFocused]}>
            <MaterialCommunityIcons
              name="account"
              size={20}
              color={Colors.text.secondary}
            />
            <TextInput
              style={styles.input}
              placeholder="Name *"
              placeholderTextColor={Colors.text.muted}
              value={name}
              accessibilityLabel="Name"
              editable={!busy}
              underlineColorAndroid="transparent"
              onFocus={() => setFocusedField("name")}
              onBlur={() => setFocusedField(undefined)}
              onChangeText={setName}
            />
          </View>

          <View style={[styles.inputRow, groupedCorners("middle"), focusedField === "phone" && styles.inputFocused]}>
            <MaterialCommunityIcons
              name="phone"
              size={20}
              color={Colors.text.secondary}
            />
            <TextInput
              style={styles.input}
              placeholder="Phone (optional)"
              placeholderTextColor={Colors.text.muted}
              value={phone}
              accessibilityLabel="Phone (optional)"
              editable={!busy}
              underlineColorAndroid="transparent"
              onFocus={() => setFocusedField("phone")}
              onBlur={() => setFocusedField(undefined)}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />
          </View>

          <View style={[styles.inputRow, groupedCorners("last"), focusedField === "email" && styles.inputFocused]}>
            <MaterialCommunityIcons
              name="email-outline"
              size={20}
              color={Colors.text.secondary}
            />
            <TextInput
              style={styles.input}
              placeholder="Email (optional)"
              placeholderTextColor={Colors.text.muted}
              value={email}
              accessibilityLabel="Email (optional)"
              editable={!busy}
              underlineColorAndroid="transparent"
              onFocus={() => setFocusedField("email")}
              onBlur={() => setFocusedField(undefined)}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>
        </View>
        {!!issue && <Text accessibilityRole="alert" style={styles.contactError}>{issue}</Text>}
      </View>
    </OptionSheet>
  );
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  contactForm: { gap: Spacing.md },
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  title: {
    ...Typography.pageTitle,
    color: Colors.text.primary,
    flex: 1,
  },
  // Selection mode styles
  selectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  cancelBtn: {
    padding: Spacing.xs,
  },
  selectionText: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  deleteBtn: {
    padding: Spacing.sm,
    backgroundColor: Colors.errorContainer,
    borderRadius: Shape.md,
  },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    backgroundColor: Colors.surface.containerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  addBtnRed: {
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    backgroundColor: Colors.primary.container,
    alignItems: "center",
    justifyContent: "center",
  },
  searchContainer: {
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
  },
  tabsWrapper: {
    height: 52,
    marginBottom: Spacing.md,
  },
  tabs: {
    paddingHorizontal: Spacing.lg,
    alignItems: "center",
    height: 52,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  section: {
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    ...Typography.titleLarge,
    fontWeight: "700",
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  requestError: {
    ...Typography.bodyMedium,
    color: Colors.error,
    marginBottom: Spacing.sm,
  },
  loader: {
    paddingVertical: Spacing.xl,
  },
  card: {
    marginBottom: Spacing.sm,
    borderRadius: Shape.lg,
  },
  personSeparator: { height: Group.gap },
  personCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.md,
    backgroundColor: Colors.surface.container,
  },
  personCardSelected: {
    backgroundColor: Colors.primary.container,
  },
  selectCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.outline,
    alignItems: "center",
    justifyContent: "center",
  },
  selectCircleActive: {
    backgroundColor: Colors.primary.main,
    borderColor: Colors.primary.main,
  },
  personInfo: {
    flex: 1,
    gap: 4,
  },
  personName: {
    ...Typography.titleMedium,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  personHandle: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    flexShrink: 1,
  },
  cardSelected: {
    backgroundColor: Colors.primary.container,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  userText: {
    marginLeft: Spacing.md,
    flex: 1,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  userName: {
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  userHandle: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  balanceContainer: {
    alignItems: "flex-end",
    maxWidth: "42%",
    gap: 2,
  },
  balanceAmount: {
    ...Typography.titleMedium,
    fontWeight: "800",
  },
  balanceLabel: {
    ...Typography.labelSmall,
    opacity: 0.8,
    textAlign: "right",
  },
  actionBtn: {
    backgroundColor: Colors.primary.main,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
  },
  actionBtnDisabled: {
    backgroundColor: Colors.surface.containerHigh,
  },
  actionBtnText: {
    ...Typography.labelMedium,
    color: Colors.primary.onMain,
  },
  actionBtnTextDisabled: {
    color: Colors.text.muted,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: Spacing.xxl,
  },
  emptyText: {
    ...Typography.bodyMedium,
    color: Colors.text.muted,
    marginTop: Spacing.md,
  },
  emptySubtext: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
    textAlign: "center",
  },
  requestActions: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  acceptBtn: {
    flex: 1,
    backgroundColor: Colors.primary.main,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
    alignItems: "center",
  },
  acceptBtnText: {
    ...Typography.labelMedium,
    color: Colors.primary.onMain,
  },
  declineBtn: {
    flex: 1,
    backgroundColor: Colors.surface.containerHigh,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.full,
    alignItems: "center",
  },
  declineBtnText: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  pendingBadge: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Shape.full,
    backgroundColor: Colors.warningContainer,
  },
  pendingText: {
    ...Typography.labelSmall,
    color: Colors.warning,
  },
  contactError: { ...Typography.bodyMedium, color: Colors.error },
  // Add Contact Modal — M3E bottom sheet
  addContactHero: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    backgroundColor: Colors.primary.container,
    borderRadius: Shape.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  addContactHeroIcon: {
    width: 48,
    height: 48,
    borderRadius: Shape.md,
    backgroundColor: Colors.primary.main,
    alignItems: "center",
    justifyContent: "center",
  },
  addContactHeroText: {
    ...Typography.bodyMedium,
    color: Colors.primary.onContainer,
    flex: 1,
  },
  // Inputs — vertical connected group
  inputStack: {
    gap: Group.gap,
    marginBottom: Spacing.lg,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    backgroundColor: Colors.surface.container,
    paddingHorizontal: Spacing.lg,
    borderWidth: 2,
    borderColor: "transparent",
  },
  inputFocused: { borderColor: Colors.primary.main },
  input: {
    flex: 1,
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    paddingVertical: Spacing.lg,
    outlineWidth: 0,
    outlineColor: "transparent",
  },
  addContactSubmit: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    backgroundColor: Colors.primary.main,
    borderRadius: Shape.full,
    paddingVertical: Spacing.lg,
  },
  addContactSubmitText: {
    ...Typography.labelLarge,
    color: Colors.primary.onMain,
    fontWeight: "700",
    fontSize: 16,
  },
}));
