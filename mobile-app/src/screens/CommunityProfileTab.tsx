import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

import { toastError, toastSuccess, toastWarning } from "../services/toast";
import { Avatar } from "../components/Avatar";
import { GLASS_TAB_BAR_CLEARANCE } from "../components/GlassTabBar";
import { ApiError, api, apiUpload, resolveMediaUrl } from "../services/api";
import type { MeResponse, Principal } from "../types";

const THEME = {
  bg: "#F5F3FF",
  surface: "#FFFFFF",
  surfaceAlt: "#F3F4F6",
  primary: "#4F46E5",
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

const SUGGESTED_INTERESTS = [
  "Cricket",
  "Fitness",
  "Music",
  "Travel",
  "Photography",
  "Cooking",
  "Reading",
  "Yoga",
  "Gardening",
  "Cycling",
  "Badminton",
  "Chess",
];

export interface CommunityProfileData {
  user_id: string | null;
  email: string;
  display_name: string;
  phone?: string | null;
  avatar_url?: string | null;
  banner_url?: string | null;
  bio?: string | null;
  interests?: string[];
  date_of_birth?: string | null;
  show_phone_publicly?: boolean;
  show_email_publicly?: boolean;
  show_dob_publicly?: boolean;
  is_society_admin: boolean;
  app_role: "SOCIETY_ADMIN" | "USER";
  posts_count: number;
  groups_count: number;
}

interface CommunityProfileTabProps {
  me: MeResponse;
  profile: CommunityProfileData | null;
  groupsCount: number;
  onUpdated: (next: CommunityProfileData) => void;
  onPrincipalUpdated?: (patch: Partial<Principal>) => void;
}

export function CommunityProfileTab({
  me,
  profile,
  groupsCount,
  onUpdated,
  onPrincipalUpdated,
}: CommunityProfileTabProps) {
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [dobInput, setDobInput] = useState("");
  const [bioInput, setBioInput] = useState("");
  const [interestsInput, setInterestsInput] = useState<string[]>([]);
  const [interestDraft, setInterestDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [savingPermKey, setSavingPermKey] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const showPhonePublicly = Boolean(profile?.show_phone_publicly);
  const showEmailPublicly = Boolean(profile?.show_email_publicly);
  const showDobPublicly = Boolean(profile?.show_dob_publicly);

  const toggleVisibility = async (
    key: "show_phone_publicly" | "show_email_publicly" | "show_dob_publicly",
    value: boolean,
  ) => {
    const prevProfile = profile;
    if (profile) {
      onUpdated({ ...profile, [key]: value });
    }
    setSavingPermKey(key);
    try {
      const updated = await api.patch<CommunityProfileData>("/social/profile", {
        [key]: value,
      });
      onUpdated(updated);
    } catch (e) {
      if (prevProfile) onUpdated(prevProfile);
      toastError("Update failed", e instanceof ApiError ? e.message : "Could not update permission.");
    } finally {
      setSavingPermKey(null);
    }
  };

  const displayName = profile?.display_name || me.principal.display_name || me.principal.email;
  const email = profile?.email || me.principal.email;
  const avatarUrl = profile?.avatar_url ?? me.principal.avatar_url ?? null;
  const phone = profile?.phone ?? me.principal.phone ?? null;
  const bio = profile?.bio ?? me.principal.bio ?? null;
  const dob = profile?.date_of_birth ?? null;
  const interests = profile?.interests ?? me.principal.interests ?? [];
  const isAdmin = profile?.is_society_admin ?? me.principal.roles.includes("SOCIETY_ADMIN");

  useEffect(() => {
    if (!editing) return;
    setNameInput(displayName);
    setPhoneInput(phone ?? "");
    setDobInput(dob ?? "");
    setBioInput(bio ?? "");
    setInterestsInput(interests);
    setInterestDraft("");
  }, [editing, displayName, phone, dob, bio]);

  const handlePickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toastWarning("Permission required", "Allow photo library access to upload a profile picture.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    const rawName = asset.fileName || "avatar.jpg";
    const ext = rawName.split(".").pop()?.toLowerCase() || "jpg";
    const safeExt = ["png", "jpg", "jpeg", "webp"].includes(ext) ? ext : "jpg";
    const mime =
      safeExt === "png" ? "image/png" : safeExt === "webp" ? "image/webp" : "image/jpeg";

    const form = new FormData();
    form.append("file", {
      uri: asset.uri,
      name: `avatar.${safeExt}`,
      type: mime,
    } as unknown as Blob);

    setUploadingAvatar(true);
    try {
      const res = await apiUpload<{ avatar_url: string | null }>("/auth/profile/avatar", form);
      onPrincipalUpdated?.({ avatar_url: res.avatar_url });
      if (profile) {
        onUpdated({ ...profile, avatar_url: res.avatar_url });
      }
      toastSuccess("Updated", "Profile picture updated.");
    } catch (e) {
      toastError("Upload failed", e instanceof ApiError ? e.message : "Could not upload image.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    try {
      await api.delete("/auth/profile/avatar");
      onPrincipalUpdated?.({ avatar_url: null });
      if (profile) {
        onUpdated({ ...profile, avatar_url: null });
      }
    } catch (e) {
      toastError("Failed", e instanceof ApiError ? e.message : "Could not remove photo.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const toggleInterest = (label: string) => {
    const exists = interestsInput.some((i) => i.toLowerCase() === label.toLowerCase());
    if (exists) {
      setInterestsInput((prev) => prev.filter((i) => i.toLowerCase() !== label.toLowerCase()));
    } else if (interestsInput.length < 20) {
      setInterestsInput((prev) => [...prev, label]);
    }
  };

  const addCustomInterest = () => {
    const clean = interestDraft.trim().slice(0, 40);
    if (!clean) return;
    if (!interestsInput.some((i) => i.toLowerCase() === clean.toLowerCase())) {
      setInterestsInput((prev) => [...prev, clean]);
    }
    setInterestDraft("");
  };

  const handleSaveDetails = async () => {
    const cleanDob = dobInput.trim();
    if (cleanDob && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDob)) {
      toastWarning("Invalid date", "Please enter Date of Birth in YYYY-MM-DD format (e.g. 1995-04-12).");
      return;
    }

    setSaving(true);
    try {
      const updated = await api.patch<CommunityProfileData>("/social/profile", {
        display_name: nameInput.trim() || undefined,
        phone: phoneInput.trim(),
        bio: bioInput.trim(),
        date_of_birth: cleanDob || null,
        interests: interestsInput,
      });
      onUpdated(updated);
      onPrincipalUpdated?.({
        display_name: updated.display_name,
        phone: updated.phone ?? null,
        bio: updated.bio ?? null,
        interests: updated.interests ?? [],
      });
      setEditing(false);
      toastSuccess("Profile saved", "Your basic details have been updated.");
    } catch (e) {
      toastError("Save failed", e instanceof ApiError ? e.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Profile Hero Card */}
      <View style={styles.heroCard}>
        <Pressable
          onPress={() => void handlePickAvatar()}
          disabled={uploadingAvatar}
          style={styles.avatarWrap}
        >
          <Avatar
            name={displayName}
            imageUrl={resolveMediaUrl(avatarUrl)}
            size={88}
          />
          <View style={styles.cameraBadge}>
            {uploadingAvatar ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="camera" size={16} color="#FFFFFF" />
            )}
          </View>
        </Pressable>

        <Text style={styles.name}>{displayName}</Text>
        <Text style={styles.email}>{email}</Text>

        <View
          style={[
            styles.rolePill,
            isAdmin ? { backgroundColor: THEME.primarySubtle } : { backgroundColor: THEME.successSubtle },
          ]}
        >
          <Ionicons
            name={isAdmin ? "shield-checkmark-outline" : "person-outline"}
            size={13}
            color={isAdmin ? THEME.primary : THEME.success}
          />
          <Text
            style={[
              styles.roleText,
              { color: isAdmin ? THEME.primary : THEME.success },
            ]}
          >
            {isAdmin ? "Society Admin" : "Normal User"}
          </Text>
        </View>

        <View style={styles.photoActions}>
          <Pressable
            style={styles.photoBtn}
            onPress={() => void handlePickAvatar()}
            disabled={uploadingAvatar}
          >
            <Ionicons name="cloud-upload-outline" size={15} color={THEME.primary} />
            <Text style={styles.photoBtnText}>
              {avatarUrl ? "Change Photo" : "Upload Photo"}
            </Text>
          </Pressable>
          {avatarUrl ? (
            <Pressable
              style={[styles.photoBtn, { backgroundColor: THEME.dangerSubtle }]}
              onPress={() => void handleRemoveAvatar()}
              disabled={uploadingAvatar}
            >
              <Ionicons name="trash-outline" size={15} color={THEME.danger} />
              <Text style={[styles.photoBtnText, { color: THEME.danger }]}>Remove</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{groupsCount}</Text>
            <Text style={styles.statLbl}>Groups</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{profile?.posts_count ?? 0}</Text>
            <Text style={styles.statLbl}>Blogs</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{interests.length}</Text>
            <Text style={styles.statLbl}>Interests</Text>
          </View>
        </View>
      </View>

      {/* Basic Details Card */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Basic Details</Text>
          <Pressable
            onPress={() => setEditing((v) => !v)}
            style={styles.editPill}
          >
            <Ionicons
              name={editing ? "close" : "create-outline"}
              size={15}
              color={THEME.primary}
            />
            <Text style={styles.editPillText}>{editing ? "Cancel" : "Edit"}</Text>
          </Pressable>
        </View>

        {!editing ? (
          <View style={{ gap: 12 }}>
            <DetailRow icon="person-outline" label="Full Name" value={displayName} />
            <DetailRow icon="mail-outline" label="Email" value={email} />
            <DetailRow icon="call-outline" label="Phone" value={phone || "Not added"} />
            <DetailRow
              icon="calendar-outline"
              label="Date of Birth"
              value={dob || "Not added"}
            />
            <DetailRow
              icon="business-outline"
              label="Society"
              value={me.society?.name || "—"}
            />
            <DetailRow
              icon="document-text-outline"
              label="Bio"
              value={bio || "Add a short bio about yourself"}
            />

            <View style={{ marginTop: 4 }}>
              <Text style={styles.detailLabel}>Areas of Interest</Text>
              {interests.length === 0 ? (
                <Text style={styles.mutedHint}>No interests added yet. Tap Edit to add some.</Text>
              ) : (
                <View style={styles.chipsWrap}>
                  {interests.map((tag) => (
                    <View key={tag} style={styles.interestChip}>
                      <Text style={styles.interestChipText}>{tag}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>
        ) : (
          <View>
            <Text style={styles.label}>Full Name</Text>
            <TextInput
              style={styles.input}
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="Your name"
              placeholderTextColor={THEME.textMuted}
            />

            <Text style={styles.label}>Phone Number</Text>
            <TextInput
              style={styles.input}
              value={phoneInput}
              onChangeText={setPhoneInput}
              keyboardType="phone-pad"
              maxLength={10}
              placeholder="10-digit mobile number"
              placeholderTextColor={THEME.textMuted}
            />

            <Text style={styles.label}>Date of Birth (YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={dobInput}
              onChangeText={setDobInput}
              placeholder="e.g. 1995-04-12"
              placeholderTextColor={THEME.textMuted}
              autoCapitalize="none"
            />

            <Text style={styles.label}>Bio</Text>
            <TextInput
              style={[styles.input, { height: 78, textAlignVertical: "top", paddingTop: 10 }]}
              value={bioInput}
              onChangeText={setBioInput}
              multiline
              placeholder="Tell your community a bit about yourself…"
              placeholderTextColor={THEME.textMuted}
            />

            <Text style={styles.label}>Areas of Interest</Text>
            <View style={styles.addInterestRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={interestDraft}
                onChangeText={setInterestDraft}
                placeholder="Add custom interest…"
                placeholderTextColor={THEME.textMuted}
                onSubmitEditing={addCustomInterest}
              />
              <Pressable style={styles.addInterestBtn} onPress={addCustomInterest}>
                <Ionicons name="add" size={20} color="#FFFFFF" />
              </Pressable>
            </View>

            {interestsInput.length > 0 ? (
              <View style={[styles.chipsWrap, { marginTop: 10 }]}>
                {interestsInput.map((tag) => (
                  <Pressable
                    key={tag}
                    onPress={() => toggleInterest(tag)}
                    style={[styles.interestChip, styles.interestChipActive]}
                  >
                    <Text style={[styles.interestChipText, { color: "#FFFFFF" }]}>{tag}</Text>
                    <Ionicons name="close" size={13} color="#FFFFFF" />
                  </Pressable>
                ))}
              </View>
            ) : null}

            <Text style={[styles.mutedHint, { marginTop: 10, marginBottom: 6 }]}>
              Suggested interests:
            </Text>
            <View style={styles.chipsWrap}>
              {SUGGESTED_INTERESTS.filter(
                (s) => !interestsInput.some((i) => i.toLowerCase() === s.toLowerCase()),
              ).map((tag) => (
                <Pressable
                  key={tag}
                  onPress={() => toggleInterest(tag)}
                  style={styles.suggestedChip}
                >
                  <Ionicons name="add" size={12} color={THEME.primary} />
                  <Text style={styles.suggestedChipText}>{tag}</Text>
                </Pressable>
              ))}
            </View>

            <Pressable
              style={[styles.saveBtn, saving && { opacity: 0.7 }]}
              onPress={() => void handleSaveDetails()}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={19} color="#FFFFFF" />
                  <Text style={styles.saveBtnText}>Save Profile</Text>
                </>
              )}
            </Pressable>
          </View>
        )}
      </View>

      {/* Permissions Card */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Permissions</Text>
          <Ionicons name="lock-closed-outline" size={16} color={THEME.primary} />
        </View>
        <Text style={[styles.mutedHint, { marginTop: -6, marginBottom: 10 }]}>
          Control which personal details other community members can view publicly.
        </Text>

        <PermissionRow
          icon="call-outline"
          label="Mobile Number"
          value={showPhonePublicly}
          busy={savingPermKey === "show_phone_publicly"}
          onToggle={(v) => void toggleVisibility("show_phone_publicly", v)}
        />
        <PermissionRow
          icon="mail-outline"
          label="Email ID"
          value={showEmailPublicly}
          busy={savingPermKey === "show_email_publicly"}
          onToggle={(v) => void toggleVisibility("show_email_publicly", v)}
        />
        <PermissionRow
          icon="calendar-outline"
          label="Date of Birth"
          value={showDobPublicly}
          busy={savingPermKey === "show_dob_publicly"}
          onToggle={(v) => void toggleVisibility("show_dob_publicly", v)}
          isLast
        />
      </View>
    </ScrollView>
  );
}

function PermissionRow({
  icon,
  label,
  value,
  busy,
  onToggle,
  isLast,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: boolean;
  busy?: boolean;
  onToggle: (next: boolean) => void;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.permRow, isLast && { borderBottomWidth: 0 }]}>
      <View style={styles.detailIcon}>
        <Ionicons name={icon} size={16} color={THEME.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.detailValue}>{label}</Text>
        <Text style={styles.detailLabel}>
          {value ? "Visible to everyone" : "Hidden from others"}
        </Text>
      </View>
      <Switch
        value={value}
        onValueChange={onToggle}
        disabled={busy}
        trackColor={{ false: "#D1D5DB", true: "#A5B4FC" }}
        thumbColor={value ? THEME.primary : "#F9FAFB"}
      />
    </View>
  );
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailIcon}>
        <Ionicons name={icon} size={16} color={THEME.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: THEME.bg },
  content: { padding: 16, paddingBottom: GLASS_TAB_BAR_CLEARANCE, gap: 14 },
  heroCard: {
    backgroundColor: THEME.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 20,
    alignItems: "center",
  },
  avatarWrap: { position: "relative" },
  cameraBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: THEME.primary,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  name: { fontSize: 20, fontWeight: "800", color: THEME.text, marginTop: 12 },
  email: { fontSize: 13, color: THEME.textMuted, marginTop: 2 },
  rolePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginTop: 8,
  },
  roleText: { fontSize: 11, fontWeight: "700" },
  photoActions: { flexDirection: "row", gap: 8, marginTop: 12 },
  photoBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: THEME.primarySubtle,
  },
  photoBtnText: { fontSize: 12, fontWeight: "700", color: THEME.primary },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: THEME.border,
  },
  statBox: { flex: 1, alignItems: "center" },
  statVal: { fontSize: 18, fontWeight: "800", color: THEME.text },
  statLbl: { fontSize: 11, fontWeight: "600", color: THEME.textMuted, marginTop: 1 },
  statDivider: { width: 1, height: 26, backgroundColor: THEME.border },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 16,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: "700", color: THEME.text },
  editPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: THEME.primarySubtle,
  },
  editPillText: { fontSize: 12, fontWeight: "700", color: THEME.primary },
  detailRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  detailIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: THEME.primarySubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  detailLabel: { fontSize: 11, fontWeight: "600", color: THEME.textMuted },
  detailValue: { fontSize: 14, fontWeight: "600", color: THEME.text, marginTop: 1 },
  permRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  mutedHint: { fontSize: 12, color: THEME.textMuted, marginTop: 4 },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
  interestChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: THEME.primarySubtle,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  interestChipActive: { backgroundColor: THEME.primary },
  interestChipText: { fontSize: 12, fontWeight: "600", color: THEME.primary },
  suggestedChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: THEME.surfaceAlt,
    borderWidth: 1,
    borderColor: THEME.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  suggestedChipText: { fontSize: 12, fontWeight: "500", color: THEME.text },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: THEME.text,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: THEME.surfaceAlt,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    color: THEME.text,
  },
  addInterestRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  addInterestBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: THEME.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: THEME.primary,
    borderRadius: 12,
    height: 48,
    marginTop: 18,
  },
  saveBtnText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
});
