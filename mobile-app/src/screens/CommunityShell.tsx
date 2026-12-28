import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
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

import { toastError, toastSuccess, toastWarning } from "../services/toast";
import { Avatar } from "../components/Avatar";
import { CommunityBuyingTab } from "./CommunityBuyingTab";
import { CommunityEventsTab } from "./CommunityEventsTab";
import { CommunityFriendsTab } from "./CommunityFriendsTab";
import { CommunityMarketTab } from "./CommunityMarketTab";
import { CommunityNotificationsTab } from "./CommunityNotificationsTab";
import { CommunityPostsTab } from "./CommunityPostsTab";
import { CommunityServicesTab } from "./CommunityServicesTab";
import {
  CommunityProfileTab,
  type CommunityProfileData,
} from "./CommunityProfileTab";
import { ApiError, api } from "../services/api";
import type { MeResponse, Principal } from "../types";
import { showConfirm } from "../services/confirm";

const COMMUNITY_THEME = {
  bg: "#F5F3FF",
  surface: "#FFFFFF",
  surfaceAlt: "#F3F4F6",
  primary: "#4F46E5",
  primaryDark: "#4338CA",
  primarySubtle: "#EEF2FF",
  accent: "#EC4899",
  accentSubtle: "#FCE7F3",
  text: "#1E1B4B",
  textMuted: "#6B7280",
  border: "#E0E7FF",
  success: "#059669",
  successSubtle: "#D1FAE5",
  danger: "#DC2626",
  dangerSubtle: "#FEE2E2",
};

interface SocialProfile {
  user_id: string | null;
  email: string;
  display_name: string;
  is_society_admin: boolean;
  app_role: "SOCIETY_ADMIN" | "USER";
  posts_count: number;
  groups_count: number;
}

interface DirectoryMember {
  id: string;
  full_name: string;
  email: string;
  is_me: boolean;
}

interface GroupSummary {
  id: string;
  name: string;
  description: string | null;
  created_by: string;
  created_by_name: string;
  is_creator: boolean;
  member_count: number;
  post_count: number;
  created_at?: string;
}

interface GroupMember {
  user_id: string;
  user_name: string;
  user_email: string;
  is_creator: boolean;
  added_at: string;
}

interface GroupDetail extends GroupSummary {
  members: GroupMember[];
}

interface CommunityShellProps {
  me: MeResponse;
  onBackToSociety: () => void;
  onProfileUpdated?: (patch: Partial<Principal>) => void;
  onSignOut?: () => void;
}

type CommunityTab =
  | "dashboard"
  | "feed"
  | "friends"
  | "market"
  | "events"
  | "buying"
  | "services"
  | "notifications"
  | "profile";

const BOTTOM_TABS: {
  key: Exclude<CommunityTab, "dashboard" | "events" | "buying" | "services">;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: "feed", label: "Posts", icon: "newspaper-outline", activeIcon: "newspaper" },
  {
    key: "friends",
    label: "Friends Requests",
    icon: "people-outline",
    activeIcon: "people",
  },
  {
    key: "market",
    label: "Market",
    icon: "storefront-outline",
    activeIcon: "storefront",
  },
  {
    key: "notifications",
    label: "Notification",
    icon: "notifications-outline",
    activeIcon: "notifications",
  },
  { key: "profile", label: "Profile", icon: "person-outline", activeIcon: "person" },
];

const SIDEBAR_ITEMS: {
  key: CommunityTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: "dashboard", label: "Dashboard", icon: "grid-outline" },
  { key: "feed", label: "Posts", icon: "newspaper-outline" },
  { key: "friends", label: "Friends Requests", icon: "people-outline" },
  { key: "market", label: "Market", icon: "storefront-outline" },
  { key: "events", label: "Events", icon: "calendar-outline" },
  { key: "buying", label: "Community Buying", icon: "bag-handle-outline" },
  { key: "services", label: "Upcoming Services", icon: "construct-outline" },
  { key: "notifications", label: "Notification", icon: "notifications-outline" },
  { key: "profile", label: "Profile", icon: "person-outline" },
];

