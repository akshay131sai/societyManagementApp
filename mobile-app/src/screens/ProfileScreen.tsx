import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { Avatar } from "../components/Avatar";
import { api, ApiError, apiUpload, resolveMediaUrl } from "../services/api";
import type { PushRegistrationStatus } from "../services/notifications";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import { formatRole } from "../theme";
import type { MeResponse, Principal } from "../types";

const SUGGESTED_INTERESTS = [
  "Cooking",
  "Cricket",
  "Reading",
  "Yoga",
  "Music",
  "Gardening",
  "Photography",
  "Travel",
  "Cycling",
  "Chess",
  "Badminton",
  "Fitness",
];

interface ProfileScreenProps {
  me: MeResponse;
  onSignOut: () => void;
  onProfileUpdated?: (patch: Partial<Principal>) => void;
  pushStatus?: PushRegistrationStatus;
  pushMessage?: string;
  onRefreshPush?: () => Promise<void>;
}

const BROADCAST_TARGETS = [
  { label: "Notices", value: "/app/notices" },
  { label: "Dashboard", value: "/app/dashboard" },
  { label: "Visitors", value: "/app/visitors" },
  { label: "Family / Vaccines", value: "/app/family" },
  { label: "Bills", value: "/app/bills" },
];

export function ProfileScreen({
  me,
  onSignOut,
  onProfileUpdated,
  pushStatus = "undetermined",
  pushMessage,
  onRefreshPush,
}: ProfileScreenProps) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const principal = me.principal;
  const displayName = principal.display_name || principal.email;
  const roles = principal.roles ?? [];
  const permissions = principal.permissions ?? [];
  const savedInterests = principal.interests ?? [];

  const [editOpen, setEditOpen] = useState(false);
  const [nameInput, setNameInput] = useState(principal.display_name ?? "");
  const [phoneInput, setPhoneInput] = useState(principal.phone ?? "");
  const [bioInput, setBioInput] = useState(principal.bio ?? "");
  const [interestsInput, setInterestsInput] = useState<string[]>(savedInterests);
  const [interestDraft, setInterestDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canBroadcast = permissions.includes("notification.send");
  const [enablingPush, setEnablingPush] = useState(false);
  const [sendingTestPush, setSendingTestPush] = useState(false);
  const [runningVaccines, setRunningVaccines] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastBody, setBroadcastBody] = useState("");
  const [broadcastLink, setBroadcastLink] = useState("/app/notices");
  const [broadcasting, setBroadcasting] = useState(false);
  const [broadcastError, setBroadcastError] = useState<string | null>(null);

  useEffect(() => {
    if (!editOpen) return;
    setNameInput(principal.display_name ?? "");
    setPhoneInput(principal.phone ?? "");
    setBioInput(principal.bio ?? "");
    setInterestsInput(principal.interests ?? []);
    setInterestDraft("");
    setFormError(null);
  }, [editOpen, principal]);

  const pickAndUpload = async (kind: "avatar" | "banner") => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission required", "Allow photo library access to upload an image.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: kind === "avatar" ? [1, 1] : [16, 7],
      quality: 0.85,
    });

    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const uri = asset.uri;
    const rawName = asset.fileName || `${kind}.jpg`;
    const ext = rawName.split(".").pop()?.toLowerCase() || "jpg";
    const safeExt = ["png", "jpg", "jpeg", "webp"].includes(ext) ? ext : "jpg";
    const mime = safeExt === "png" ? "image/png" : safeExt === "webp" ? "image/webp" : "image/jpeg";

    const form = new FormData();
    form.append("file", {
      uri,
      name: `${kind}.${safeExt}`,
      type: mime,
    } as unknown as Blob);

    const setBusy = kind === "avatar" ? setUploadingAvatar : setUploadingBanner;
    setBusy(true);
    try {
      if (kind === "avatar") {
        const res = await apiUpload<{ avatar_url: string | null }>("/auth/profile/avatar", form);
        onProfileUpdated?.({ avatar_url: res.avatar_url });
      } else {
        const res = await apiUpload<{ banner_url: string | null }>("/auth/profile/banner", form);
        onProfileUpdated?.({ banner_url: res.banner_url });
      }
    } catch (e) {
      Alert.alert("Upload failed", e instanceof ApiError ? e.message : "Could not upload image.");
    } finally {
      setBusy(false);
    }
  };

  const removeImage = async (kind: "avatar" | "banner") => {
    const setBusy = kind === "avatar" ? setUploadingAvatar : setUploadingBanner;
    setBusy(true);
    try {
      if (kind === "avatar") {
        await api.delete("/auth/profile/avatar");
        onProfileUpdated?.({ avatar_url: null });
      } else {
        await api.delete("/auth/profile/banner");
        onProfileUpdated?.({ banner_url: null });
      }
    } catch (e) {
      Alert.alert("Remove failed", e instanceof ApiError ? e.message : "Could not remove image.");
    } finally {
      setBusy(false);
    }
  };

  const promptImageOptions = (kind: "avatar" | "banner") => {
    const hasCurrent = kind === "avatar" ? Boolean(principal.avatar_url) : Boolean(principal.banner_url);
    const label = kind === "avatar" ? "Profile Picture" : "Banner Image";
    const buttons: { text: string; style?: "cancel" | "destructive" | "default"; onPress?: () => void }[] = [
      { text: hasCurrent ? "Change Photo" : "Upload Photo", onPress: () => void pickAndUpload(kind) },
    ];
    if (hasCurrent) {
      buttons.push({
        text: "Remove Photo",
        style: "destructive",
        onPress: () => void removeImage(kind),
      });
    }
    buttons.push({ text: "Cancel", style: "cancel" });
    Alert.alert(label, "Choose an option", buttons);
  };

  const addInterest = (raw?: string) => {
    const label = (raw ?? interestDraft).trim().slice(0, 40);
    if (!label) return;
    if (interestsInput.some((i) => i.toLowerCase() === label.toLowerCase())) {
      setInterestDraft("");
      return;
    }
    if (interestsInput.length >= 20) {
      setFormError("You can add up to 20 interests.");
      return;
    }
    setInterestsInput((prev) => [...prev, label]);
    setInterestDraft("");
  };

  const saveProfile = async () => {
    if (nameInput.trim().length < 2) {
      setFormError("Display name must be at least 2 characters.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const updated = await api.patch<{
        display_name: string;
        phone: string | null;
        bio: string | null;
        interests: string[];
        avatar_url: string | null;
        banner_url: string | null;
      }>("/auth/profile", {
        display_name: nameInput.trim(),
        phone: phoneInput.trim(),
        bio: bioInput.trim(),
        interests: interestsInput,
      });
      onProfileUpdated?.({
        display_name: updated.display_name,
        phone: updated.phone,
        bio: updated.bio,
        interests: updated.interests,
        avatar_url: updated.avatar_url,
        banner_url: updated.banner_url,
      });
      setEditOpen(false);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleEnablePush = async () => {
    if (!onRefreshPush) return;
    setEnablingPush(true);
    try {
      await onRefreshPush();
    } finally {
      setEnablingPush(false);
    }
  };

  const handleTestPush = async (target: "self" | "all" = "self") => {
    setSendingTestPush(true);
    try {
      const res = await api.post<{
        recipients: number;
        devices_targeted: number;
        expo_sent: number;
        fcm_sent: number;
        failed: number;
        fcm_configured: boolean;
        fcm_project_id: string | null;
      }>("/notifications/test-push", { target });
      Alert.alert(
        "Test Push Sent",
        `FCM: ${res.fcm_configured ? `Ready (${res.fcm_project_id})` : "Not configured"}\nUsers: ${res.recipients} · Devices: ${res.devices_targeted}\nFCM sent: ${res.fcm_sent} · Expo sent: ${res.expo_sent} · Failed: ${res.failed}`,
      );
    } catch (e) {
      Alert.alert("Failed", e instanceof ApiError ? e.message : "Could not send test push.");
    } finally {
      setSendingTestPush(false);
    }
  };

  const handleRunVaccinationReminders = async () => {
    setRunningVaccines(true);
    try {
      const res = await api.post<{ recipients: number }>(
        "/notifications/run-vaccination-reminders",
      );
      Alert.alert(
        "Vaccination Reminders Sent",
        res.recipients > 0
          ? `Sent overdue / due-soon alerts to ${res.recipients} flat admin(s).`
          : "No infants have vaccinations overdue or due within 7 days right now.",
      );
    } catch (e) {
      Alert.alert(
        "Failed",
        e instanceof ApiError ? e.message : "Could not run vaccination reminders.",
      );
    } finally {
      setRunningVaccines(false);
    }
  };

  const handleSendBroadcast = async () => {
    if (broadcastTitle.trim().length < 2 || !broadcastBody.trim()) {
      setBroadcastError("Enter both a title and a message.");
      return;
    }
    setBroadcasting(true);
    setBroadcastError(null);
    try {
      const res = await api.post<{ recipients: number }>("/notifications/broadcast", {
        title: broadcastTitle.trim(),
        body: broadcastBody.trim(),
        link: broadcastLink,
      });
      setBroadcastOpen(false);
      setBroadcastTitle("");
      setBroadcastBody("");
      Alert.alert(
        "Broadcast Sent",
        `Delivered push & in-app alert to ${res.recipients} member(s).`,
      );
    } catch (e) {
      setBroadcastError(e instanceof ApiError ? e.message : "Could not send broadcast.");
    } finally {
      setBroadcasting(false);
    }
  };

  const avatarUri = resolveMediaUrl(principal.avatar_url);
  const bannerUri = resolveMediaUrl(principal.banner_url);

  return (
    <View style={styles.flex}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Hero Card with clickable Banner + clickable Avatar */}
        <View style={styles.heroCard}>
          <Pressable
            style={[styles.banner, { backgroundColor: theme.primary }]}
            onPress={() => promptImageOptions("banner")}
          >
            {bannerUri ? (
              <Image source={{ uri: bannerUri }} style={styles.bannerImg} resizeMode="cover" />
            ) : null}
            <View style={styles.bannerBtn}>
              {uploadingBanner ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="image-outline" size={14} color="#FFFFFF" />
                  <Text style={styles.bannerBtnText}>
                    {bannerUri ? "Change Banner" : "Add Banner"}
                  </Text>
                </>
              )}
            </View>
          </Pressable>

          <View style={styles.heroBody}>
            <Pressable
              style={styles.avatarWrap}
              onPress={() => promptImageOptions("avatar")}
              accessibilityLabel="Change profile picture"
            >
              <Avatar name={displayName} imageUrl={avatarUri} size={86} />
              <View style={[styles.cameraBadge, { backgroundColor: theme.primary }]}>
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="camera" size={14} color="#FFFFFF" />
                )}
              </View>
            </Pressable>

            <Text style={styles.name}>{displayName}</Text>
            <Text style={styles.email}>{principal.email}</Text>

            <View style={styles.roleRow}>
              {roles.length > 0 ? (
                roles.map((r) => (
                  <View key={r} style={styles.rolePill}>
                    <Text style={styles.roleText}>{formatRole(r)}</Text>
                  </View>
                ))
              ) : (
                <View style={styles.rolePill}>
                  <Text style={styles.roleText}>Custom Role</Text>
                </View>
              )}
            </View>

            <Pressable style={styles.editBtn} onPress={() => setEditOpen(true)}>
              <Ionicons name="create-outline" size={16} color={theme.primaryForeground} />
              <Text style={styles.editBtnText}>Edit Profile</Text>
            </Pressable>
          </View>
        </View>

        {/* About Me / Bio */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>About Me</Text>
          <Text style={principal.bio ? styles.bioText : styles.emptyPerm}>
            {principal.bio ||
              "No bio added yet. Tap Edit Profile to introduce yourself to your neighbors."}
          </Text>
        </View>

        {/* Interests & Hobbies */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Interests &amp; Hobbies ({savedInterests.length})</Text>
          {savedInterests.length === 0 ? (
            <Text style={styles.emptyPerm}>
              No interests added yet. Share hobbies like reading, yoga, or cricket.
            </Text>
          ) : (
            <View style={styles.permWrap}>
              {savedInterests.map((item) => (
                <View key={item} style={styles.interestChip}>
                  <Text style={styles.interestChipText}>{item}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Account Details */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Account &amp; Society</Text>
          <InfoRow label="Display Name" value={displayName} styles={styles} />
          <InfoRow label="Email" value={principal.email} styles={styles} />
          <InfoRow label="Phone" value={principal.phone ?? "Not added"} styles={styles} />
          <InfoRow
            label="Scope"
            value={
              principal.is_super_admin
                ? "Platform administrator"
                : (me.society?.name ?? "—")
            }
            styles={styles}
          />
          <InfoRow
            label="Identity"
            value={principal.firebase_uid || "—"}
            mono
            styles={styles}
          />
          <InfoRow
            label="Location"
            value={me.society ? `${me.society.city}, ${me.society.state}` : "—"}
            styles={styles}
          />
          <InfoRow
            label="Auth Mode"
            value={me.auth_provider || "dev"}
            isLast
            styles={styles}
          />
        </View>

        {/* Push Notifications */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Push Notifications</Text>
          <View style={styles.notifStatusRow}>
            <Ionicons
              name={pushStatus === "granted" ? "notifications" : "notifications-off-outline"}
              size={20}
              color={pushStatus === "granted" ? theme.primary : theme.textMuted}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.notifStatusTitle}>
                {pushStatus === "granted"
                  ? "Enabled on this device"
                  : pushStatus === "denied"
                    ? "Blocked in device settings"
                    : pushStatus === "simulator"
                      ? "Physical device required for mobile push"
                      : pushStatus === "error"
                        ? "Registration issue"
                        : "Not enabled yet"}
              </Text>
              <Text style={styles.emptyPerm}>
                {pushMessage ||
                  "Visitor arrivals, notices, broadcasts, and twice-daily vaccination reminders (9:00 AM & 6:30 PM IST)."}
              </Text>
            </View>
          </View>

          <View style={styles.notifBtnCol}>
            {pushStatus !== "granted" && onRefreshPush ? (
              <Pressable
                style={[styles.notifSecondaryBtn, enablingPush && { opacity: 0.6 }]}
                disabled={enablingPush}
                onPress={() => void handleEnablePush()}
              >
                <Ionicons name="notifications-outline" size={16} color={theme.primary} />
                <Text style={styles.mediaQuickText}>
                  {enablingPush ? "Enabling…" : "Enable / Retry Push Registration"}
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              style={[styles.notifSecondaryBtn, sendingTestPush && { opacity: 0.6 }]}
              disabled={sendingTestPush}
              onPress={() => void handleTestPush("self")}
            >
              <Ionicons name="paper-plane-outline" size={16} color={theme.primary} />
              <Text style={styles.mediaQuickText}>
                {sendingTestPush ? "Sending…" : "Send Test Push (My Devices)"}
              </Text>
            </Pressable>

            {canBroadcast ? (
              <>
                <Pressable
                  style={[styles.notifSecondaryBtn, sendingTestPush && { opacity: 0.6 }]}
                  disabled={sendingTestPush}
                  onPress={() => void handleTestPush("all")}
                >
                  <Ionicons name="notifications-outline" size={16} color={theme.primary} />
                  <Text style={styles.mediaQuickText}>
                    {sendingTestPush ? "Sending…" : "Test Push (All Members)"}
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.notifPrimaryBtn}
                  onPress={() => {
                    setBroadcastError(null);
                    setBroadcastOpen(true);
                  }}
                >
                  <Ionicons name="megaphone-outline" size={16} color={theme.primaryForeground} />
                  <Text style={styles.editBtnText}>Broadcast Message</Text>
                </Pressable>

                <Pressable
                  style={[styles.notifSecondaryBtn, runningVaccines && { opacity: 0.6 }]}
                  disabled={runningVaccines}
                  onPress={() => void handleRunVaccinationReminders()}
                >
                  <Ionicons name="medkit-outline" size={16} color={theme.primary} />
                  <Text style={styles.mediaQuickText}>
                    {runningVaccines ? "Sending…" : "Send Vaccine Reminders Now"}
                  </Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </View>

        {/* Permissions */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Permissions ({permissions.length})</Text>
          {permissions.length === 0 ? (
            <Text style={styles.emptyPerm}>No permissions assigned.</Text>
          ) : (
            <View style={styles.permWrap}>
              {permissions.map((perm) => (
                <View key={perm} style={styles.permChip}>
                  <Text style={styles.permChipText}>{perm}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Subscription Details */}
        {me.subscription ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Subscription</Text>
            <InfoRow label="Plan" value={me.subscription.plan_name ?? "—"} styles={styles} />
            <InfoRow label="Status" value={me.subscription.status} styles={styles} />
            <InfoRow
              label="Days Remaining"
              value={`${me.subscription.days_remaining} days`}
              styles={styles}
            />
            <InfoRow
              label="Valid Until"
              value={me.subscription.end_date}
              isLast
              styles={styles}
            />
          </View>
        ) : null}

        {/* Sign Out */}
        <Pressable style={styles.signOutBtn} onPress={onSignOut}>
          <Ionicons name="log-out-outline" size={18} color={theme.danger} />
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        visible={editOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setEditOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Profile</Text>
              <Pressable onPress={() => setEditOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>

            {formError ? <Text style={styles.errorBox}>{formError}</Text> : null}

            <View style={styles.mediaQuickRow}>
              <Pressable style={styles.mediaQuickBtn} onPress={() => promptImageOptions("avatar")}>
                <Ionicons name="camera-outline" size={16} color={theme.primary} />
                <Text style={styles.mediaQuickText}>Profile Photo</Text>
              </Pressable>
              <Pressable style={styles.mediaQuickBtn} onPress={() => promptImageOptions("banner")}>
                <Ionicons name="image-outline" size={16} color={theme.primary} />
                <Text style={styles.mediaQuickText}>Banner Image</Text>
              </Pressable>
            </View>

            <Text style={styles.label}>Display Name *</Text>
            <TextInput
              style={styles.input}
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="Your name"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.label}>Mobile Number (optional)</Text>
            <TextInput
              style={styles.input}
              value={phoneInput}
              onChangeText={setPhoneInput}
              keyboardType="phone-pad"
              maxLength={15}
              placeholder="9876543210"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.label}>Bio / Introduce Yourself</Text>
            <TextInput
              style={[styles.input, { height: 96, textAlignVertical: "top" }]}
              value={bioInput}
              onChangeText={setBioInput}
              multiline
              maxLength={1000}
              placeholder="Tell your neighbors a little about yourself…"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.label}>Interests &amp; Hobbies ({interestsInput.length}/20)</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={interestDraft}
                onChangeText={setInterestDraft}
                onSubmitEditing={() => addInterest()}
                placeholder="e.g. Cricket, Cooking, Yoga"
                placeholderTextColor={theme.textMuted}
              />
              <Pressable style={styles.addTagBtn} onPress={() => addInterest()}>
                <Text style={styles.editBtnText}>Add</Text>
              </Pressable>
            </View>

            {interestsInput.length > 0 ? (
              <View style={[styles.permWrap, { marginTop: 10 }]}>
                {interestsInput.map((item) => (
                  <Pressable
                    key={item}
                    style={styles.selectedInterestChip}
                    onPress={() => setInterestsInput((prev) => prev.filter((i) => i !== item))}
                  >
                    <Text style={styles.interestChipText}>{item}</Text>
                    <Ionicons name="close-circle" size={14} color={theme.primary} />
                  </Pressable>
                ))}
              </View>
            ) : null}

            <Text style={styles.suggestLabel}>Quick suggestions:</Text>
            <View style={styles.permWrap}>
              {SUGGESTED_INTERESTS.filter(
                (s) => !interestsInput.some((i) => i.toLowerCase() === s.toLowerCase()),
              ).map((s) => (
                <Pressable
                  key={s}
                  style={styles.permChip}
                  onPress={() => addInterest(s)}
                >
                  <Text style={styles.permChipText}>+ {s}</Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setEditOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.saveBtn, saving && { opacity: 0.6 }]}
                disabled={saving}
                onPress={() => void saveProfile()}
              >
                <Text style={styles.editBtnText}>{saving ? "Saving…" : "Save Profile"}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Broadcast Modal */}
      <Modal
        visible={broadcastOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setBroadcastOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Broadcast Announcement</Text>
              <Pressable onPress={() => setBroadcastOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>

            <Text style={styles.emptyPerm}>
              Sends an instant mobile push + desktop alert + in-app notification to all society members.
            </Text>

            {broadcastError ? (
              <Text style={[styles.errorBox, { marginTop: 10 }]}>{broadcastError}</Text>
            ) : null}

            <Text style={styles.label}>Title *</Text>
            <TextInput
              style={styles.input}
              value={broadcastTitle}
              onChangeText={setBroadcastTitle}
              maxLength={200}
              placeholder="e.g. Water Supply Maintenance Tonight"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.label}>Message *</Text>
            <TextInput
              style={[styles.input, { height: 96, textAlignVertical: "top" }]}
              value={broadcastBody}
              onChangeText={setBroadcastBody}
              multiline
              maxLength={1000}
              placeholder="Write your announcement…"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.label}>Open Screen on Tap</Text>
            <View style={styles.permWrap}>
              {BROADCAST_TARGETS.map((target) => {
                const selected = broadcastLink === target.value;
                return (
                  <Pressable
                    key={target.value}
                    style={[
                      styles.permChip,
                      selected && { backgroundColor: theme.primarySubtle, borderColor: theme.primary },
                    ]}
                    onPress={() => setBroadcastLink(target.value)}
                  >
                    <Text
                      style={[
                        styles.permChipText,
                        { fontFamily: undefined },
                        selected && { color: theme.primary, fontWeight: "700" },
                      ]}
                    >
                      {target.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setBroadcastOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.saveBtn, broadcasting && { opacity: 0.6 }]}
                disabled={broadcasting}
                onPress={() => void handleSendBroadcast()}
              >
                <Text style={styles.editBtnText}>
                  {broadcasting ? "Sending…" : "Send Broadcast"}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

function InfoRow({
  label,
  value,
  isLast,
  mono,
  styles,
}: {
  label: string;
  value: string;
  isLast?: boolean;
  mono?: boolean;
  styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <View style={[styles.infoRow, isLast && { borderBottomWidth: 0 }]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text
        style={[
          styles.infoValue,
          mono && { fontFamily: "monospace", fontSize: 11 },
        ]}
        selectable
      >
        {value}
      </Text>
    </View>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    container: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    heroCard: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(12, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      overflow: "hidden",
      marginBottom: 16,
    },
    banner: {
      height: 132,
      width: "100%",
      justifyContent: "flex-start",
      alignItems: "flex-end",
      padding: 10,
    },
    bannerImg: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      width: "100%",
      height: "100%",
    },
    bannerBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      backgroundColor: "rgba(0,0,0,0.48)",
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
    },
    bannerBtnText: { fontSize: 11, fontWeight: "700", color: "#FFFFFF" },
    heroBody: {
      alignItems: "center",
      paddingHorizontal: 16,
      paddingBottom: 20,
    },
    avatarWrap: {
      marginTop: -44,
      borderRadius: 999,
      borderWidth: 4,
      borderColor: theme.surface,
    },
    cameraBadge: {
      position: "absolute",
      right: 0,
      bottom: 0,
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderColor: theme.surface,
    },
    name: { fontSize: 20, fontWeight: "700", color: theme.text, marginTop: 10 },
    email: { fontSize: 13, color: theme.textMuted, marginTop: 2 },
    roleRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6, marginTop: 10 },
    rolePill: { backgroundColor: theme.primarySubtle, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    roleText: { fontSize: 11, fontWeight: "700", color: theme.primary },
    editBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingHorizontal: 18,
      paddingVertical: 9,
      marginTop: 14,
    },
    editBtnText: { fontSize: 13, fontWeight: "700", color: theme.primaryForeground },
    sectionCard: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      paddingHorizontal: 16,
      paddingVertical: 14,
      marginBottom: 16,
    },
    sectionTitle: {
      fontSize: 12,
      fontWeight: "700",
      color: theme.textMuted,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      marginBottom: 8,
    },
    bioText: { fontSize: 14, color: theme.text, lineHeight: 20 },
    emptyPerm: { fontSize: 13, color: theme.textMuted, lineHeight: 18 },
    permWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    interestChip: {
      backgroundColor: theme.primarySubtle,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 5,
    },
    selectedInterestChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      backgroundColor: theme.primarySubtle,
      borderRadius: 999,
      paddingHorizontal: 11,
      paddingVertical: 5,
    },
    interestChipText: { fontSize: 12, fontWeight: "600", color: theme.primary },
    permChip: {
      backgroundColor: theme.surfaceAlt,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    permChipText: { fontFamily: "monospace", fontSize: 11, color: theme.textMuted },
    infoRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
      gap: 12,
    },
    infoLabel: { fontSize: 13, color: theme.textMuted },
    infoValue: { fontSize: 13, fontWeight: "600", color: theme.text, flexShrink: 1, textAlign: "right" },
    signOutBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: theme.dangerSubtle,
      borderRadius: Math.max(8, theme.radius - 2),
      paddingVertical: 13,
    },
    signOutText: { fontSize: 14, fontWeight: "700", color: theme.danger },
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalScroll: { maxHeight: "90%" },
    modalCard: { backgroundColor: theme.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 34 },
    modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
    modalTitle: { fontSize: 18, fontWeight: "700", color: theme.text },
    mediaQuickRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
    mediaQuickBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.primarySubtle,
      paddingVertical: 10,
      borderRadius: 10,
    },
    mediaQuickText: { fontSize: 12, fontWeight: "700", color: theme.primary },
    notifStatusRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      marginBottom: 12,
    },
    notifStatusTitle: {
      fontSize: 14,
      fontWeight: "700",
      color: theme.text,
      marginBottom: 2,
    },
    notifBtnCol: { gap: 8 },
    notifPrimaryBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.primary,
      paddingVertical: 11,
      borderRadius: 10,
    },
    notifSecondaryBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.primarySubtle,
      paddingVertical: 11,
      borderRadius: 10,
    },
    label: { fontSize: 12, fontWeight: "600", color: theme.textMuted, marginTop: 10, marginBottom: 4 },
    suggestLabel: { fontSize: 11, color: theme.textMuted, marginTop: 12, marginBottom: 6 },
    input: {
      backgroundColor: theme.background,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontSize: 14,
      color: theme.text,
    },
    addTagBtn: { backgroundColor: theme.primary, borderRadius: 8, paddingHorizontal: 16, justifyContent: "center" },
    errorBox: { fontSize: 12, color: theme.danger, backgroundColor: theme.dangerSubtle, padding: 8, borderRadius: 6, marginBottom: 6 },
    modalActions: { flexDirection: "row", gap: 10, marginTop: 18 },
    cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: theme.border, alignItems: "center" },
    cancelText: { fontSize: 14, fontWeight: "600", color: theme.text },
    saveBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, backgroundColor: theme.primary, alignItems: "center" },
  });
