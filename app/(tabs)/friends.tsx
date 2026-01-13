import { Avatar } from "@/components/ui/Avatar";
import { GradientButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/CustomDialog";
import { Card } from "@/components/ui/GlassCard";
import { SearchInput } from "@/components/ui/Input";
import { Colors, Shape, Spacing, Typography } from "@/constants/theme";
import { useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { useSettingsStore } from "@/store/settings-store";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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

export default function PeopleScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<TabType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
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
  } = useFriendsStore();

  const { contacts, addContact, deleteContact, loading: contactsLoading } = useContactsStore();
  const { formatCurrency } = useSettingsStore();

  const onRefresh = async () => {
    setRefreshing(true);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    setRefreshing(false);
  };

  const handleSearch = (query: string) => {
    setSearchQuery(query);
    if (query.length >= 2) {
      searchUsers(query);
    } else {
      clearSearch();
    }
  };

  // Combine friends and contacts into unified list
  const allPeople = useMemo<Person[]>(() => {
    // Deduplicate friends by uid in case of duplicate friendship documents
    const uniqueFriends = friends.filter(
      (f, index, self) => index === self.findIndex((t) => t.uid === f.uid)
    );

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
        <Animated.View entering={FadeInDown} style={styles.selectionHeader}>
          <TouchableOpacity onPress={cancelSelection} style={styles.cancelBtn}>
            <Ionicons name="close" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.selectionText}>{selectedIds.size} selected</Text>
          <TouchableOpacity
            onPress={() => setShowDeleteConfirm(true)}
            style={styles.deleteBtn}
          >
            <Ionicons name="trash" size={20} color={Colors.expense} />
          </TouchableOpacity>
        </Animated.View>
      ) : (
        <Animated.View entering={FadeInDown.delay(100)} style={styles.header}>
          <Text style={styles.title}>People</Text>
          <TouchableOpacity
            style={styles.addBtnRed}
            onPress={() => setShowAddContactModal(true)}
          >
            <Ionicons name="add" size={24} color="#FFF" />
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* Search */}
      <View style={styles.searchContainer}>
        <SearchInput
          placeholder="Search people or find users..."
          value={searchQuery}
          onChangeText={handleSearch}
          onClear={() => {
            setSearchQuery("");
            clearSearch();
          }}
        />
      </View>

      {/* Tabs */}
      <View style={styles.tabsWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabs}
        >
          {(["all", "friends", "contacts", "requests"] as TabType[]).map(
            (tab) => (
              <TouchableOpacity
                key={tab}
                onPress={() => setActiveTab(tab)}
                style={[styles.tab, activeTab === tab && styles.tabActive]}
              >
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
        </ScrollView>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary.main}
          />
        }
      >
        {/* Search Results (when searching) */}
        {searchQuery.length >= 2 && activeTab !== "requests" && (
          <Animated.View entering={FadeInDown} style={styles.section}>
            <Text style={styles.sectionTitle}>Search Results</Text>
            {searchLoading ? (
              <ActivityIndicator
                color={Colors.primary.main}
                style={styles.loader}
              />
            ) : searchResults.length > 0 ? (
              searchResults.map((user) => {
                // Check if already a friend
                const isAlreadyFriend = friends.some((f) => f.uid === user.uid);
                // Check if request already sent
                const isRequestPending = outgoingRequests.some(
                  (r) => r.toUid === user.uid
                );
                // Check if they sent us a request
                const hasIncomingRequest = incomingRequests.some(
                  (r) => r.fromUid === user.uid
                );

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
                  <Card key={user.uid} variant="outlined" style={styles.card}>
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
              <Card variant="outlined" style={styles.emptyCard}>
                <Ionicons
                  name="search-outline"
                  size={32}
                  color={Colors.text.muted}
                />
                <Text style={styles.emptyText}>No users found</Text>
              </Card>
            )}
          </Animated.View>
        )}

        {/* Requests Tab */}
        {activeTab === "requests" ? (
          <>
            {/* Incoming */}
            <Text style={styles.sectionTitle}>Incoming Requests</Text>
            {incomingRequests.length === 0 ? (
              <Card variant="outlined" style={styles.emptyCard}>
                <Ionicons
                  name="mail-outline"
                  size={48}
                  color={Colors.text.muted}
                />
                <Text style={styles.emptyText}>No pending requests</Text>
              </Card>
            ) : (
              incomingRequests.map((request) => (
                <Card key={request.id} variant="outlined" style={styles.card}>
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
                  <Card key={request.id} variant="outlined" style={styles.card}>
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
          <Card variant="outlined" style={styles.emptyCard}>
            <Ionicons
              name="people-outline"
              size={48}
              color={Colors.text.muted}
            />
            <Text style={styles.emptyText}>
              {activeTab === "all"
                ? "No people yet"
                : activeTab === "friends"
                ? "No friends yet"
                : "No contacts yet"}
            </Text>
            <Text style={styles.emptySubtext}>
              {activeTab === "friends"
                ? "Search for users to add them as friends"
                : "Add contacts to track offline debts"}
            </Text>
          </Card>
        ) : (
          displayPeople.map((person) => (
            <PersonCard
              key={`${person.type}-${person.id}`}
              person={person}
              formatCurrency={formatCurrency}
              onPress={() => handlePersonPress(person)}
              onLongPress={() => handleLongPress(person)}
              isSelected={selectedIds.has(person.id)}
              selectionMode={selectionMode}
            />
          ))
        )}
      </ScrollView>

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

      {/* Add Modal */}
      <Modal visible={showAddModal} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowAddModal(false)}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add Person</Text>

            <TouchableOpacity
              style={styles.modalOption}
              onPress={() => {
                setShowAddModal(false);
                setActiveTab("all");
                // Focus search - user can search for friends
              }}
            >
              <View
                style={[
                  styles.modalIconBox,
                  { backgroundColor: Colors.primary.main + "20" },
                ]}
              >
                <Ionicons
                  name="person-add"
                  size={24}
                  color={Colors.primary.main}
                />
              </View>
              <View style={styles.modalOptionText}>
                <Text style={styles.modalOptionTitle}>Add Friend</Text>
                <Text style={styles.modalOptionDesc}>Search for app users</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalOption}
              onPress={() => {
                setShowAddModal(false);
                setShowAddContactModal(true);
              }}
            >
              <View
                style={[
                  styles.modalIconBox,
                  { backgroundColor: Colors.secondary.main + "20" },
                ]}
              >
                <Ionicons
                  name="person-circle"
                  size={24}
                  color={Colors.secondary.main}
                />
              </View>
              <View style={styles.modalOptionText}>
                <Text style={styles.modalOptionTitle}>Add Contact</Text>
                <Text style={styles.modalOptionDesc}>
                  Manual entry for offline debts
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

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

// Person Card Component
function PersonCard({
  person,
  formatCurrency,
  onPress,
  onLongPress,
  isSelected,
  selectionMode,
}: {
  person: Person;
  formatCurrency: (n: number) => string;
  onPress: () => void;
  onLongPress?: () => void;
  isSelected?: boolean;
  selectionMode?: boolean;
}) {
  const isPositive = person.balance > 0;
  const isNegative = person.balance < 0;

  return (
    <TouchableOpacity onPress={onPress} onLongPress={onLongPress} delayLongPress={400}>
      <Card variant="filled" style={[styles.card, isSelected && styles.cardSelected]}>
        <View style={styles.cardRow}>
          <View style={styles.userInfo}>
            <Avatar
              name={person.name}
              size="md"
              imageUrl={person.avatarUrl}
              color={person.avatarColor}
            />
            <View style={styles.userText}>
              <View style={styles.nameRow}>
                <Text style={styles.userName}>{person.name}</Text>
                <View
                  style={[
                    styles.typeBadge,
                    person.type === "friend"
                      ? { backgroundColor: Colors.primary.main + "20" }
                      : { backgroundColor: Colors.secondary.main + "20" },
                  ]}
                >
                  <Text
                    style={[
                      styles.typeText,
                      person.type === "friend"
                        ? { color: Colors.primary.main }
                        : { color: Colors.secondary.main },
                    ]}
                  >
                    {person.type === "friend" ? "Friend" : "Contact"}
                  </Text>
                </View>
              </View>
              <Text style={styles.userHandle}>
                {person.type === "friend"
                  ? `@${person.username}`
                  : person.phone || "No phone"}
              </Text>
            </View>
          </View>
          <View style={styles.balanceContainer}>
            <Text
              style={[
                styles.balanceAmount,
                isPositive && { color: Colors.income },
                isNegative && { color: Colors.expense },
              ]}
            >
              {isPositive ? "+" : isNegative ? "-" : ""}
              {formatCurrency(Math.abs(person.balance))}
            </Text>
            <Text style={styles.balanceLabel}>
              {isPositive ? "owes you" : isNegative ? "you owe" : "settled"}
            </Text>
          </View>
        </View>
      </Card>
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
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Contact</Text>
              <TouchableOpacity onPress={onClose}>
                <Ionicons name="close" size={24} color={Colors.text.primary} />
              </TouchableOpacity>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter name"
                placeholderTextColor={Colors.text.muted}
                value={name}
                onChangeText={setName}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Phone (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Phone number"
                placeholderTextColor={Colors.text.muted}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Email (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Email address"
                placeholderTextColor={Colors.text.muted}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <GradientButton
              title="Add Contact"
              onPress={handleAdd}
              loading={loading}
              style={{ marginTop: Spacing.lg }}
            />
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
    ...Typography.headlineLarge,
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
    backgroundColor: Colors.expense + "20",
    borderRadius: Shape.md,
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surface.container,
    alignItems: "center",
    justifyContent: "center",
  },
  addBtnRed: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255, 0, 84, 0.8)",
    borderWidth: 1,
    borderColor: "rgba(255, 0, 84, 0.4)",
    alignItems: "center",
    justifyContent: "center",
    // Glassmorphic shadow
    shadowColor: "#FF0054",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  searchContainer: {
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
  },
  tabsWrapper: {
    height: 48,
    marginBottom: Spacing.md,
  },
  tabs: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    alignItems: "center",
    height: 48,
  },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderRadius: Shape.full,
    backgroundColor: Colors.surface.container,
    gap: Spacing.xs,
    height: 36,
  },
  tabActive: {
    backgroundColor: Colors.primary.main,
  },
  tabText: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
  },
  tabTextActive: {
    color: "#FFFFFF",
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
    color: "#FFFFFF",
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
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  loader: {
    paddingVertical: Spacing.xl,
  },
  card: {
    marginBottom: Spacing.sm,
  },
  cardSelected: {
    borderWidth: 2,
    borderColor: Colors.primary.main,
    backgroundColor: Colors.primary.main + "10",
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
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  typeText: {
    ...Typography.labelSmall,
    fontSize: 10,
    fontWeight: "600",
  },
  balanceContainer: {
    alignItems: "flex-end",
  },
  balanceAmount: {
    ...Typography.titleMedium,
    color: Colors.text.muted,
    fontWeight: "600",
  },
  balanceLabel: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  actionBtn: {
    backgroundColor: Colors.primary.main,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.md,
  },
  actionBtnDisabled: {
    backgroundColor: Colors.surface.containerHigh,
  },
  actionBtnText: {
    ...Typography.labelMedium,
    color: "#FFFFFF",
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
    borderRadius: Shape.md,
    alignItems: "center",
  },
  acceptBtnText: {
    ...Typography.labelMedium,
    color: "#FFFFFF",
  },
  declineBtn: {
    flex: 1,
    backgroundColor: Colors.surface.container,
    paddingVertical: Spacing.sm,
    borderRadius: Shape.md,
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
    backgroundColor: Colors.warning + "20",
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
  modalContent: {
    backgroundColor: Colors.surface.container,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  modalTitle: {
    ...Typography.titleLarge,
    color: Colors.text.primary,
    textAlign: "center",
    marginBottom: Spacing.xl,
  },
  modalOption: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.lg,
    marginBottom: Spacing.md,
  },
  modalIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  modalOptionText: {
    marginLeft: Spacing.lg,
  },
  modalOptionTitle: {
    ...Typography.bodyLarge,
    color: Colors.text.primary,
    fontWeight: "600",
  },
  modalOptionDesc: {
    ...Typography.bodySmall,
    color: Colors.text.muted,
  },
  // Add Contact Modal
  addContactModal: {
    backgroundColor: Colors.surface.container,
    borderTopLeftRadius: Shape.xxl,
    borderTopRightRadius: Shape.xxl,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  inputGroup: {
    marginBottom: Spacing.lg,
  },
  inputLabel: {
    ...Typography.labelMedium,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  input: {
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    ...Typography.bodyMedium,
    color: Colors.text.primary,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
});