export function CommunityShell({
  me,
  onBackToSociety,
  onProfileUpdated,
  onSignOut,
}: CommunityShellProps) {
  const [activeTab, setActiveTab] = useState<CommunityTab>("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [profile, setProfile] = useState<CommunityProfileData | null>(null);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [directory, setDirectory] = useState<DirectoryMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Create Group modal
  const [createOpen, setCreateOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Group Detail modal
  const [detail, setDetail] = useState<GroupDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [addSearch, setAddSearch] = useState("");
  const [addSelectedIds, setAddSelectedIds] = useState<string[]>([]);
  const [addingMembers, setAddingMembers] = useState(false);

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [meRes, groupsRes, membersRes] = await Promise.all([
        api.get<CommunityProfileData>("/social/me"),
        api.get<GroupSummary[]>("/social/groups"),
        api.get<DirectoryMember[]>("/social/members"),
      ]);
      setProfile(meRes);
      setGroups(groupsRes);
      setDirectory(membersRes);
    } catch (e) {
      toastError("Community unavailable", e instanceof ApiError ? e.message : "Could not load community data.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const otherMembers = useMemo(
    () => directory.filter((m) => !m.is_me),
    [directory],
  );

  const filteredCreateMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return otherMembers;
    return otherMembers.filter(
      (m) =>
        m.full_name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q),
    );
  }, [otherMembers, search]);

  const existingMemberIds = useMemo(
    () => new Set(detail?.members.map((m) => m.user_id) ?? []),
    [detail],
  );

  const filteredAddMembers = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    return otherMembers.filter((m) => {
      if (existingMemberIds.has(m.id)) return false;
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)
      );
    });
  }, [otherMembers, existingMemberIds, addSearch]);

  const totalMembersInGroups = useMemo(
    () => groups.reduce((sum, g) => sum + (g.member_count || 0), 0),
    [groups],
  );

  const toggleCreateMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleAddMember = (id: string) => {
    setAddSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const openCreateGroup = () => {
    setGroupName("");
    setGroupDesc("");
    setSearch("");
    setSelectedIds([]);
    setCreateOpen(true);
  };

  const handleSaveGroup = async () => {
    const cleanName = groupName.trim();
    if (cleanName.length < 2) {
      toastWarning("Group name required", "Enter at least 2 characters for the group name.");
      return;
    }
    setSaving(true);
    try {
      await api.post("/social/groups", {
        name: cleanName,
        description: groupDesc.trim() || null,
        member_ids: selectedIds,
      });
      setCreateOpen(false);
      await loadAll(true);
      toastSuccess("Group saved", `"${cleanName}" has been created with ${selectedIds.length + 1} member(s).`);
    } catch (e) {
      toastError("Could not create group", e instanceof ApiError ? e.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const openGroupDetail = async (group: GroupSummary) => {
    setDetail({ ...group, members: [] });
    setDetailLoading(true);
    try {
      const full = await api.get<GroupDetail>(`/social/groups/${group.id}`);
      setDetail(full);
    } catch (e) {
      toastError("Could not open group", e instanceof ApiError ? e.message : "Please try again.");
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveAddedMembers = async () => {
    if (!detail || addSelectedIds.length === 0) return;
    setAddingMembers(true);
    try {
      await api.post(`/social/groups/${detail.id}/members`, {
        member_ids: addSelectedIds,
      });
      setAddMembersOpen(false);
      setAddSelectedIds([]);
      await openGroupDetail(detail);
      void loadAll(true);
    } catch (e) {
      toastError("Could not add members", e instanceof ApiError ? e.message : "Please try again.");
    } finally {
      setAddingMembers(false);
    }
  };

  const handleRemoveMember = (groupId: string, userId: string, isSelf: boolean) => {
    showConfirm({
      title: isSelf ? "Leave group" : "Remove member",
      message: isSelf
        ? "Leave this group? You will no longer see its private content."
        : "Remove this person from the group?",
      confirmText: isSelf ? "Leave" : "Remove",
      destructive: true,
      onConfirm: () => {
        void (async () => {
          try {
            await api.delete(`/social/groups/${groupId}/members/${userId}`);
            if (isSelf) setDetail(null);
            else if (detail) await openGroupDetail(detail);
            void loadAll(true);
          } catch (e) {
            toastError("Action failed", e instanceof ApiError ? e.message : "Please try again.");
          }
        })();
      },
    });
  };

  const handleDeleteGroup = (groupId: string, name: string) => {
    showConfirm({
      title: "Delete group",
      message: `Delete "${name}"?`,
      confirmText: "Delete",
      destructive: true,
      onConfirm: () => {
        void (async () => {
          try {
            await api.delete(`/social/groups/${groupId}`);
            setDetail(null);
            void loadAll(true);
          } catch (e) {
            toastError("Could not delete group", e instanceof ApiError ? e.message : "Please try again.");
          }
        })();
      },
    });
  };

  const firstName = me.principal.display_name?.split(" ")[0] || "there";
  const isAdmin = profile?.is_society_admin ?? me.principal.roles.includes("SOCIETY_ADMIN");

  const activeMeta = SIDEBAR_ITEMS.find((i) => i.key === activeTab) ?? SIDEBAR_ITEMS[0];

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      {/* Community Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <Pressable
            onPress={() => setSidebarOpen(true)}
            hitSlop={8}
            style={styles.menuBtn}
            accessibilityLabel="Open Community sidebar"
          >
            <Ionicons name="menu" size={24} color={COMMUNITY_THEME.text} />
          </Pressable>
          <View style={styles.brandBadge}>
            <Ionicons name="sparkles" size={18} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.brandTitle}>
              {activeTab === "dashboard" ? "Community" : activeMeta.label}
            </Text>
            <Text style={styles.brandSub} numberOfLines={1}>
              {me.society?.name ?? "Society"} · {isAdmin ? "Society Admin" : "Normal User"}
            </Text>
          </View>
        </View>

        {activeTab === "dashboard" ? (
          <Pressable style={styles.switchBackBtn} onPress={onBackToSociety}>
            <Ionicons name="business-outline" size={16} color={COMMUNITY_THEME.primary} />
            <Text style={styles.switchBackText}>Society Team Management App</Text>
            <Ionicons name="chevron-forward" size={16} color={COMMUNITY_THEME.primary} />
          </Pressable>
        ) : null}
      </View>

      {activeTab === "dashboard" ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadAll(true)}
              colors={[COMMUNITY_THEME.primary]}
              tintColor={COMMUNITY_THEME.primary}
            />
          }
        >
        {/* Welcome Banner */}
        <View style={styles.heroCard}>
          <Text style={styles.heroGreeting}>Welcome to Community, {firstName}</Text>
          <Text style={styles.heroHint}>
            Create groups, add multiple society members, and collaborate together.
          </Text>

          <Pressable style={styles.primaryActionBtn} onPress={openCreateGroup}>
            <Ionicons name="people-outline" size={19} color="#FFFFFF" />
            <Text style={styles.primaryActionText}>Create Group</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator
            size="large"
            color={COMMUNITY_THEME.primary}
            style={{ marginVertical: 32 }}
          />
        ) : (
          <>
            {/* Dashboard Stats */}
            <View style={styles.statsGrid}>
              <View style={styles.statCard}>
                <View style={[styles.statIcon, { backgroundColor: COMMUNITY_THEME.primarySubtle }]}>
                  <Ionicons name="people" size={18} color={COMMUNITY_THEME.primary} />
                </View>
                <Text style={styles.statVal}>{groups.length}</Text>
                <Text style={styles.statLbl}>My Groups</Text>
              </View>

              <View style={styles.statCard}>
                <View style={[styles.statIcon, { backgroundColor: COMMUNITY_THEME.accentSubtle }]}>
                  <Ionicons name="person-add" size={18} color={COMMUNITY_THEME.accent} />
                </View>
                <Text style={styles.statVal}>{directory.length}</Text>
                <Text style={styles.statLbl}>Community Members</Text>
              </View>

              <View style={styles.statCard}>
                <View style={[styles.statIcon, { backgroundColor: COMMUNITY_THEME.successSubtle }]}>
                  <Ionicons name="git-network" size={18} color={COMMUNITY_THEME.success} />
                </View>
                <Text style={styles.statVal}>{totalMembersInGroups}</Text>
                <Text style={styles.statLbl}>Group Seats</Text>
              </View>

              <View style={styles.statCard}>
                <View style={[styles.statIcon, { backgroundColor: COMMUNITY_THEME.primarySubtle }]}>
                  <Ionicons name="newspaper" size={18} color={COMMUNITY_THEME.primary} />
                </View>
                <Text style={styles.statVal}>{profile?.posts_count ?? 0}</Text>
                <Text style={styles.statLbl}>My Blogs</Text>
              </View>
            </View>

            {/* Groups List */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>My Groups ({groups.length})</Text>
                <Pressable onPress={openCreateGroup} style={styles.inlineAddBtn}>
                  <Ionicons name="add" size={16} color={COMMUNITY_THEME.primary} />
                  <Text style={styles.inlineAddText}>Create Group</Text>
                </Pressable>
              </View>

              {groups.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Ionicons
                    name="people-circle-outline"
                    size={42}
                    color={COMMUNITY_THEME.primary}
                  />
                  <Text style={styles.emptyTitle}>No groups created yet</Text>
                  <Text style={styles.emptyHint}>
                    Tap &ldquo;Create Group&rdquo; to add multiple people and save your first group.
                  </Text>
                </View>
              ) : (
                groups.map((g, idx) => (
                  <Pressable
                    key={g.id}
                    style={[
                      styles.groupRow,
                      idx === groups.length - 1 && { borderBottomWidth: 0 },
                    ]}
                    onPress={() => void openGroupDetail(g)}
                  >
                    <View style={styles.groupIcon}>
                      <Ionicons name="people" size={20} color={COMMUNITY_THEME.primary} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.groupNameRow}>
                        <Text style={styles.groupName} numberOfLines={1}>
                          {g.name}
                        </Text>
                        {g.is_creator ? (
                          <View style={styles.creatorBadge}>
                            <Text style={styles.creatorBadgeText}>Creator</Text>
                          </View>
                        ) : null}
                      </View>
                      {g.description ? (
                        <Text style={styles.groupDesc} numberOfLines={1}>
                          {g.description}
                        </Text>
                      ) : null}
                      <Text style={styles.groupMeta}>
                        {g.member_count} member(s) · {g.post_count} blog(s)
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={COMMUNITY_THEME.textMuted}
                    />
                  </Pressable>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>
      ) : activeTab === "feed" ? (
        <CommunityPostsTab me={me} />
      ) : activeTab === "friends" ? (
        <CommunityFriendsTab />
      ) : activeTab === "market" ? (
        <CommunityMarketTab />
      ) : activeTab === "events" ? (
        <CommunityEventsTab />
      ) : activeTab === "buying" ? (
        <CommunityBuyingTab me={me} />
      ) : activeTab === "services" ? (
        <CommunityServicesTab me={me} />
      ) : activeTab === "notifications" ? (
        <CommunityNotificationsTab onOpenEvents={() => setActiveTab("events")} />
      ) : activeTab === "profile" ? (
        <CommunityProfileTab
          me={me}
          profile={profile}
          groupsCount={groups.length}
          onUpdated={setProfile}
          onPrincipalUpdated={onProfileUpdated}
        />
      ) : (
        <View style={styles.emptyScreen}>
          <View style={styles.emptyScreenIcon}>
            <Ionicons
              name={activeMeta.icon}
              size={34}
              color={COMMUNITY_THEME.primary}
            />
          </View>
          <Text style={styles.emptyScreenTitle}>{activeMeta.label}</Text>
          <Text style={styles.emptyScreenHint}>
            This screen is ready for future updates.
          </Text>
        </View>
      )}

      {/* Bottom Navigation (icons only: Feed → Friends Requests → Market → Notification → Profile) */}
      <View style={styles.bottomNav}>
        {BOTTOM_TABS.map((t) => {
          const isActive = activeTab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setActiveTab(t.key)}
              style={styles.bottomTab}
              accessibilityLabel={t.label}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
            >
              <View style={[styles.bottomIconWrap, isActive && styles.bottomIconWrapActive]}>
                <Ionicons
                  name={isActive ? t.activeIcon : t.icon}
                  size={23}
                  color={isActive ? COMMUNITY_THEME.primary : COMMUNITY_THEME.textMuted}
                />
              </View>
              {isActive ? <View style={styles.bottomActiveDot} /> : null}
            </Pressable>
          );
        })}
      </View>

      {/* Sidebar Drawer Modal */}
      <Modal
        visible={sidebarOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setSidebarOpen(false)}
      >
        <View style={styles.sidebarOverlay}>
          <SafeAreaView style={styles.sidebarPanel} edges={["top", "bottom"]}>
            <View style={styles.sidebarHeader}>
              <View style={styles.brandBadge}>
                <Ionicons name="sparkles" size={18} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.sidebarBrand}>Community</Text>
                <Text style={styles.sidebarUser} numberOfLines={1}>
                  {me.principal.display_name || me.principal.email}
                </Text>
              </View>
              <Pressable onPress={() => setSidebarOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={COMMUNITY_THEME.textMuted} />
              </Pressable>
            </View>

            <View style={styles.sidebarList}>
              {SIDEBAR_ITEMS.map((item) => {
                const isActive = activeTab === item.key;
                return (
                  <Pressable
                    key={item.key}
                    style={[
                      styles.sidebarItem,
                      isActive && styles.sidebarItemActive,
                    ]}
                    onPress={() => {
                      setActiveTab(item.key);
                      setSidebarOpen(false);
                    }}
                  >
                    <Ionicons
                      name={item.icon}
                      size={20}
                      color={isActive ? COMMUNITY_THEME.primary : COMMUNITY_THEME.textMuted}
                    />
                    <Text
                      style={[
                        styles.sidebarItemText,
                        isActive && styles.sidebarItemTextActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.sidebarFooter}>
              <Pressable
                style={styles.switchBackBtn}
                onPress={() => {
                  setSidebarOpen(false);
                  onBackToSociety();
                }}
              >
                <Ionicons name="business-outline" size={16} color={COMMUNITY_THEME.primary} />
                <Text style={styles.switchBackText}>Society Team Management App</Text>
              </Pressable>
              {onSignOut ? (
                <Pressable
                  style={styles.communitySignOutBtn}
                  onPress={() => {
                    setSidebarOpen(false);
                    onSignOut();
                  }}
                >
                  <Ionicons name="log-out-outline" size={19} color={COMMUNITY_THEME.danger} />
                  <Text style={styles.communitySignOutText}>Log Out</Text>
                </Pressable>
              ) : null}
            </View>
          </SafeAreaView>
          <Pressable
            style={styles.sidebarBackdrop}
            onPress={() => setSidebarOpen(false)}
          />
        </View>
      </Modal>

      {/* Create Group Modal */}
      <Modal
        visible={createOpen}
        animationType="slide"
        onRequestClose={() => setCreateOpen(false)}
      >
        <SafeAreaView style={styles.modalSafe} edges={["top", "bottom"]}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setCreateOpen(false)}>
              <Text style={styles.modalCancel}>Cancel</Text>
            </Pressable>
            <Text style={styles.modalTitle}>Create Group</Text>
            <Pressable
              onPress={() => void handleSaveGroup()}
              disabled={saving}
              style={styles.modalSaveBtn}
            >
              <Text style={styles.modalSaveText}>{saving ? "Saving…" : "Save"}</Text>
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.modalBody}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.label}>Group Name *</Text>
            <TextInput
              style={styles.input}
              value={groupName}
              onChangeText={setGroupName}
              placeholder="e.g. Tower A Friends, Cricket Club"
              placeholderTextColor={COMMUNITY_THEME.textMuted}
            />

            <Text style={styles.label}>Description (optional)</Text>
            <TextInput
              style={[styles.input, { height: 74, textAlignVertical: "top", paddingTop: 10 }]}
              value={groupDesc}
              onChangeText={setGroupDesc}
              multiline
              placeholder="What is this group about?"
              placeholderTextColor={COMMUNITY_THEME.textMuted}
            />

            <View style={styles.pickerHeader}>
              <Text style={styles.label}>Add People</Text>
              <View style={styles.selectedPill}>
                <Text style={styles.selectedPillText}>
                  {selectedIds.length} selected
                </Text>
              </View>
            </View>

            <View style={styles.searchRow}>
              <Ionicons name="search" size={16} color={COMMUNITY_THEME.textMuted} />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={setSearch}
                placeholder="Search society members by name or email…"
                placeholderTextColor={COMMUNITY_THEME.textMuted}
                autoCapitalize="none"
              />
            </View>

            <View style={styles.memberCard}>
              {filteredCreateMembers.length === 0 ? (
                <Text style={styles.emptyMembers}>No matching members found.</Text>
              ) : (
                filteredCreateMembers.map((m, idx) => {
                  const checked = selectedIds.includes(m.id);
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => toggleCreateMember(m.id)}
                      style={[
                        styles.memberRow,
                        idx === filteredCreateMembers.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <Avatar name={m.full_name} size={36} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.memberName} numberOfLines={1}>
                          {m.full_name}
                        </Text>
                        <Text style={styles.memberEmail} numberOfLines={1}>
                          {m.email}
                        </Text>
                      </View>
                      <Ionicons
                        name={checked ? "checkbox" : "square-outline"}
                        size={23}
                        color={checked ? COMMUNITY_THEME.primary : COMMUNITY_THEME.textMuted}
                      />
                    </Pressable>
                  );
                })
              )}
            </View>

            <Pressable
              style={[styles.saveFooterBtn, saving && { opacity: 0.7 }]}
              onPress={() => void handleSaveGroup()}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
                  <Text style={styles.saveFooterText}>
                    Save Group ({selectedIds.length + 1} member{selectedIds.length === 0 ? "" : "s"})
                  </Text>
                </>
              )}
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Group Detail Modal */}
      <Modal
        visible={detail !== null}
        animationType="slide"
        onRequestClose={() => setDetail(null)}
      >
        <SafeAreaView style={styles.modalSafe} edges={["top", "bottom"]}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setDetail(null)}>
              <Ionicons name="arrow-back" size={22} color={COMMUNITY_THEME.text} />
            </Pressable>
            <Text style={styles.modalTitle} numberOfLines={1}>
              {detail?.name ?? "Group"}
            </Text>
            {detail?.is_creator ? (
              <Pressable onPress={() => handleDeleteGroup(detail.id, detail.name)}>
                <Ionicons name="trash-outline" size={20} color={COMMUNITY_THEME.danger} />
              </Pressable>
            ) : (
              <View style={{ width: 22 }} />
            )}
          </View>

          {detailLoading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={COMMUNITY_THEME.primary} />
            </View>
          ) : detail ? (
            <ScrollView contentContainerStyle={styles.modalBody}>
              {detail.description ? (
                <Text style={styles.detailDesc}>{detail.description}</Text>
              ) : null}

              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>
                  Members ({detail.members.length})
                </Text>
                {detail.is_creator ? (
                  <Pressable
                    style={styles.inlineAddBtn}
                    onPress={() => {
                      setAddSearch("");
                      setAddSelectedIds([]);
                      setAddMembersOpen(true);
                    }}
                  >
                    <Ionicons name="person-add-outline" size={15} color={COMMUNITY_THEME.primary} />
                    <Text style={styles.inlineAddText}>Add People</Text>
                  </Pressable>
                ) : profile?.user_id ? (
                  <Pressable
                    onPress={() => handleRemoveMember(detail.id, profile.user_id!, true)}
                  >
                    <Text style={[styles.inlineAddText, { color: COMMUNITY_THEME.danger }]}>
                      Leave Group
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.memberCard}>
                {detail.members.map((m, idx) => (
                  <View
                    key={m.user_id}
                    style={[
                      styles.memberRow,
                      idx === detail.members.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <Avatar name={m.user_name} size={36} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.memberName} numberOfLines={1}>
                        {m.user_name} {m.is_creator ? "(Creator)" : ""}
                      </Text>
                      <Text style={styles.memberEmail} numberOfLines={1}>
                        {m.user_email}
                      </Text>
                    </View>
                    {detail.is_creator && !m.is_creator ? (
                      <Pressable
                        onPress={() => handleRemoveMember(detail.id, m.user_id, false)}
                        hitSlop={8}
                      >
                        <Ionicons
                          name="remove-circle-outline"
                          size={21}
                          color={COMMUNITY_THEME.danger}
                        />
                      </Pressable>
                    ) : null}
                  </View>
                ))}
              </View>
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>

      {/* Add More People Modal */}
      <Modal
        visible={addMembersOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setAddMembersOpen(false)}
      >
        <View style={styles.overlay}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>Add People to Group</Text>
            <View style={[styles.searchRow, { marginTop: 10 }]}>
              <Ionicons name="search" size={16} color={COMMUNITY_THEME.textMuted} />
              <TextInput
                style={styles.searchInput}
                value={addSearch}
                onChangeText={setAddSearch}
                placeholder="Search members…"
                placeholderTextColor={COMMUNITY_THEME.textMuted}
                autoCapitalize="none"
              />
            </View>
            <ScrollView style={{ maxHeight: 280, marginTop: 8 }}>
              {filteredAddMembers.length === 0 ? (
                <Text style={styles.emptyMembers}>No other members available.</Text>
              ) : (
                filteredAddMembers.map((m) => {
                  const checked = addSelectedIds.includes(m.id);
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => toggleAddMember(m.id)}
                      style={styles.memberRow}
                    >
                      <Avatar name={m.full_name} size={34} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.memberName} numberOfLines={1}>
                          {m.full_name}
                        </Text>
                        <Text style={styles.memberEmail} numberOfLines={1}>
                          {m.email}
                        </Text>
                      </View>
                      <Ionicons
                        name={checked ? "checkbox" : "square-outline"}
                        size={22}
                        color={checked ? COMMUNITY_THEME.primary : COMMUNITY_THEME.textMuted}
                      />
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
            <View style={styles.dialogActions}>
              <Pressable onPress={() => setAddMembersOpen(false)} style={styles.dialogCancelBtn}>
                <Text style={styles.modalCancel}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.modalSaveBtn, (addingMembers || addSelectedIds.length === 0) && { opacity: 0.6 }]}
                disabled={addingMembers || addSelectedIds.length === 0}
                onPress={() => void handleSaveAddedMembers()}
              >
                <Text style={styles.modalSaveText}>
                  {addingMembers ? "Saving…" : `Save (${addSelectedIds.length})`}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COMMUNITY_THEME.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: {
    backgroundColor: COMMUNITY_THEME.surface,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COMMUNITY_THEME.border,
    gap: 10,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  menuBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COMMUNITY_THEME.primarySubtle,
  },
  brandBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COMMUNITY_THEME.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 8,
  },
  emptyScreenIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COMMUNITY_THEME.primarySubtle,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyScreenTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: COMMUNITY_THEME.text,
  },
  emptyScreenHint: {
    fontSize: 13,
    color: COMMUNITY_THEME.textMuted,
    textAlign: "center",
  },
  bottomNav: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COMMUNITY_THEME.surface,
    borderTopWidth: 1,
    borderTopColor: COMMUNITY_THEME.border,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  bottomTab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  bottomIconWrap: {
    width: 44,
    height: 34,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  bottomIconWrapActive: {
    backgroundColor: COMMUNITY_THEME.primarySubtle,
  },
  bottomActiveDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: COMMUNITY_THEME.primary,
  },
  sidebarOverlay: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: "rgba(30,27,75,0.42)",
  },
  sidebarPanel: {
    width: 280,
    backgroundColor: COMMUNITY_THEME.surface,
    justifyContent: "space-between",
  },
  sidebarBackdrop: {
    flex: 1,
  },
  sidebarHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COMMUNITY_THEME.border,
  },
  sidebarBrand: {
    fontSize: 17,
    fontWeight: "800",
    color: COMMUNITY_THEME.text,
  },
  sidebarUser: {
    fontSize: 12,
    color: COMMUNITY_THEME.textMuted,
    marginTop: 1,
  },
  sidebarList: {
    flex: 1,
    paddingHorizontal: 10,
    paddingTop: 12,
    gap: 4,
  },
  sidebarItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 10,
  },
  sidebarItemActive: {
    backgroundColor: COMMUNITY_THEME.primarySubtle,
  },
  sidebarItemText: {
    fontSize: 14,
    fontWeight: "600",
    color: COMMUNITY_THEME.text,
  },
  sidebarItemTextActive: {
    color: COMMUNITY_THEME.primary,
    fontWeight: "700",
  },
  sidebarFooter: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: COMMUNITY_THEME.border,
    gap: 10,
  },
  communitySignOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COMMUNITY_THEME.dangerSubtle,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  communitySignOutText: {
    fontSize: 13,
    fontWeight: "700",
    color: COMMUNITY_THEME.danger,
  },
  brandTitle: { fontSize: 19, fontWeight: "800", color: COMMUNITY_THEME.text },
  brandSub: { fontSize: 12, color: COMMUNITY_THEME.textMuted, marginTop: 1 },
  switchBackBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: COMMUNITY_THEME.primarySubtle,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#C7D2FE",
  },
  switchBackText: {
    fontSize: 13,
    fontWeight: "700",
    color: COMMUNITY_THEME.primary,
  },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  heroCard: {
    backgroundColor: COMMUNITY_THEME.primary,
    borderRadius: 18,
    padding: 20,
  },
  heroGreeting: { fontSize: 20, fontWeight: "800", color: "#FFFFFF" },
  heroHint: { fontSize: 13, color: "#E0E7FF", marginTop: 4, lineHeight: 19 },
  primaryActionBtn: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COMMUNITY_THEME.accent,
    borderRadius: 12,
    paddingVertical: 12,
  },
  primaryActionText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  statCard: {
    width: "48%",
    backgroundColor: COMMUNITY_THEME.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COMMUNITY_THEME.border,
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  statVal: { fontSize: 22, fontWeight: "800", color: COMMUNITY_THEME.text },
  statLbl: { fontSize: 12, fontWeight: "600", color: COMMUNITY_THEME.textMuted, marginTop: 2 },
  sectionCard: {
    backgroundColor: COMMUNITY_THEME.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COMMUNITY_THEME.border,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: COMMUNITY_THEME.text },
  inlineAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: COMMUNITY_THEME.primarySubtle,
  },
  inlineAddText: { fontSize: 12, fontWeight: "700", color: COMMUNITY_THEME.primary },
  emptyBox: { alignItems: "center", paddingVertical: 20, gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: COMMUNITY_THEME.text },
  emptyHint: {
    fontSize: 12,
    color: COMMUNITY_THEME.textMuted,
    textAlign: "center",
    maxWidth: 260,
    lineHeight: 18,
  },
  groupRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COMMUNITY_THEME.border,
  },
  groupIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COMMUNITY_THEME.primarySubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  groupNameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  groupName: { fontSize: 15, fontWeight: "700", color: COMMUNITY_THEME.text, flexShrink: 1 },
  creatorBadge: {
    backgroundColor: COMMUNITY_THEME.successSubtle,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  creatorBadgeText: { fontSize: 10, fontWeight: "700", color: COMMUNITY_THEME.success },
  groupDesc: { fontSize: 12, color: COMMUNITY_THEME.textMuted, marginTop: 1 },
  groupMeta: { fontSize: 12, color: COMMUNITY_THEME.primary, fontWeight: "600", marginTop: 3 },
  modalSafe: { flex: 1, backgroundColor: COMMUNITY_THEME.bg },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: COMMUNITY_THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: COMMUNITY_THEME.border,
  },
  modalTitle: { fontSize: 16, fontWeight: "800", color: COMMUNITY_THEME.text },
  modalCancel: { fontSize: 14, fontWeight: "600", color: COMMUNITY_THEME.textMuted },
  modalSaveBtn: {
    backgroundColor: COMMUNITY_THEME.primary,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  modalSaveText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  modalBody: { padding: 16, paddingBottom: 40 },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: COMMUNITY_THEME.text,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: COMMUNITY_THEME.surface,
    borderWidth: 1,
    borderColor: COMMUNITY_THEME.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    color: COMMUNITY_THEME.text,
  },
  pickerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
  },
  selectedPill: {
    backgroundColor: COMMUNITY_THEME.accentSubtle,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  selectedPillText: { fontSize: 11, fontWeight: "700", color: COMMUNITY_THEME.accent },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COMMUNITY_THEME.surface,
    borderWidth: 1,
    borderColor: COMMUNITY_THEME.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 10,
  },
  searchInput: { flex: 1, fontSize: 13, color: COMMUNITY_THEME.text },
  memberCard: {
    backgroundColor: COMMUNITY_THEME.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COMMUNITY_THEME.border,
    paddingHorizontal: 12,
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COMMUNITY_THEME.border,
  },
  memberName: { fontSize: 14, fontWeight: "600", color: COMMUNITY_THEME.text },
  memberEmail: { fontSize: 12, color: COMMUNITY_THEME.textMuted },
  emptyMembers: {
    textAlign: "center",
    paddingVertical: 18,
    fontSize: 13,
    color: COMMUNITY_THEME.textMuted,
  },
  saveFooterBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COMMUNITY_THEME.primary,
    borderRadius: 12,
    height: 50,
    marginTop: 18,
  },
  saveFooterText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
  detailDesc: { fontSize: 13, color: COMMUNITY_THEME.textMuted, marginBottom: 14 },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(30,27,75,0.45)",
    justifyContent: "center",
    padding: 20,
  },
  dialog: {
    backgroundColor: COMMUNITY_THEME.surface,
    borderRadius: 16,
    padding: 16,
  },
  dialogTitle: { fontSize: 16, fontWeight: "800", color: COMMUNITY_THEME.text },
  dialogActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
  },
  dialogCancelBtn: { paddingHorizontal: 10, paddingVertical: 7 },
});
