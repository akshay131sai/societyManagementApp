import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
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
import { GLASS_TAB_BAR_CLEARANCE } from "../components/GlassTabBar";
import { ApiError, api, apiUpload, resolveMediaUrl } from "../services/api";
import { showConfirm } from "../services/confirm";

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

interface EventItem {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  event_time: string;
  location: string | null;
  image_url?: string | null;
  visibility: "PUBLIC" | "PRIVATE";
  created_by: string;
  created_by_name: string;
  is_creator: boolean;
  invite_count: number;
  going_count: number;
  my_rsvp: "INVITED" | "GOING" | "DECLINED" | null;
  created_at: string;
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
  member_count: number;
}

type EventScope = "all" | "public" | "invited";

/** API payload format: YYYY-MM-DD (local calendar date). */
function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDisplayDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Human-readable 12-hour time, e.g. 06:30 PM. */
function formatTime(date: Date): string {
  const hours24 = date.getHours();
  const suffix = hours24 >= 12 ? "PM" : "AM";
  const hours = hours24 % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${String(hours).padStart(2, "0")}:${minutes} ${suffix}`;
}

export function CommunityEventsTab() {
  const [scope, setScope] = useState<EventScope>("all");
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [members, setMembers] = useState<DirectoryMember[]>([]);
  const [groups, setGroups] = useState<GroupSummary[]>([]);

  // Create Event modal
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [eventDate, setEventDate] = useState<Date | null>(null);
  const [eventTime, setEventTime] = useState<Date | null>(null);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [timePickerOpen, setTimePickerOpen] = useState(false);
  const [location, setLocation] = useState("");
  const [pickedImage, setPickedImage] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [visibility, setVisibility] = useState<"PUBLIC" | "PRIVATE">("PUBLIC");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);

  // Invite modal for an existing event
  const [inviteEvent, setInviteEvent] = useState<EventItem | null>(null);
  const [inviteUserIds, setInviteUserIds] = useState<string[]>([]);
  const [inviteGroupIds, setInviteGroupIds] = useState<string[]>([]);
  const [inviting, setInviting] = useState(false);

  const loadEvents = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await api.get<EventItem[]>("/social/events", { scope });
        setEvents(res);
      } catch (e) {
        toastError("Could not load events", e instanceof ApiError ? e.message : "Please try again.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [scope],
  );

  const loadInviteTargets = useCallback(async () => {
    try {
      const [m, g] = await Promise.all([
        api.get<DirectoryMember[]>("/social/members"),
        api.get<GroupSummary[]>("/social/groups"),
      ]);
      setMembers(m.filter((x) => !x.is_me));
      setGroups(g);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) => m.full_name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q),
    );
  }, [members, search]);

  const toggle = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const pickEventImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toastWarning("Permission required", "Allow photo library access to upload an event image.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.75,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const rawName = asset.fileName || "event.jpg";
    const ext = rawName.split(".").pop()?.toLowerCase() || "jpg";
    const safeExt = ["png", "jpg", "jpeg", "webp", "gif"].includes(ext) ? ext : "jpg";
    setPickedImage({
      uri: asset.uri,
      name: `event.${safeExt}`,
      type: safeExt === "png" ? "image/png" : safeExt === "webp" ? "image/webp" : "image/jpeg",
    });
  };

  const handleDateChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === "android") {
      // Android's native dialog reports dismissal or selection via event.type.
      setDatePickerOpen(false);
      if (event.type === "set" && selected) setEventDate(selected);
      return;
    }
    if (selected) setEventDate(selected);
  };

  const handleTimeChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === "android") {
      setTimePickerOpen(false);
      if (event.type === "set" && selected) setEventTime(selected);
      return;
    }
    if (selected) setEventTime(selected);
  };

  const openCreate = () => {
    setTitle("");
    setDescription("");
    setEventDate(null);
    setEventTime(null);
    setDatePickerOpen(false);
    setTimePickerOpen(false);
    setLocation("");
    setPickedImage(null);
    setVisibility("PUBLIC");
    setSelectedUserIds([]);
    setSelectedGroupIds([]);
    setSearch("");
    setCreateOpen(true);
    void loadInviteTargets();
  };

  const handleCreate = async () => {
    if (title.trim().length < 2) {
      toastWarning("Title required", "Enter a name for the event.");
      return;
    }
    if (!eventDate) {
      toastWarning("Date required", "Select a date for the event.");
      return;
    }
    setCreating(true);
    try {
      let imageUrl: string | null = null;
      if (pickedImage) {
        const form = new FormData();
        form.append("file", {
          uri: pickedImage.uri,
          name: pickedImage.name,
          type: pickedImage.type,
        } as unknown as Blob);
        form.append("compress", "true");
        const uploaded = await apiUpload<{ media_url: string }>("/social/media", form);
        imageUrl = uploaded.media_url;
      }

      const res = await api.post<{ invited_count: number }>("/social/events", {
        title: title.trim(),
        description: description.trim() || null,
        event_date: toIsoDate(eventDate),
        event_time: eventTime ? formatTime(eventTime) : "",
        location: location.trim() || null,
        image_url: imageUrl,
        visibility,
        invite_user_ids: selectedUserIds,
        invite_group_ids: selectedGroupIds,
      });
      setCreateOpen(false);
      await loadEvents(true);
      toastSuccess("Event created!", res.invited_count > 0
          ? `Sent ${res.invited_count} invitation notification(s).`
          : "Your event is now live.");
    } catch (e) {
      toastError("Create failed", e instanceof ApiError ? e.message : "Please try again.");
    } finally {
      setCreating(false);
    }
  };

  const openInviteModal = (ev: EventItem) => {
    setInviteEvent(ev);
    setInviteUserIds([]);
    setInviteGroupIds([]);
    setSearch("");
    void loadInviteTargets();
  };

  const handleSendInvites = async () => {
    if (!inviteEvent) return;
    if (inviteUserIds.length === 0 && inviteGroupIds.length === 0) {
      toastWarning("Select invitees", "Choose at least one person or group to invite.");
      return;
    }
    setInviting(true);
    try {
      const res = await api.post<{ invited_count: number }>(
        `/social/events/${inviteEvent.id}/invite`,
        { user_ids: inviteUserIds, group_ids: inviteGroupIds },
      );
      setInviteEvent(null);
      await loadEvents(true);
      toastSuccess("Invitations sent!", `Notified ${res.invited_count} member(s).`);
    } catch (e) {
      toastError("Invite failed", e instanceof ApiError ? e.message : "Please try again.");
    } finally {
      setInviting(false);
    }
  };

  const handleRsvp = async (ev: EventItem, status: "GOING" | "DECLINED") => {
    try {
      await api.post(`/social/events/${ev.id}/rsvp`, { status });
      await loadEvents(true);
    } catch {
      /* ignore */
    }
  };

  const handleDelete = (ev: EventItem) => {
    showConfirm({
      title: "Delete event",
      message: `Delete "${ev.title}"?`,
      confirmText: "Delete",
      destructive: true,
      onConfirm: () => {
        void (async () => {
          try {
            await api.delete(`/social/events/${ev.id}`);
            await loadEvents(true);
          } catch (e) {
            toastError("Delete failed", e instanceof ApiError ? e.message : "Try again.");
          }
        })();
      },
    });
  };

  return (
    <View style={styles.flex}>
      {/* Action Bar */}
      <View style={styles.topBar}>
        <View style={styles.scopeRow}>
          {(
            [
              { key: "all", label: "All" },
              { key: "public", label: "Public" },
              { key: "invited", label: "Invited" },
            ] as { key: EventScope; label: string }[]
          ).map((s) => {
            const active = scope === s.key;
            return (
              <Pressable
                key={s.key}
                onPress={() => setScope(s.key)}
                style={[styles.scopeChip, active && styles.scopeChipActive]}
              >
                <Text style={[styles.scopeText, active && { color: "#FFFFFF" }]}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable style={styles.createBtn} onPress={openCreate}>
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={styles.createBtnText}>Create Event</Text>
        </Pressable>
      </View>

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
              onRefresh={() => void loadEvents(true)}
              colors={[THEME.primary]}
              tintColor={THEME.primary}
            />
          }
        >
          {events.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="calendar-outline" size={42} color={THEME.primary} />
              <Text style={styles.emptyTitle}>No events yet</Text>
              <Text style={styles.emptyHint}>
                Tap &ldquo;Create Event&rdquo; to host a public event or invite specific people and groups.
              </Text>
            </View>
          ) : (
            events.map((ev) => (
              <View key={ev.id} style={styles.card}>
                {resolveMediaUrl(ev.image_url ?? null) ? (
                  <Image
                    source={{ uri: resolveMediaUrl(ev.image_url ?? null)! }}
                    style={styles.bannerImg}
                    resizeMode="cover"
                  />
                ) : null}
                <View style={styles.cardHeader}>
                  <View style={styles.dateBadge}>
                    <Ionicons name="calendar" size={18} color={THEME.primary} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.eventTitle} numberOfLines={1}>
                      {ev.title}
                    </Text>
                    <View style={styles.metaRow}>
                      <Ionicons
                        name={ev.visibility === "PUBLIC" ? "globe-outline" : "lock-closed-outline"}
                        size={12}
                        color={ev.visibility === "PUBLIC" ? THEME.success : THEME.primary}
                      />
                      <Text
                        style={[
                          styles.visText,
                          { color: ev.visibility === "PUBLIC" ? THEME.success : THEME.primary },
                        ]}
                      >
                        {ev.visibility === "PUBLIC" ? "Public Event" : "Invite Only"}
                      </Text>
                      <Text style={styles.metaText}>· by {ev.created_by_name}</Text>
                    </View>
                  </View>
                  {ev.is_creator ? (
                    <Pressable onPress={() => handleDelete(ev)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={18} color={THEME.textMuted} />
                    </Pressable>
                  ) : null}
                </View>

                {ev.description ? <Text style={styles.desc}>{ev.description}</Text> : null}

                <View style={styles.detailsRow}>
                  {ev.event_date || ev.event_time ? (
                    <Text style={styles.detailLine}>
                      📅 {ev.event_date} {ev.event_time}
                    </Text>
                  ) : null}
                  {ev.location ? (
                    <Text style={styles.detailLine}>📍 {ev.location}</Text>
                  ) : null}
                  <Text style={styles.statsLine}>
                    {ev.going_count} going · {ev.invite_count} invited
                  </Text>
                </View>

                <View style={styles.actionsRow}>
                  <Pressable
                    style={[
                      styles.actionBtn,
                      ev.my_rsvp === "GOING" && { backgroundColor: THEME.successSubtle },
                    ]}
                    onPress={() => void handleRsvp(ev, "GOING")}
                  >
                    <Ionicons
                      name={ev.my_rsvp === "GOING" ? "checkmark-circle" : "checkmark-circle-outline"}
                      size={16}
                      color={ev.my_rsvp === "GOING" ? THEME.success : THEME.text}
                    />
                    <Text
                      style={[
                        styles.actionText,
                        ev.my_rsvp === "GOING" && { color: THEME.success },
                      ]}
                    >
                      Going
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.actionBtn,
                      ev.my_rsvp === "DECLINED" && { backgroundColor: THEME.dangerSubtle },
                    ]}
                    onPress={() => void handleRsvp(ev, "DECLINED")}
                  >
                    <Ionicons
                      name="close-circle-outline"
                      size={16}
                      color={ev.my_rsvp === "DECLINED" ? THEME.danger : THEME.text}
                    />
                    <Text
                      style={[
                        styles.actionText,
                        ev.my_rsvp === "DECLINED" && { color: THEME.danger },
                      ]}
                    >
                      Decline
                    </Text>
                  </Pressable>
                  <Pressable style={styles.inviteBtn} onPress={() => openInviteModal(ev)}>
                    <Ionicons name="paper-plane-outline" size={15} color={THEME.primary} />
                    <Text style={styles.inviteBtnText}>Invite</Text>
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* Create Event Modal */}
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
            <Text style={styles.modalTitle}>Create Event</Text>
            <Pressable onPress={() => void handleCreate()} disabled={creating}>
              <Text style={[styles.modalDone, creating && { opacity: 0.5 }]}>
                {creating ? "Saving…" : "Create"}
              </Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Event Banner Image (optional)</Text>
            <Pressable style={styles.imagePicker} onPress={() => void pickEventImage()}>
              {pickedImage ? (
                <>
                  <Image source={{ uri: pickedImage.uri }} style={styles.pickedBanner} resizeMode="cover" />
                  <Pressable
                    style={styles.removeImgBtn}
                    onPress={() => setPickedImage(null)}
                  >
                    <Ionicons name="close" size={16} color="#FFFFFF" />
                  </Pressable>
                </>
              ) : (
                <View style={styles.imagePrompt}>
                  <Ionicons name="image-outline" size={26} color={THEME.primary} />
                  <Text style={styles.imagePromptText}>Upload Event Image</Text>
                </View>
              )}
            </Pressable>

            <Text style={styles.label}>Event Title *</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Weekend Clubhouse Meetup"
              placeholderTextColor={THEME.textMuted}
            />

            <Text style={styles.label}>Description (optional)</Text>
            <TextInput
              style={[styles.input, { height: 74, textAlignVertical: "top", paddingTop: 10 }]}
              value={description}
              onChangeText={setDescription}
              multiline
              placeholder="Event details…"
              placeholderTextColor={THEME.textMuted}
            />

            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Date *</Text>
                <Pressable
                  style={styles.dateField}
                  onPress={() => {
                    setTimePickerOpen(false);
                    setDatePickerOpen(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Select event date"
                >
                  <Ionicons name="calendar-outline" size={18} color={THEME.primary} />
                  <Text
                    style={[
                      styles.dateFieldText,
                      !eventDate && { color: THEME.textMuted },
                    ]}
                    numberOfLines={1}
                  >
                    {eventDate ? formatDisplayDate(eventDate) : "Select date"}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color={THEME.textMuted} />
                </Pressable>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Time</Text>
                <Pressable
                  style={styles.dateField}
                  onPress={() => {
                    setDatePickerOpen(false);
                    setTimePickerOpen(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Select event time"
                >
                  <Ionicons name="time-outline" size={18} color={THEME.primary} />
                  <Text
                    style={[
                      styles.dateFieldText,
                      !eventTime && { color: THEME.textMuted },
                    ]}
                    numberOfLines={1}
                  >
                    {eventTime ? formatTime(eventTime) : "Select time"}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color={THEME.textMuted} />
                </Pressable>
              </View>
            </View>

            {Platform.OS === "ios" && datePickerOpen ? (
              <View style={styles.iosDatePickerCard}>
                <DateTimePicker
                  value={eventDate ?? new Date()}
                  mode="date"
                  display="spinner"
                  themeVariant="light"
                  onChange={handleDateChange}
                />
                <Pressable
                  style={styles.iosDateDoneBtn}
                  onPress={() => setDatePickerOpen(false)}
                >
                  <Text style={styles.iosDateDoneText}>Done</Text>
                </Pressable>
              </View>
            ) : null}

            {Platform.OS === "ios" && timePickerOpen ? (
              <View style={styles.iosDatePickerCard}>
                <DateTimePicker
                  value={eventTime ?? new Date()}
                  mode="time"
                  display="spinner"
                  is24Hour={false}
                  themeVariant="light"
                  onChange={handleTimeChange}
                />
                <Pressable
                  style={styles.iosDateDoneBtn}
                  onPress={() => setTimePickerOpen(false)}
                >
                  <Text style={styles.iosDateDoneText}>Done</Text>
                </Pressable>
              </View>
            ) : null}

            {Platform.OS === "android" && datePickerOpen ? (
              <DateTimePicker
                value={eventDate ?? new Date()}
                mode="date"
                display="default"
                onChange={handleDateChange}
              />
            ) : null}

            {Platform.OS === "android" && timePickerOpen ? (
              <DateTimePicker
                value={eventTime ?? new Date()}
                mode="time"
                display="default"
                is24Hour={false}
                onChange={handleTimeChange}
              />
            ) : null}

            <Text style={styles.label}>Location (optional)</Text>
            <TextInput
              style={styles.input}
              value={location}
              onChangeText={setLocation}
              placeholder="e.g. Society Clubhouse"
              placeholderTextColor={THEME.textMuted}
            />

            <Text style={styles.label}>Event Visibility</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={() => setVisibility("PUBLIC")}
                style={[styles.visChip, visibility === "PUBLIC" && styles.visChipActive]}
              >
                <Ionicons
                  name="globe-outline"
                  size={15}
                  color={visibility === "PUBLIC" ? "#FFFFFF" : THEME.text}
                />
                <Text style={[styles.visChipText, visibility === "PUBLIC" && { color: "#FFFFFF" }]}>
                  Public Event
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setVisibility("PRIVATE")}
                style={[styles.visChip, visibility === "PRIVATE" && styles.visChipActive]}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={15}
                  color={visibility === "PRIVATE" ? "#FFFFFF" : THEME.text}
                />
                <Text style={[styles.visChipText, visibility === "PRIVATE" && { color: "#FFFFFF" }]}>
                  Invite Only
                </Text>
              </Pressable>
            </View>

            {/* Invite Groups */}
            <Text style={styles.label}>
              Invite Groups ({selectedGroupIds.length} selected)
            </Text>
            {groups.length === 0 ? (
              <Text style={styles.mutedHint}>No groups available yet.</Text>
            ) : (
              <View style={styles.listCard}>
                {groups.map((g, i) => {
                  const checked = selectedGroupIds.includes(g.id);
                  return (
                    <Pressable
                      key={g.id}
                      onPress={() => toggle(selectedGroupIds, g.id, setSelectedGroupIds)}
                      style={[styles.pickRow, i === groups.length - 1 && { borderBottomWidth: 0 }]}
                    >
                      <View style={styles.groupIcon}>
                        <Ionicons name="people" size={16} color={THEME.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pickName}>{g.name}</Text>
                        <Text style={styles.pickSub}>{g.member_count} member(s)</Text>
                      </View>
                      <Ionicons
                        name={checked ? "checkbox" : "square-outline"}
                        size={22}
                        color={checked ? THEME.primary : THEME.textMuted}
                      />
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Invite Individuals */}
            <Text style={styles.label}>
              Invite People ({selectedUserIds.length} selected)
            </Text>
            <TextInput
              style={[styles.input, { marginBottom: 8 }]}
              value={search}
              onChangeText={setSearch}
              placeholder="Search members…"
              placeholderTextColor={THEME.textMuted}
            />
            <View style={styles.listCard}>
              {filteredMembers.length === 0 ? (
                <Text style={styles.mutedHint}>No members found.</Text>
              ) : (
                filteredMembers.map((m, i) => {
                  const checked = selectedUserIds.includes(m.id);
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => toggle(selectedUserIds, m.id, setSelectedUserIds)}
                      style={[
                        styles.pickRow,
                        i === filteredMembers.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <Avatar name={m.full_name} size={32} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pickName}>{m.full_name}</Text>
                        <Text style={styles.pickSub}>{m.email}</Text>
                      </View>
                      <Ionicons
                        name={checked ? "checkbox" : "square-outline"}
                        size={22}
                        color={checked ? THEME.primary : THEME.textMuted}
                      />
                    </Pressable>
                  );
                })
              )}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Invite More People / Group Modal */}
      <Modal
        visible={inviteEvent !== null}
        animationType="slide"
        onRequestClose={() => setInviteEvent(null)}
      >
        <SafeAreaView style={styles.modalSafe} edges={["top", "bottom"]}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setInviteEvent(null)}>
              <Text style={styles.modalCancel}>Cancel</Text>
            </Pressable>
            <Text style={styles.modalTitle} numberOfLines={1}>
              Invite to Event
            </Text>
            <Pressable onPress={() => void handleSendInvites()} disabled={inviting}>
              <Text style={[styles.modalDone, inviting && { opacity: 0.5 }]}>
                {inviting ? "Sending…" : "Send"}
              </Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            <Text style={styles.eventBanner}>{inviteEvent?.title}</Text>

            <Text style={styles.label}>
              Send to Groups ({inviteGroupIds.length} selected)
            </Text>
            {groups.length === 0 ? (
              <Text style={styles.mutedHint}>No groups yet.</Text>
            ) : (
              <View style={styles.listCard}>
                {groups.map((g, i) => {
                  const checked = inviteGroupIds.includes(g.id);
                  return (
                    <Pressable
                      key={g.id}
                      onPress={() => toggle(inviteGroupIds, g.id, setInviteGroupIds)}
                      style={[styles.pickRow, i === groups.length - 1 && { borderBottomWidth: 0 }]}
                    >
                      <View style={styles.groupIcon}>
                        <Ionicons name="people" size={16} color={THEME.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pickName}>{g.name}</Text>
                        <Text style={styles.pickSub}>{g.member_count} member(s)</Text>
                      </View>
                      <Ionicons
                        name={checked ? "checkbox" : "square-outline"}
                        size={22}
                        color={checked ? THEME.primary : THEME.textMuted}
                      />
                    </Pressable>
                  );
                })}
              </View>
            )}

            <Text style={styles.label}>
              Invite Individuals ({inviteUserIds.length} selected)
            </Text>
            <TextInput
              style={[styles.input, { marginBottom: 8 }]}
              value={search}
              onChangeText={setSearch}
              placeholder="Search members…"
              placeholderTextColor={THEME.textMuted}
            />
            <View style={styles.listCard}>
              {filteredMembers.map((m, i) => {
                const checked = inviteUserIds.includes(m.id);
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => toggle(inviteUserIds, m.id, setInviteUserIds)}
                    style={[
                      styles.pickRow,
                      i === filteredMembers.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <Avatar name={m.full_name} size={32} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickName}>{m.full_name}</Text>
                      <Text style={styles.pickSub}>{m.email}</Text>
                    </View>
                    <Ionicons
                      name={checked ? "checkbox" : "square-outline"}
                      size={22}
                      color={checked ? THEME.primary : THEME.textMuted}
                    />
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: THEME.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  scopeRow: { flexDirection: "row", gap: 6 },
  scopeChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: THEME.surfaceAlt,
  },
  scopeChipActive: { backgroundColor: THEME.primary },
  scopeText: { fontSize: 12, fontWeight: "700", color: THEME.text },
  createBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: THEME.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  createBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  content: { padding: 14, paddingBottom: GLASS_TAB_BAR_CLEARANCE, gap: 10 },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 14,
    overflow: "hidden",
  },
  bannerImg: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: 10,
    marginBottom: 10,
    backgroundColor: THEME.surfaceAlt,
  },
  imagePicker: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: THEME.border,
    backgroundColor: THEME.surface,
    overflow: "hidden",
    position: "relative",
  },
  pickedBanner: { width: "100%", height: "100%" },
  removeImgBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  imagePrompt: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6 },
  imagePromptText: { fontSize: 13, fontWeight: "700", color: THEME.primary },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  dateBadge: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: THEME.primarySubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  eventTitle: { fontSize: 15, fontWeight: "800", color: THEME.text },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  visText: { fontSize: 11, fontWeight: "700" },
  metaText: { fontSize: 11, color: THEME.textMuted },
  desc: { fontSize: 13, color: THEME.text, lineHeight: 19, marginTop: 10 },
  detailsRow: { marginTop: 10, gap: 3 },
  detailLine: { fontSize: 12, color: THEME.text },
  statsLine: { fontSize: 12, color: THEME.primary, fontWeight: "600", marginTop: 2 },
  actionsRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    height: 36,
    borderRadius: 8,
    backgroundColor: THEME.surfaceAlt,
  },
  actionText: { fontSize: 12, fontWeight: "700", color: THEME.text },
  inviteBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: THEME.primarySubtle,
  },
  inviteBtnText: { fontSize: 12, fontWeight: "700", color: THEME.primary },
  empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: "700", color: THEME.text },
  emptyHint: { fontSize: 13, color: THEME.textMuted, textAlign: "center", maxWidth: 270 },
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
  modalCancel: { fontSize: 14, fontWeight: "600", color: THEME.textMuted },
  modalDone: { fontSize: 14, fontWeight: "700", color: THEME.primary },
  modalBody: { padding: 16, paddingBottom: 40 },
  eventBanner: { fontSize: 16, fontWeight: "800", color: THEME.text, marginBottom: 4 },
  label: { fontSize: 12, fontWeight: "700", color: THEME.text, marginTop: 12, marginBottom: 6 },
  input: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    color: THEME.text,
  },
  dateField: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
  },
  dateFieldText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: THEME.text,
  },
  iosDatePickerCard: {
    marginTop: 10,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    overflow: "hidden",
  },
  iosDateDoneBtn: {
    alignSelf: "flex-end",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: THEME.border,
  },
  iosDateDoneText: {
    fontSize: 14,
    fontWeight: "700",
    color: THEME.primary,
  },
  visChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  visChipActive: { backgroundColor: THEME.primary, borderColor: THEME.primary },
  visChipText: { fontSize: 12, fontWeight: "700", color: THEME.text },
  listCard: {
    backgroundColor: THEME.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    paddingHorizontal: 12,
  },
  pickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: THEME.border,
  },
  groupIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: THEME.primarySubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  pickName: { fontSize: 13, fontWeight: "600", color: THEME.text },
  pickSub: { fontSize: 11, color: THEME.textMuted },
  mutedHint: { fontSize: 12, color: THEME.textMuted, paddingVertical: 8 },
});
