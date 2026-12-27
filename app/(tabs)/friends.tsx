import { Avatar } from "@/components/ui/Avatar";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { Card } from "@/components/ui/GlassCard";
import { SearchInput } from "@/components/ui/Input";
import {
    Colors,
    Group,
    GroupPosition,
    Shape,
    Spacing,
    Typography,
    groupPositionFor,
    groupedCorners,
    groupedCornersH,
} from "@/constants/theme";
import { useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { useSettingsStore } from "@/store/settings-store";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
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

import { useSafeAreaInsets } from "react-native-safe-area-context";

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
  return <View style={styles.personSeparator} />;
}

export default function PeopleScreen() {
  const insets = useSafeAreaInsets();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const [activeTab, setActiveTab] = useState<TabType>(section === "requests" ? "requests" : "all");

  useEffect(() => {
    if (section === "requests") {
      setActiveTab("requests");
      router.setParams({ section: undefined });
    }
  }, [section]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddContactModal, setShowAddContactModal] = useState(false);
  // Selection mode state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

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
    if (query.length < 2 || activeTab === "requests") return;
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
    <View style={[styles.container, { paddingTop: insets.top }]}>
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
      <View style={styles.searchContainer}>
        <SearchInput
          accessibilityLabel="Search people"
          placeholder="Search people or find users"
          value={searchQuery}
          onChangeText={setSearchQuery}
          onClear={() => {
            setSearchQuery("");
            clearSearch();
          }}
        />
      </View>

      {/* Tabs — M3E connected button group (like home Quick/Settle/Stats) */}
      <View style={styles.tabsWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabs}
        >
          <View style={styles.tabGroup}>
            {(["all", "friends", "contacts", "requests"] as TabType[]).map(
              (tab, i, arr) => (
                <TouchableOpacity
                  key={tab}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: activeTab === tab }}
                  onPress={() => setActiveTab(tab)}
                  style={[
                    styles.tab,
                    groupedCornersH(groupPositionFor(i, arr.length)),
                    activeTab === tab && styles.tabActive,
                  ]}
                >
                  {activeTab === tab && (
                    <MaterialCommunityIcons
                      name="check"
                      size={16}
                      color={Colors.secondary.onContainer}
                    />
                  )}
                  <Text
                    style={[
                      styles.tabText,
                      activeTab === tab && styles.tabTextActive,
                    ]}
                  >
                    {tab === "all"
                      ? `All (${allPeople.length})`
                      : tab === "friends"
                      ? `Friends (${friends.length})`
                      : tab === "contacts"
                      ? `Contacts (${contacts.length})`
                      : `Requests`}
                  </Text>
                  {tab === "requests" && incomingRequests.length > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>
                        {incomingRequests.length}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              )
            )}
          </View>
        </ScrollView>
      </View>

      <FlatList
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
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
        {/* Search Results (when searching) */}
        {searchQuery.length >= 2 && activeTab !== "requests" && (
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
                            if (request) acceptRequest(request.id);
                          } else if (!buttonDisabled) {
                            sendFriendRequest(user);
                          }
                        }}
                        disabled={isAlreadyFriend || isRequestPending}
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
            <Text style={styles.sectionTitle}>Incoming Requests</Text>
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
                      onPress={() => acceptRequest(request.id)}
                    >
                      <Text style={styles.acceptBtnText}>Accept</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.declineBtn}
                      onPress={() => rejectRequest(request.id)}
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
                <Text style={[styles.sectionTitle, { marginTop: Spacing.xl }]}>
                  Sent Requests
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
  const isPositive = person.balance > 0;
  const isNegative = person.balance < 0;
  const balanceColor = isPositive
    ? Colors.income
    : isNegative
    ? Colors.expense
    : Colors.text.muted;

  return (
    <TouchableOpacity
      accessibilityRole="button"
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
          <View style={styles.personMetaRow}>
            <View style={styles.typeBadge}>
              <View
                style={[
                  styles.typeDot,
                  {
                    backgroundColor:
                      person.type === "friend"
                        ? Colors.primary.main
                        : Colors.secondary.main,
                  },
                ]}
              />
              <Text style={styles.typeText}>
                {person.type === "friend" ? "Friend" : "Private contact"}
              </Text>
            </View>
            <Text style={styles.personHandle} numberOfLines={1}>
              {person.type === "friend"
                ? `@${person.username}`
                : person.phone || "No phone"}
            </Text>
          </View>
        </View>

        <View style={styles.balanceContainer}>
          {person.balance !== 0 && <Text style={[styles.balanceAmount, { color: balanceColor }]}>
            {formatCurrency(Math.abs(person.balance))}
          </Text>}
          <Text style={[styles.balanceLabel, { color: balanceColor }]}>
            {isPositive ? "Owes you" : isNegative ? "You owe" : "Settled up"}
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
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  const handleAdd = async () => {
    if (!name.trim()) {
      Alert.alert("Error", "Name is required");
      return;
    }
    await onAdd(
      name.trim(),
      phone.trim() || undefined,
      email.trim() || undefined
    );
    setName("");
    setPhone("");
    setEmail("");
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.addContactModal}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Contact</Text>
              <TouchableOpacity onPress={onClose} style={styles.modalCloseBtn}>
                <MaterialCommunityIcons name="close" size={22} color={Colors.text.primary} />
              </TouchableOpacity>
            </View>

            {/* Hero — who you're adding */}
            <View style={styles.addContactHero}>
              <View style={styles.addContactHeroIcon}>
                <MaterialCommunityIcons
                  name="account-plus"
                  size={28}
                  color={Colors.primary.onContainer}
                />
              </View>
              <Text style={styles.addContactHeroText}>
                Track debts with someone who isn&apos;t on the app
              </Text>
            </View>

            {/* Inputs — vertical connected group */}
            <View style={styles.inputStack}>
              <View style={[styles.inputRow, groupedCorners("first")]}>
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
                  onChangeText={setName}
                />
              </View>

              <View style={[styles.inputRow, groupedCorners("middle")]}>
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
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                />
              </View>

              <View style={[styles.inputRow, groupedCorners("last")]}>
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
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>
            </View>

            <TouchableOpacity
              style={[
                styles.addContactSubmit,
                (loading || !name.trim()) && { opacity: 0.38 },
              ]}
              disabled={loading || !name.trim()}
              onPress={handleAdd}
            >
              <MaterialCommunityIcons
                name="check"
                size={20}
                color={Colors.primary.onMain}
              />
              <Text style={styles.addContactSubmitText}>
                {loading ? "Adding…" : "Add Contact"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  title: {
    ...Typography.pageTitle,
    color: Colors.text.primary,
  },
  // Selection mode styles
  selectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surface.container,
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
  // M3E connected group — solid tonal segments, 3px seams, big outer corners
  tabGroup: {
    flexDirection: "row",
    gap: 3,
  },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.surface.container,
    gap: Spacing.xs,
    height: 44,
  },
  tabActive: {
    backgroundColor: Colors.secondary.container,
  },
  tabText: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  tabTextActive: {
    color: Colors.secondary.onContainer,
    fontWeight: "700",
  },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.expense,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  badgeText: {
    ...Typography.labelSmall,
    color: Colors.primary.onMain,
    fontWeight: "700",
    fontSize: 10,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 120,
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
  personMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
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
  typeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Shape.full,
    borderWidth: 1,
    borderColor: Colors.outline,
    backgroundColor: 'transparent',
  },
  typeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  typeText: {
    ...Typography.labelSmall,
    fontSize: 10,
    fontWeight: "600",
    color: Colors.text.muted,
  },
  balanceContainer: {
    alignItems: "flex-end",
    gap: 2,
  },
  balanceAmount: {
    ...Typography.titleMedium,
    fontWeight: "800",
  },
  balanceLabel: {
    ...Typography.labelSmall,
    opacity: 0.8,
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
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "flex-end",
  },
  modalTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    fontWeight: "700",
  },
  // Add Contact Modal — M3E bottom sheet
  addContactModal: {
    backgroundColor: Colors.surface.containerHigh,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  modalHandle: {
    width: 32,
    height: 4,
    backgroundColor: Colors.outlineVariant,
    borderRadius: Shape.full,
    alignSelf: "center",
    marginBottom: Spacing.md,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.containerHighest,
    alignItems: "center",
    justifyContent: "center",
  },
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
  },
  input: {
    flex: 1,
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    paddingVertical: Spacing.lg,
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
});
