import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { toastError, toastSuccess, toastWarning } from "../services/toast";
import { api, ApiError, resolveMediaUrl } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { Complaint, ComplaintDetail } from "../types";
import { showConfirm } from "../services/confirm";

const CATEGORIES = [
  "PLUMBING",
  "ELECTRICAL",
  "LIFT",
  "WATER_SUPPLY",
  "HOUSEKEEPING",
  "COMMON_AREA",
  "SECURITY",
  "PARKING",
  "NOISE",
  "OTHER",
];
const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];

export function displayComplaintStatusLabel(c: Partial<Complaint>): string {
  if (c.status === "RESOLVED") return "RESOLVED";
  if (c.status === "CLOSED") return "CLOSED";
  if (c.status === "REJECTED") return "REJECTED";
  return "PENDING";
}

export function formatComplaintPlace(c: Partial<Complaint>): string {
  const bits: string[] = [];
  if (c.flat_number) bits.push(`Flat ${c.flat_number}`);
  else bits.push("Common area");
  if (c.floor_name) bits.push(c.floor_name);
  if (c.building_name) bits.push(c.building_name);
  return bits.join(" · ");
}

export function RaiseComplaintModal({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("PLUMBING");
  const [priority, setPriority] = useState("MEDIUM");
  const [location, setLocation] = useState("");
  const [photo, setPhoto] = useState<{
    uri: string;
    name: string;
    mime: string;
    base64: string | null;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!visible) return;
    setTitle("");
    setDescription("");
    setCategory("PLUMBING");
    setPriority("MEDIUM");
    setLocation("");
    setPhoto(null);
    setError(null);
    inFlightRef.current = false;
  }, [visible]);

  const setFromAsset = (asset: ImagePicker.ImagePickerAsset) => {
    const rawName = asset.fileName || "complaint.jpg";
    const ext = rawName.split(".").pop()?.toLowerCase() || "jpg";
    const safeExt = ["png", "jpg", "jpeg", "webp"].includes(ext) ? ext : "jpg";
    const mime =
      safeExt === "png" ? "image/png" : safeExt === "webp" ? "image/webp" : "image/jpeg";
    setPhoto({
      uri: asset.uri,
      name: `complaint.${safeExt}`,
      mime,
      base64: asset.base64 ?? null,
    });
  };

  const openCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      toastWarning("Camera permission needed", "Allow camera access to snap an issue photo.");
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 0.5,
      base64: true,
    });
    if (!res.canceled && res.assets?.[0]) {
      setFromAsset(res.assets[0]);
    }
  };

  const openGallery = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toastWarning("Photo permission needed", "Allow photo library access to pick an image.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 0.5,
      base64: true,
    });
    if (!res.canceled && res.assets?.[0]) {
      setFromAsset(res.assets[0]);
    }
  };

  const submit = async () => {
    if (inFlightRef.current) return;
    const cleanDesc = description.trim();
    if (!cleanDesc) {
      setError("Please describe the issue.");
      return;
    }
    if (photo && !photo.base64) {
      const msg = "Photo could not be read from camera. Please retake or remove it.";
      setError(msg);
      toastError("Photo error", msg);
      return;
    }
    const cleanTitle = title.trim() || cleanDesc.split("\n")[0].slice(0, 80);
    inFlightRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const created = await api.post<Complaint>("/complaints", {
        title: cleanTitle,
        description: cleanDesc,
        category,
        priority,
        location: location.trim() || null,
        photo_base64: photo?.base64 ?? null,
        photo_filename: photo?.name ?? null,
      });
      onSaved();
      toastSuccess("Complaint Submitted", `${created?.ticket_number ? `Ticket ${created.ticket_number} has been raised` : "Your complaint has been raised"}${created?.photo_url ? " with photo attached." : "."}`);
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "Could not submit complaint.";
      setError(msg);
      toastError("Submission failed", msg);
    } finally {
      inFlightRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Lodge Complaint</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 470 }} showsVerticalScrollIndicator={false}>
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {/* Camera & Photo Capture */}
            <Text style={styles.inputLabel}>Photo of the issue</Text>
            {photo ? (
              <View style={styles.photoPreviewWrap}>
                <Image source={{ uri: photo.uri }} style={styles.photoPreview} resizeMode="cover" />
                <Pressable style={styles.photoRemoveBtn} onPress={() => setPhoto(null)}>
                  <Ionicons name="close" size={16} color="#FFFFFF" />
                </Pressable>
                <View style={styles.photoReadyBadge}>
                  <Ionicons
                    name={photo.base64 ? "checkmark-circle" : "warning"}
                    size={13}
                    color="#FFFFFF"
                  />
                  <Text style={styles.photoReadyText}>
                    {photo.base64 ? "Photo ready" : "Retake photo"}
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.photoBtnRow}>
                <Pressable style={styles.cameraBtn} onPress={() => void openCamera()}>
                  <Ionicons name="camera" size={22} color={theme.primary} />
                  <Text style={styles.cameraBtnText}>Take Photo</Text>
                </Pressable>
                <Pressable style={styles.galleryBtn} onPress={() => void openGallery()}>
                  <Ionicons name="images-outline" size={20} color={theme.text} />
                  <Text style={styles.galleryBtnText}>Gallery</Text>
                </Pressable>
              </View>
            )}

            <Text style={styles.inputLabel}>Issue description *</Text>
            <TextInput
              style={[styles.textInput, { height: 96, textAlignVertical: "top", paddingTop: 10 }]}
              multiline
              value={description}
              onChangeText={setDescription}
              placeholder="Describe the issue clearly (e.g. pipe leaking under kitchen sink since morning)…"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.inputLabel}>Short title (optional)</Text>
            <TextInput
              style={styles.textInput}
              value={title}
              onChangeText={setTitle}
              placeholder="Defaults to your description"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.inputLabel}>Category</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {CATEGORIES.map((c) => (
                <Pressable
                  key={c}
                  style={[styles.chip, category === c && styles.chipSelected]}
                  onPress={() => setCategory(c)}
                >
                  <Text style={[styles.chipText, category === c && styles.chipTextSelected]}>
                    {c.replaceAll("_", " ")}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <Text style={styles.inputLabel}>Priority</Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {PRIORITIES.map((p) => (
                <Pressable
                  key={p}
                  style={[styles.chip, priority === p && styles.chipSelected]}
                  onPress={() => setPriority(p)}
                >
                  <Text style={[styles.chipText, priority === p && styles.chipTextSelected]}>
                    {p}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.inputLabel}>Room / Spot (optional)</Text>
            <TextInput
              style={styles.textInput}
              value={location}
              onChangeText={setLocation}
              placeholder="Kitchen, bathroom, balcony…"
              placeholderTextColor={theme.textMuted}
            />
          </ScrollView>

          <View style={styles.modalFooter}>
            <Pressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[styles.submitBtn, saving && { opacity: 0.65 }]}
              disabled={saving}
              onPress={() => void submit()}
            >
              {saving ? (
                <ActivityIndicator color={theme.primaryForeground} size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Submit</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function ComplaintDetailModal({
  complaint,
  canAssign = false,
  onClose,
  onChanged,
}: {
  complaint: Complaint | null;
  canAssign?: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [detail, setDetail] = useState<ComplaintDetail | null>(null);
  const [staff, setStaff] = useState<{ id: string; full_name: string; roles: string[] }[]>([]);
  const [loading, setLoading] = useState(false);
  const [comment, setComment] = useState("");
  const [workNote, setWorkNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [fullPhotoOpen, setFullPhotoOpen] = useState(false);

  const loadDetail = useCallback(async (id: string) => {
    setLoading(true);
    try {
      const res = await api.get<ComplaintDetail>(`/complaints/${id}`);
      setDetail(res);
    } catch {
      /* fall back to summary item */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!complaint) {
      setDetail(null);
      setComment("");
      setWorkNote("");
      setFullPhotoOpen(false);
      return;
    }
    setComment("");
    setWorkNote("");
    void loadDetail(complaint.id);
  }, [complaint, loadDetail]);

  useEffect(() => {
    if (!complaint || !canAssign) return;
    api
      .get<{ items: { id: string; full_name: string; roles: string[] }[] }>(
        "/maintenance/staff",
        { limit: 100 },
      )
      .then((res) => setStaff(res.items ?? []))
      .catch(() => undefined);
  }, [complaint, canAssign]);

  const assignTo = async (userId: string | null) => {
    if (!complaint) return;
    setBusy(true);
    try {
      await api.post(`/complaints/${complaint.id}/assignment`, { assigned_to: userId });
      await loadDetail(complaint.id);
      onChanged();
    } catch (e) {
      toastError("Error", e instanceof ApiError ? e.message : "Could not update assignment.");
    } finally {
      setBusy(false);
    }
  };

  if (!complaint) return null;

  const data = detail ?? complaint;
  const photoUri = resolveMediaUrl(data.photo_url);
  const transitions = detail?.allowed_transitions ?? [];
  const comments = detail?.comments ?? [];

  const transition = async (nextStatus: string) => {
    const needsNote = nextStatus === "RESOLVED" || nextStatus === "REJECTED";
    if (needsNote && !comment.trim()) {
      toastWarning("Note required", "Add a brief note describing what was done first.");
      return;
    }
    setBusy(true);
    try {
      await api.post(`/complaints/${complaint.id}/transition`, {
        status: nextStatus,
        note: comment.trim() || undefined,
      });
      setComment("");
      await loadDetail(complaint.id);
      onChanged();
    } catch (e) {
      toastError("Could not update", e instanceof ApiError ? e.message : "Invalid transition.");
    } finally {
      setBusy(false);
    }
  };

  const runWorkAction = async (action: "START" | "COMPLETE") => {
    setBusy(true);
    try {
      const res = await api.post<Complaint>(`/complaints/${complaint.id}/work`, {
        action,
        note: workNote.trim() || undefined,
      });
      setWorkNote("");
      await loadDetail(complaint.id);
      onChanged();
      toastSuccess(action === "START" ? "Work Started" : "Sent for Approval", action === "START"
          ? "Work is in progress. Status stays PENDING until Maintenance Admin approves."
          : "Work completed and sent to Maintenance Admin for review. Ticket stays PENDING until approved.");
      void res;
    } catch (e) {
      toastError("Error", e instanceof ApiError ? e.message : "Could not update work status.");
    } finally {
      setBusy(false);
    }
  };

  const runWorkReview = async (decision: "APPROVE" | "REJECT") => {
    setBusy(true);
    try {
      await api.post(`/complaints/${complaint.id}/review`, {
        decision,
        note: workNote.trim() || undefined,
      });
      setWorkNote("");
      await loadDetail(complaint.id);
      onChanged();
      if (decision === "APPROVE") {
        toastSuccess(
          "Complaint Resolved",
          "Approved and closed. This ticket now shows as RESOLVED everywhere.",
        );
      } else {
        toastWarning("Sent Back to Staff", "Returned to maintenance staff for further work.");
      }
    } catch (e) {
      toastError("Error", e instanceof ApiError ? e.message : "Could not review work.");
    } finally {
      setBusy(false);
    }
  };

  const addComment = async () => {
    if (!comment.trim()) return;
    setBusy(true);
    try {
      await api.post(`/complaints/${complaint.id}/comments`, { body: comment.trim() });
      setComment("");
      await loadDetail(complaint.id);
      onChanged();
    } catch (e) {
      toastError("Error", e instanceof ApiError ? e.message : "Could not add comment.");
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = () => {
    showConfirm({
      title: "Delete photo?",
      message: "Remove this photo from the server and complaint.",
      confirmText: "Delete",
      destructive: true,
      onConfirm: () => {
        void (async () => {
          setBusy(true);
          try {
            await api.delete(`/complaints/${complaint.id}/photo`);
            await loadDetail(complaint.id);
            onChanged();
          } catch (e) {
            toastError("Error", e instanceof ApiError ? e.message : "Could not delete photo.");
          } finally {
            setBusy(false);
          }
        })();
      },
    });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.ticketLabel}>{data.ticket_number}</Text>
              <Text style={styles.modalTitle} numberOfLines={2}>
                {data.title}
              </Text>
            </View>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 490 }} showsVerticalScrollIndicator={false}>
            {/* Structured Ticket Info (Flat / Floor / Building / Raised by) */}
            <View style={styles.placeBox}>
              <Ionicons name="location-outline" size={18} color={theme.primary} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.placeText}>{formatComplaintPlace(data)}</Text>
                <Text style={styles.placeSub}>
                  Raised by: {data.raised_by_name || "—"}
                </Text>
                <Text style={styles.placeSub}>
                  {data.category.replaceAll("_", " ")} · {data.priority} ·{" "}
                  {displayComplaintStatusLabel(data)}
                  {data.status !== "RESOLVED" &&
                  data.status !== "CLOSED" &&
                  data.work_status === "PENDING_APPROVAL"
                    ? " (Pending Admin Approval)"
                    : data.status !== "RESOLVED" &&
                        data.status !== "CLOSED" &&
                        data.work_status === "IN_PROGRESS"
                      ? " (Work Started)"
                      : ""}
                  {data.location ? ` · ${data.location}` : ""}
                </Text>
              </View>
            </View>

            {/* Attached Photo */}
            {photoUri ? (
              <View style={styles.detailPhotoWrap}>
                <Pressable onPress={() => setFullPhotoOpen(true)}>
                  <Image source={{ uri: photoUri }} style={styles.detailPhoto} resizeMode="cover" />
                  <View style={styles.zoomHint}>
                    <Ionicons name="expand-outline" size={13} color="#FFFFFF" />
                    <Text style={styles.zoomHintText}>Tap to view full photo</Text>
                  </View>
                </Pressable>
                <Pressable
                  style={styles.deletePhotoBtn}
                  disabled={busy}
                  onPress={removePhoto}
                >
                  <Ionicons name="trash-outline" size={14} color="#FFFFFF" />
                </Pressable>
              </View>
            ) : null}

            {/* Description */}
            <Text style={styles.sectionHeading}>Issue Description</Text>
            <Text style={styles.descText}>{data.description || "No description provided."}</Text>

            {data.raised_by_name ? (
              <Text style={styles.raisedBy}>Raised by: {data.raised_by_name}</Text>
            ) : null}

            {/* Two-step Maintenance Approval Workflow */}
            {detail?.can_start_work ||
            detail?.can_complete_work ||
            detail?.can_review_work ||
            (data.status !== "RESOLVED" &&
              data.status !== "CLOSED" &&
              data.work_status === "PENDING_APPROVAL") ? (
              <View style={styles.workflowBox}>
                <Text style={styles.sectionHeading}>Maintenance Workflow</Text>
                {data.work_status === "PENDING_APPROVAL" && (
                  <View style={styles.approvalBanner}>
                    <Text style={styles.approvalBannerText}>
                      Work completed by staff — awaiting Maintenance Admin approval.
                      Ticket remains PENDING until approved and closed.
                    </Text>
                    {data.work_notes ? (
                      <Text style={styles.approvalNote}>Staff note: {data.work_notes}</Text>
                    ) : null}
                  </View>
                )}

                {detail?.can_start_work ||
                detail?.can_complete_work ||
                detail?.can_review_work ? (
                  <>
                    <TextInput
                      style={[
                        styles.textInput,
                        { height: 64, textAlignVertical: "top", paddingTop: 8, marginTop: 6 },
                      ]}
                      multiline
                      value={workNote}
                      onChangeText={setWorkNote}
                      placeholder={
                        detail?.can_review_work
                          ? "Optional review note…"
                          : detail?.can_complete_work
                            ? "Describe work completed (for admin review)…"
                            : "Optional note when starting work…"
                      }
                      placeholderTextColor={theme.textMuted}
                    />
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                      {detail?.can_start_work ? (
                        <Pressable
                          style={[styles.chip, styles.chipSelected, busy && { opacity: 0.5 }]}
                          disabled={busy}
                          onPress={() => void runWorkAction("START")}
                        >
                          <Text style={styles.chipTextSelected}>Start Work</Text>
                        </Pressable>
                      ) : null}
                      {detail?.can_complete_work ? (
                        <Pressable
                          style={[styles.chip, styles.chipSelected, busy && { opacity: 0.5 }]}
                          disabled={busy}
                          onPress={() => void runWorkAction("COMPLETE")}
                        >
                          <Text style={styles.chipTextSelected}>Complete Work</Text>
                        </Pressable>
                      ) : null}
                      {detail?.can_review_work ? (
                        <>
                          <Pressable
                            style={[
                              styles.chip,
                              { backgroundColor: theme.success, borderColor: theme.success },
                              busy && { opacity: 0.5 },
                            ]}
                            disabled={busy}
                            onPress={() => void runWorkReview("APPROVE")}
                          >
                            <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                              Approve &amp; Close (Resolved)
                            </Text>
                          </Pressable>
                          <Pressable
                            style={[styles.chip, busy && { opacity: 0.5 }]}
                            disabled={busy}
                            onPress={() => void runWorkReview("REJECT")}
                          >
                            <Text style={styles.chipText}>Send Back</Text>
                          </Pressable>
                        </>
                      ) : null}
                    </View>
                  </>
                ) : null}
              </View>
            ) : null}

            {canAssign ? (
              <View style={{ marginBottom: 10 }}>
                <Text style={styles.sectionHeading}>
                  Assign to Maintenance
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6, paddingVertical: 4 }}
                >
                  <Pressable
                    style={[
                      styles.chip,
                      !detail?.assigned_to && styles.chipSelected,
                    ]}
                    disabled={busy}
                    onPress={() => void assignTo(null)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        !detail?.assigned_to && styles.chipTextSelected,
                      ]}
                    >
                      Unassigned
                    </Text>
                  </Pressable>
                  {staff.map((m) => {
                    const active = detail?.assigned_to === m.id;
                    const shortRole = m.roles.includes("MAINTENANCE_ADMIN") ? "Admin" : "Staff";
                    return (
                      <Pressable
                        key={m.id}
                        style={[styles.chip, active && styles.chipSelected]}
                        disabled={busy}
                        onPress={() => void assignTo(m.id)}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextSelected]}>
                          {m.full_name} ({shortRole})
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {/* Comments & Timeline */}
            <Text style={styles.sectionHeading}>Comments &amp; Updates</Text>
            {loading && comments.length === 0 ? (
              <ActivityIndicator size="small" color={theme.primary} style={{ marginVertical: 10 }} />
            ) : comments.length === 0 ? (
              <Text style={styles.mutedText}>No comments yet.</Text>
            ) : (
              <View style={{ gap: 8, marginBottom: 8 }}>
                {comments.map((cm) => (
                  <View key={cm.id} style={styles.commentCard}>
                    <Text style={styles.commentBody}>{cm.body}</Text>
                    <Text style={styles.commentMeta}>
                      {cm.author_name}
                      {cm.is_internal ? " · Staff only" : ""}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <Text style={styles.inputLabel}>Add comment / update</Text>
            <TextInput
              style={[styles.textInput, { height: 74, textAlignVertical: "top", paddingTop: 10 }]}
              multiline
              value={comment}
              onChangeText={setComment}
              placeholder="Write a comment or resolution note…"
              placeholderTextColor={theme.textMuted}
            />

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
              <Pressable
                style={[styles.chip, (!comment.trim() || busy) && { opacity: 0.5 }]}
                disabled={busy || !comment.trim()}
                onPress={() => void addComment()}
              >
                <Text style={styles.chipText}>Post comment</Text>
              </Pressable>
              {transitions.map((s) => (
                <Pressable
                  key={s}
                  style={[styles.chip, styles.chipSelected, busy && { opacity: 0.5 }]}
                  disabled={busy}
                  onPress={() => void transition(s)}
                >
                  <Text style={styles.chipTextSelected}>{s.replaceAll("_", " ")}</Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>

      {fullPhotoOpen && photoUri ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setFullPhotoOpen(false)}>
          <Pressable style={styles.fullBackdrop} onPress={() => setFullPhotoOpen(false)}>
            <Image source={{ uri: photoUri }} style={styles.fullImg} resizeMode="contain" />
            <Pressable style={styles.fullClose} onPress={() => setFullPhotoOpen(false)}>
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </Modal>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalSheet: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
      paddingBottom: 28,
      maxHeight: "90%",
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      gap: 10,
      marginBottom: 10,
    },
    ticketLabel: { fontSize: 11, fontWeight: "700", color: theme.primary },
    modalTitle: { fontSize: 18, fontWeight: "700", color: theme.text },
    inputLabel: { fontSize: 12, fontWeight: "600", color: theme.text, marginTop: 12, marginBottom: 5 },
    textInput: {
      height: 44,
      borderRadius: Math.max(8, theme.radius - 2),
      borderWidth: 1,
      borderColor: theme.border,
      paddingHorizontal: 12,
      fontSize: 14,
      color: theme.text,
      backgroundColor: theme.surfaceAlt,
    },
    photoBtnRow: { flexDirection: "row", gap: 10 },
    cameraBtn: {
      flex: 1.5,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      height: 56,
      borderRadius: 12,
      borderWidth: 1.5,
      borderStyle: "dashed",
      borderColor: theme.primary,
      backgroundColor: theme.primarySubtle,
    },
    cameraBtnText: { fontSize: 14, fontWeight: "700", color: theme.primary },
    galleryBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      height: 56,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surfaceAlt,
    },
    galleryBtnText: { fontSize: 13, fontWeight: "600", color: theme.text },
    photoPreviewWrap: {
      borderRadius: 12,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: theme.border,
    },
    photoPreview: { width: "100%", height: 180 },
    photoRemoveBtn: {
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
    photoReadyBadge: {
      position: "absolute",
      left: 8,
      bottom: 8,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: "rgba(22,163,74,0.9)",
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
    },
    photoReadyText: { fontSize: 11, fontWeight: "700", color: "#FFFFFF" },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surfaceAlt,
    },
    chipSelected: { backgroundColor: theme.primary, borderColor: theme.primary },
    chipText: { fontSize: 12, fontWeight: "600", color: theme.textMuted },
    chipTextSelected: { color: theme.primaryForeground },
    errorBox: {
      backgroundColor: theme.dangerSubtle,
      borderRadius: Math.max(6, theme.radius - 4),
      padding: 10,
      marginBottom: 8,
    },
    errorText: { fontSize: 12, color: theme.danger },
    modalFooter: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 14 },
    cancelBtn: {
      paddingHorizontal: 16,
      height: 42,
      borderRadius: Math.max(8, theme.radius - 4),
      borderWidth: 1,
      borderColor: theme.border,
      alignItems: "center",
      justifyContent: "center",
    },
    cancelBtnText: { color: theme.text, fontSize: 13, fontWeight: "600" },
    submitBtn: {
      paddingHorizontal: 20,
      height: 42,
      borderRadius: Math.max(8, theme.radius - 4),
      backgroundColor: theme.primary,
      alignItems: "center",
      justifyContent: "center",
      minWidth: 100,
    },
    submitBtnText: { color: theme.primaryForeground, fontSize: 13, fontWeight: "700" },
    placeBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: theme.primarySubtle,
      borderRadius: 10,
      padding: 10,
      marginBottom: 12,
    },
    placeText: { fontSize: 13, fontWeight: "700", color: theme.primary },
    placeSub: { fontSize: 11, color: theme.textMuted, marginTop: 2 },
    detailPhotoWrap: {
      borderRadius: 12,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: theme.border,
      marginBottom: 12,
    },
    detailPhoto: { width: "100%", height: 210 },
    zoomHint: {
      position: "absolute",
      right: 8,
      bottom: 8,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: "rgba(0,0,0,0.6)",
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
    },
    zoomHintText: { fontSize: 10, fontWeight: "600", color: "#FFFFFF" },
    deletePhotoBtn: {
      position: "absolute",
      top: 8,
      right: 8,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: "rgba(220,38,38,0.85)",
      alignItems: "center",
      justifyContent: "center",
    },
    sectionHeading: {
      fontSize: 12,
      fontWeight: "700",
      color: theme.textMuted,
      textTransform: "uppercase",
      letterSpacing: 0.4,
      marginTop: 6,
      marginBottom: 4,
    },
    descText: { fontSize: 14, color: theme.text, lineHeight: 20, marginBottom: 6 },
    raisedBy: { fontSize: 11, color: theme.textMuted, marginBottom: 10 },
    workflowBox: {
      backgroundColor: theme.surfaceAlt,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: theme.border,
      padding: 12,
      marginBottom: 12,
    },
    approvalBanner: {
      backgroundColor: theme.warningSubtle,
      borderRadius: 8,
      padding: 9,
      marginBottom: 4,
    },
    approvalBannerText: { fontSize: 12, fontWeight: "600", color: theme.warning, lineHeight: 17 },
    approvalNote: { fontSize: 12, color: theme.text, marginTop: 4 },
    mutedText: { fontSize: 12, color: theme.textMuted, marginBottom: 8 },
    commentCard: {
      backgroundColor: theme.surfaceAlt,
      borderRadius: 8,
      padding: 10,
      borderWidth: 1,
      borderColor: theme.border,
    },
    commentBody: { fontSize: 13, color: theme.text, lineHeight: 18 },
    commentMeta: { fontSize: 11, color: theme.textMuted, marginTop: 3 },
    fullBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.92)",
      alignItems: "center",
      justifyContent: "center",
      padding: 16,
    },
    fullImg: { width: "100%", height: "80%" },
    fullClose: {
      position: "absolute",
      top: 48,
      right: 20,
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: "rgba(255,255,255,0.2)",
      alignItems: "center",
      justifyContent: "center",
    },
  });
