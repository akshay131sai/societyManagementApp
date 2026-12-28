import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Avatar } from "../components/Avatar";
import { ApiError, api, resolveMediaUrl } from "../services/api";

const THEME = {
  bg: "#F5F3FF",
  surface: "#FFFFFF",
  surfaceAlt: "#F3F4F6",
  primary: "#4F46E5",
  primarySubtle: "#EEF2FF",
  accent: "#EC4899",
  text: "#1E1B4B",
  textMuted: "#6B7280",
  border: "#E0E7FF",
  success: "#059669",
  successSubtle: "#D1FAE5",
  danger: "#DC2626",
  dangerSubtle: "#FEE2E2",
};

interface FriendCardItem {
  request_id?: string;
  user_id: string;
  full_name: string;
  avatar_url?: string | null;
  bio?: string | null;
  interests?: string[];
  status?: string;
  created_at?: string;
}

interface FriendsOverview {
  incoming_requests: FriendCardItem[];
  outgoing_requests: FriendCardItem[];
  friends: FriendCardItem[];
  suggestions: FriendCardItem[];
}

interface PublicProfile {
  user_id: string;
  display_name: string;
  avatar_url?: string | null;
  bio?: string | null;
  interests?: string[];
  phone: string | null;
  email: string | null;
  date_of_birth: string | null;
  show_phone_publicly: boolean;
  show_email_publicly: boolean;
  show_dob_publicly: boolean;
}

type SubTab = "requests" | "suggestions" | "friends";

export function CommunityFriendsTab() {
  const [subTab, setSubTab] = useState<SubTab>("requests");
  const [data, setData] = useState<FriendsOverview>({
    incoming_requests: [],
    outgoing_requests: [],
    friends: [],
    suggestions: [],
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  // Friend details modal
  const [selectedProfile, setSelectedProfile] = useState<PublicProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get<FriendsOverview>("/social/friends/overview");
      setData(res);
    } catch (e) {
      Alert.alert(
        "Could not load friends",
        e instanceof ApiError ? e.message : "Please try again.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetails = async (userId: string, fallbackName: string) => {
    setSelectedProfile({
      user_id: userId,
      display_name: fallbackName,
      phone: null,
      email: null,
      date_of_birth: null,
      show_phone_publicly: false,
      show_email_publicly: false,
      show_dob_publicly: false,
    });
    setProfileLoading(true);
    try {
      const p = await api.get<PublicProfile>(`/social/profiles/${userId}`);
      setSelectedProfile(p);
    } catch (e) {
      Alert.alert(
        "Could not load profile",
        e instanceof ApiError ? e.message : "Please try again.",
      );
      setSelectedProfile(null);
    } finally {
      setProfileLoading(false);
    }
  };

  const handleSendRequest = async (userId: string) => {
    setBusyId(userId);
    try {
      await api.post("/social/friends/request", { receiver_id: userId });
      await load(true);
    } catch (e) {
      Alert.alert(
        "Request failed",
        e instanceof ApiError ? e.message : "Could not send friend request.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRespond = async (requestId: string, action: "ACCEPT" | "REJECT") => {
    setBusyId(requestId);
    try {
      await api.post(`/social/friends/${requestId}/respond`, { action });
      await load(true);
    } catch (e) {
      Alert.alert(
        "Action failed",
        e instanceof ApiError ? e.message : "Could not update friend request.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveOrCancel = (userId: string, name: string, label: string) => {
    Alert.alert(label, `${label} ${name}?`, [
      { text: "No", style: "cancel" },
      {
        text: "Yes",
        style: "destructive",
        onPress: () => {
          void (async () => {
            setBusyId(userId);
            try {
              await api.delete(`/social/friends/${userId}`);
              await load(true);
            } catch (e) {
              Alert.alert(
                "Action failed",
                e instanceof ApiError ? e.message : "Please try again.",
              );
            } finally {
              setBusyId(null);
            }
          })();
        },
      },
    ]);
  };

  const filterList = useCallback(
    (list: FriendCardItem[]) => {
      const q = search.trim().toLowerCase();
      if (!q) return list;
      return list.filter((i) => i.full_name.toLowerCase().includes(q));
    },
    [search],
  );

  const visibleFriends = useMemo(() => filterList(data.friends), [data.friends, filterList]);
  const visibleSuggestions = useMemo(
    () => filterList(data.suggestions),
    [data.suggestions, filterList],
  );

  return (
    <View style={styles.flex}>
      {/* Facebook-style Sub-Tabs */}
      <View style={styles.tabRow}>
        <SubPill
          label="Requests"
          count={data.incoming_requests.length}
          active={subTab === "requests"}
          onPress={() => setSubTab("requests")}
        />
        <SubPill
          label="Suggestions"
          count={data.suggestions.length}
          active={subTab === "suggestions"}
          onPress={() => setSubTab("suggestions")}
        />
        <SubPill
          label="All Friends"
          count={data.friends.length}
          active={subTab === "friends"}
          onPress={() => setSubTab("friends")}
        />
      </View>

      {subTab !== "requests" ? (
        <View style={styles.searchWrap}>
          <View style={styles.searchRow}>
            <Ionicons name="search" size={16} color={THEME.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search people by name…"
              placeholderTextColor={THEME.textMuted}
            />
          </View>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={THEME.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              colors={[THEME.primary]}
              tintColor={THEME.primary}
            />
          }
        >
          {subTab === "requests" ? (
            <>
              <Text style={styles.sectionTitle}>
                Friend Requests ({data.incoming_requests.length})
              </Text>
              {data.incoming_requests.length === 0 ? (
                <EmptyState
                  icon="person-add-outline"
                  title="No incoming requests"
                  hint="When someone sends you a friend request, it will appear here."
                />
              ) : (
                data.incoming_requests.map((item) => (
                  <View key={item.request_id} style={styles.card}>
                    <Pressable
                      style={styles.cardTop}
                      onPress={() => void openDetails(item.user_id, item.full_name)}
                    >
                      <Avatar
                        name={item.full_name}
                        imageUrl={resolveMediaUrl(item.avatar_url)}
                        size={52}
                      />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.name} numberOfLines={1}>
                          {item.full_name}
                        </Text>
                        <Text style={styles.meta} numberOfLines={1}>
                          {item.bio || "Tap to view profile details"}
                        </Text>
                      </View>
                    </Pressable>
                    <View style={styles.btnRow}>
                      <Pressable
                        style={styles.primaryBtn}
                        disabled={busyId === item.request_id}
                        onPress={() => void handleRespond(item.request_id!, "ACCEPT")}
                      >
                        <Text style={styles.primaryBtnText}>Confirm</Text>
                      </Pressable>
                      <Pressable
                        style={styles.secondaryBtn}
                        disabled={busyId === item.request_id}
                        onPress={() => void handleRespond(item.request_id!, "REJECT")}
                      >
                        <Text style={styles.secondaryBtnText}>Delete</Text>
                      </Pressable>
                    </View>
                  </View>
                ))
              )}

              {data.outgoing_requests.length > 0 ? (
                <>
                  <Text style={[styles.sectionTitle, { marginTop: 18 }]}>
                    Sent Requests ({data.outgoing_requests.length})
                  </Text>
                  {data.outgoing_requests.map((item) => (
                    <View key={item.user_id} style={styles.card}>
                      <Pressable
                        style={styles.cardTop}
                        onPress={() => void openDetails(item.user_id, item.full_name)}
                      >
                        <Avatar
                          name={item.full_name}
                          imageUrl={resolveMediaUrl(item.avatar_url)}
                          size={46}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.name} numberOfLines={1}>
                            {item.full_name}
                          </Text>
                          <Text style={styles.pendingText}>Request pending</Text>
                        </View>
                        <Pressable
                          style={styles.smallGhostBtn}
                          onPress={() =>
                            handleRemoveOrCancel(item.user_id, item.full_name, "Cancel request to")
                          }
                        >
                          <Text style={styles.secondaryBtnText}>Cancel</Text>
                        </Pressable>
                      </Pressable>
                    </View>
                  ))}
                </>
              ) : null}
            </>
          ) : null}

          {subTab === "suggestions" ? (
            <>
              <Text style={styles.sectionTitle}>
                People You May Know ({visibleSuggestions.length})
              </Text>
              {visibleSuggestions.length === 0 ? (
                <EmptyState
                  icon="people-outline"
                  title="No suggestions right now"
                  hint="You've already connected with or sent requests to everyone here."
                />
              ) : (
                visibleSuggestions.map((item) => (
                  <View key={item.user_id} style={styles.card}>
                    <Pressable
                      style={styles.cardTop}
                      onPress={() => void openDetails(item.user_id, item.full_name)}
                    >
                      <Avatar
                        name={item.full_name}
                        imageUrl={resolveMediaUrl(item.avatar_url)}
                        size={52}
                      />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.name} numberOfLines={1}>
                          {item.full_name}
                        </Text>
                        <Text style={styles.meta} numberOfLines={1}>
                          {item.bio || "Society member · Tap for details"}
                        </Text>
                      </View>
                    </Pressable>
                    <View style={styles.btnRow}>
                      <Pressable
                        style={styles.primaryBtn}
                        disabled={busyId === item.user_id}
                        onPress={() => void handleSendRequest(item.user_id)}
                      >
                        <Ionicons name="person-add-outline" size={16} color="#FFFFFF" />
                        <Text style={styles.primaryBtnText}>
                          {busyId === item.user_id ? "Sending…" : "Add Friend"}
                        </Text>
                      </Pressable>
                      <Pressable
                        style={styles.secondaryBtn}
                        onPress={() => void openDetails(item.user_id, item.full_name)}
                      >
                        <Text style={styles.secondaryBtnText}>View Details</Text>
                      </Pressable>
                    </View>
                  </View>
                ))
              )}
            </>
          ) : null}

          {subTab === "friends" ? (
            <>
              <Text style={styles.sectionTitle}>
                All Friends ({visibleFriends.length})
              </Text>
              {visibleFriends.length === 0 ? (
                <EmptyState
                  icon="heart-outline"
                  title="No friends yet"
                  hint="Go to Suggestions to send a friend request."
                />
              ) : (
                visibleFriends.map((item) => (
                  <View key={item.user_id} style={styles.card}>
                    <Pressable
                      style={styles.cardTop}
                      onPress={() => void openDetails(item.user_id, item.full_name)}
                    >
                      <Avatar
                        name={item.full_name}
                        imageUrl={resolveMediaUrl(item.avatar_url)}
                        size={50}
                      />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.name} numberOfLines={1}>
                          {item.full_name}
                        </Text>
                        <Text style={styles.meta} numberOfLines={1}>
                          {item.bio || "Tap to view friend details"}
                        </Text>
                      </View>
                    </Pressable>
                    <View style={styles.btnRow}>
                      <Pressable
                        style={styles.primaryBtn}
                        onPress={() => void openDetails(item.user_id, item.full_name)}
                      >
                        <Text style={styles.primaryBtnText}>View Details</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.secondaryBtn, { backgroundColor: THEME.dangerSubtle }]}
                        onPress={() =>
                          handleRemoveOrCancel(item.user_id, item.full_name, "Unfriend")
                        }
                      >
                        <Text style={[styles.secondaryBtnText, { color: THEME.danger }]}>
                          Unfriend
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))
              )}
            </>
          ) : null}
        </ScrollView>
      )}

      {/* Friend Details Modal (respects member's privacy permissions) */}
      <Modal
        visible={selectedProfile !== null}
        animationType="slide"
        onRequestClose={() => setSelectedProfile(null)}
      >
        <SafeAreaView style={styles.modalSafe} edges={["top", "bottom"]}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setSelectedProfile(null)}>
              <Ionicons name="arrow-back" size={22} color={THEME.text} />
            </Pressable>
            <Text style={styles.modalTitle}>Member Details</Text>
            <View style={{ width: 22 }} />
          </View>

          {profileLoading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={THEME.primary} />
            </View>
          ) : selectedProfile ? (
            <ScrollView contentContainerStyle={styles.modalBody}>
              <View style={styles.profileHero}>
                <Avatar
                  name={selectedProfile.display_name}
                  imageUrl={resolveMediaUrl(selectedProfile.avatar_url)}
                  size={84}
                />
                <Text style={styles.profileName}>{selectedProfile.display_name}</Text>
                {selectedProfile.bio ? (
                  <Text style={styles.profileBio}>{selectedProfile.bio}</Text>
                ) : null}
              </View>

              <View style={styles.detailCard}>
                <Text style={styles.detailHeading}>Contact & Personal Info</Text>
                <InfoRow
                  icon="call-outline"
                  label="Mobile Number"
                  value={
                    selectedProfile.show_phone_publicly
                      ? selectedProfile.phone || "Not provided"
                      : "Hidden by privacy settings"
                  }
                  hidden={!selectedProfile.show_phone_publicly}
                />
                <InfoRow
                  icon="mail-outline"
                  label="Email ID"
                  value={
                    selectedProfile.show_email_publicly
                      ? selectedProfile.email || "Not provided"
                      : "Hidden by privacy settings"
                  }
                  hidden={!selectedProfile.show_email_publicly}
                />
                <InfoRow
                  icon="calendar-outline"
                  label="Date of Birth"
                  value={
                    selectedProfile.show_dob_publicly
                      ? selectedProfile.date_of_birth || "Not provided"
                      : "Hidden by privacy settings"
                  }
                  hidden={!selectedProfile.show_dob_publicly}
                />
              </View>

              {(selectedProfile.interests?.length ?? 0) > 0 ? (
                <View style={styles.detailCard}>
                  <Text style={styles.detailHeading}>Areas of Interest</Text>
                  <View style={styles.chipsWrap}>
                    {selectedProfile.interests!.map((tag) => (
                      <View key={tag} style={styles.chip}>
                        <Text style={styles.chipText}>{tag}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

function SubPill({
  label,
  count,
  active,
  onPress,
}: {
  label: string;
  count: number;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.pill, active && styles.pillActive]}
    >
      <Text style={[styles.pillText, active && styles.pillTextActive]}>
        {label}
      </Text>
      {count > 0 ? (
        <View style={[styles.pillCount, active && { backgroundColor: "rgba(255,255,255,0.28)" }]}>
          <Text style={[styles.pillCountText, active && { color: "#FFFFFF" }]}>
            {count}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function EmptyState({
  icon,
  title,
  hint,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  hint: string;
}) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={38} color={THEME.primary} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyHint}>{hint}</Text>
    </View>
  );
}

function InfoRow({
  icon,
  label,
  value,
  hidden,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  hidden?: boolean;
}) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>
        <Ionicons name={hidden ? "lock-closed-outline" : icon} size={16} color={hidden ? THEME.textMuted : THEME.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={[styles.infoValue, hidden && { color: THEME.textMuted, fontStyle: "italic" }]}>
          {value}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: THEME.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  tabRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: THEME.surfaceAlt,
  },
  pillActive: { backgroundColor: THEME.primary },
  pillText: { fontSize: 12, fontWeight: "700", color: THEME.text },
  pillTextActive: { color: "#FFFFFF" },
  pillCount: {
    backgroundColor: THEME.primarySubtle,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  pillCountText: { fontSize: 11, fontWeight: "700", color: THEME.primary },
  searchWrap: {
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: { flex: 1, fontSize: 13, color: THEME.text },
  content: { padding: 14, paddingBottom: 32 },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: THEME.text,
    marginBottom: 10,
  },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 12,
    marginBottom: 10,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { fontSize: 15, fontWeight: "700", color: THEME.text },
  meta: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  pendingText: { fontSize: 12, fontWeight: "600", color: THEME.primary, marginTop: 2 },
  btnRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  primaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: THEME.primary,
    borderRadius: 9,
    height: 38,
  },
  primaryBtnText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  secondaryBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: THEME.surfaceAlt,
    borderRadius: 9,
    height: 38,
  },
  smallGhostBtn: {
    backgroundColor: THEME.surfaceAlt,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: "700", color: THEME.text },
  empty: { alignItems: "center", paddingVertical: 32, gap: 6 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: THEME.text },
  emptyHint: { fontSize: 12, color: THEME.textMuted, textAlign: "center", maxWidth: 260 },
  modalSafe: { flex: 1, backgroundColor: THEME.bg },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  modalTitle: { fontSize: 16, fontWeight: "800", color: THEME.text },
  modalBody: { padding: 16, gap: 14 },
  profileHero: {
    backgroundColor: THEME.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 20,
    alignItems: "center",
  },
  profileName: { fontSize: 20, fontWeight: "800", color: THEME.text, marginTop: 10 },
  profileBio: { fontSize: 13, color: THEME.textMuted, textAlign: "center", marginTop: 4 },
  detailCard: {
    backgroundColor: THEME.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 16,
    gap: 12,
  },
  detailHeading: { fontSize: 14, fontWeight: "800", color: THEME.text },
  infoRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  infoIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: THEME.primarySubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  infoLabel: { fontSize: 11, fontWeight: "600", color: THEME.textMuted },
  infoValue: { fontSize: 14, fontWeight: "600", color: THEME.text, marginTop: 1 },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    backgroundColor: THEME.primarySubtle,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  chipText: { fontSize: 12, fontWeight: "600", color: THEME.primary },
});
