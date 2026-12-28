import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  ComplaintDetailModal,
  displayComplaintStatusLabel,
  formatComplaintPlace,
} from "../components/ComplaintModals";
import { toastError } from "../services/toast";
import { ApiError, api, resolveMediaUrl } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { Complaint, Page, Principal, WorkSummary, WorkTask } from "../types";

const STATUS_FILTERS = ["", "PENDING", "IN_PROGRESS", "COMPLETED", "VERIFIED", "CANCELLED"];
const PAGE_SIZE = 20;

const TaskCard = memo(function TaskCard({
  task,
  canManage,
  onProgress,
  theme,
  styles,
}: {
  task: WorkTask;
  canManage: boolean;
  onProgress: (t: WorkTask, status: string) => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  const done = task.status === "COMPLETED" || task.status === "VERIFIED";
  const transitions = task.allowed_transitions ?? [];
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{task.title}</Text>
          {task.area ? <Text style={styles.subText}>{task.area}</Text> : null}
        </View>
        <View
          style={[
            styles.badge,
            done ? styles.badgeOk : task.is_overdue ? styles.badgeDanger : styles.badgeWarn,
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              { color: done ? theme.success : task.is_overdue ? theme.danger : theme.warning },
            ]}
          >
            {task.status.replaceAll("_", " ")}
          </Text>
        </View>
      </View>

      {task.description ? (
        <Text style={styles.desc} numberOfLines={2}>
          {task.description}
        </Text>
      ) : null}

      <View style={styles.metaGrid}>
        <Text style={styles.metaPill}>Priority: {task.priority}</Text>
        {task.due_on ? (
          <Text style={[styles.metaPill, task.is_overdue && styles.urgentPill]}>
            Due {task.due_on}
          </Text>
        ) : null}
        {task.assignee_name ? <Text style={styles.metaPill}>👤 {task.assignee_name}</Text> : null}
        {task.vendor_name ? <Text style={styles.metaPill}>🏢 {task.vendor_name}</Text> : null}
      </View>

      {canManage && transitions.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.actionRow}
        >
          {transitions.map((nextStatus) => (
            <Pressable
              key={nextStatus}
              style={[styles.transBtn, nextStatus === "COMPLETED" && styles.transBtnPrimary]}
              onPress={() => onProgress(task, nextStatus)}
            >
              <Text
                style={[
                  styles.transText,
                  nextStatus === "COMPLETED" && { color: theme.primaryForeground },
                ]}
              >
                {nextStatus.replaceAll("_", " ")}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
});

export function WorkScreen({
  department,
  principal,
}: {
  department: "maintenance" | "housekeeping";
  principal: Principal;
}) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const managePerm = department === "maintenance" ? "maintenance.manage" : "housekeeping.manage";
  const canManage =
    principal.is_super_admin ||
    principal.permissions.includes(managePerm) ||
    principal.permissions.includes(`${department}.update`);
  const canSeeComplaints =
    department === "maintenance" &&
    (principal.is_super_admin || principal.permissions.includes("complaint.read"));

  const [section, setSection] = useState<"tasks" | "complaints">("tasks");
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [complaintsLoading, setComplaintsLoading] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);

  const [items, setItems] = useState<WorkTask[]>([]);
  const [summary, setSummary] = useState<WorkSummary | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchText, setSearchText] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const fetchingRef = useRef(false);

  const label = department === "maintenance" ? "Maintenance" : "Housekeeping";

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await api.get<WorkSummary>(`/${department}/summary`));
    } catch {
      /* non-fatal */
    }
  }, [department]);

  const fetchPage = useCallback(
    async (targetPage: number, mode: "reset" | "append" | "refresh") => {
      if (fetchingRef.current) return;
      fetchingRef.current = true;
      if (mode === "reset") setLoading(true);
      if (mode === "append") setLoadingMore(true);
      if (mode === "refresh") setRefreshing(true);
      try {
        const res = await api.get<Page<WorkTask>>(`/${department}/tasks`, {
          page: targetPage,
          limit: PAGE_SIZE,
          q: debouncedQ || undefined,
          status: statusFilter || undefined,
        });
        const next = res.items ?? [];
        setPage(res.page ?? targetPage);
        setTotal(res.total ?? next.length);
        setPages(res.pages ?? Math.max(1, Math.ceil((res.total ?? next.length) / PAGE_SIZE)));
        setItems((prev) => {
          if (mode !== "append") return next;
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...next.filter((x) => !seen.has(x.id))];
        });
        setError(null);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : `Could not load ${label.toLowerCase()} tasks.`);
      } finally {
        fetchingRef.current = false;
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [department, debouncedQ, statusFilter, label],
  );

  useEffect(() => {
    void fetchPage(1, "reset");
  }, [fetchPage]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const loadComplaints = useCallback(async () => {
    if (!canSeeComplaints) return;
    setComplaintsLoading(true);
    try {
      const res = await api.get<Page<Complaint>>("/complaints", {
        page: 1,
        limit: 50,
        q: debouncedQ || undefined,
      });
      setComplaints(res.items ?? []);
    } catch {
      /* non-fatal */
    } finally {
      setComplaintsLoading(false);
    }
  }, [canSeeComplaints, debouncedQ]);

  useEffect(() => {
    if (section === "complaints") void loadComplaints();
  }, [section, loadComplaints]);

  const reloadAll = useCallback(() => {
    void fetchPage(1, "refresh");
    void loadSummary();
    if (canSeeComplaints) void loadComplaints();
  }, [fetchPage, loadSummary, canSeeComplaints, loadComplaints]);

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || refreshing || page >= pages) return;
    void fetchPage(page + 1, "append");
  }, [fetchPage, loading, loadingMore, refreshing, page, pages]);

  const handleProgress = useCallback(
    async (task: WorkTask, nextStatus: string) => {
      try {
        await api.post(`/${department}/tasks/${task.id}/progress`, { status: nextStatus });
        reloadAll();
      } catch (e) {
        toastError("Error", e instanceof ApiError ? e.message : "Could not update task.");
      }
    },
    [department, reloadAll],
  );

  const handleGenerate = useCallback(async () => {
    try {
      await api.post(`/${department}/schedules/generate`, {});
      reloadAll();
    } catch (e) {
      toastError("Error", e instanceof ApiError ? e.message : "Could not generate tasks.");
    }
  }, [department, reloadAll]);

  const renderItem = useCallback(
    ({ item }: { item: WorkTask }) => (
      <TaskCard
        task={item}
        canManage={canManage}
        onProgress={handleProgress}
        theme={theme}
        styles={styles}
      />
    ),
    [canManage, handleProgress, theme, styles],
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.headerWrap}>
        {summary ? (
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Pending</Text>
              <Text style={styles.statValue}>{summary.pending}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Overdue</Text>
              <Text style={[styles.statValue, { color: theme.danger }]}>{summary.overdue}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Schedules</Text>
              <Text style={[styles.statValue, { color: theme.primary }]}>
                {summary.active_schedules}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={theme.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder={`Search ${label.toLowerCase()} title, area or vendor…`}
            placeholderTextColor={theme.textMuted}
            value={searchText}
            onChangeText={setSearchText}
          />
          {searchText ? (
            <Pressable onPress={() => setSearchText("")}>
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {STATUS_FILTERS.map((st) => {
            const active = statusFilter === st;
            return (
              <Pressable
                key={st || "ALL"}
                style={[styles.chip, active && styles.chipSelected]}
                onPress={() => setStatusFilter(st)}
              >
                <Text style={[styles.chipText, active && styles.chipTextSelected]}>
                  {st ? st.replaceAll("_", " ") : "All"}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.metaBar}>
          <Text style={styles.countText}>
            Showing {items.length} of {total}
          </Text>
          {canManage ? (
            <View style={{ flexDirection: "row", gap: 6 }}>
              <Pressable style={styles.secondaryBtn} onPress={() => void handleGenerate()}>
                <Ionicons name="refresh" size={14} color={theme.text} />
                <Text style={styles.secondaryBtnText}>Run schedules</Text>
              </Pressable>
              <Pressable style={styles.primaryBtn} onPress={() => setCreateOpen(true)}>
                <Ionicons name="add" size={16} color={theme.primaryForeground} />
                <Text style={styles.primaryBtnText}>Add task</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}
      </View>
    ),
    [
      summary,
      label,
      searchText,
      statusFilter,
      items.length,
      total,
      canManage,
      handleGenerate,
      error,
      styles,
      theme,
    ],
  );

  return (
    <View style={styles.root}>
      {canSeeComplaints ? (
        <View style={styles.sectionToggleWrap}>
          <Pressable
            style={[styles.sectionTab, section === "tasks" && styles.sectionTabActive]}
            onPress={() => setSection("tasks")}
          >
            <Text
              style={[styles.sectionTabText, section === "tasks" && styles.sectionTabTextActive]}
            >
              Tasks ({total})
            </Text>
          </Pressable>
          <Pressable
            style={[styles.sectionTab, section === "complaints" && styles.sectionTabActive]}
            onPress={() => setSection("complaints")}
          >
            <Text
              style={[
                styles.sectionTabText,
                section === "complaints" && styles.sectionTabTextActive,
              ]}
            >
              Resident Complaints ({complaints.length})
            </Text>
          </Pressable>
        </View>
      ) : null}

      {section === "complaints" && canSeeComplaints ? (
        complaintsLoading && complaints.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={theme.primary} />
          </View>
        ) : (
          <FlatList
            data={complaints}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={complaintsLoading}
                onRefresh={() => void loadComplaints()}
                colors={[theme.primary]}
                tintColor={theme.primary}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="chatbox-ellipses-outline" size={32} color={theme.textMuted} />
                <Text style={styles.emptyTitle}>No complaints raised</Text>
              </View>
            }
            renderItem={({ item }) => {
              const thumbUri = resolveMediaUrl(item.photo_url);
              const done = item.status === "RESOLVED" || item.status === "CLOSED";
              return (
                <Pressable style={styles.card} onPress={() => setSelectedComplaint(item)}>
                  <View style={styles.cardTop}>
                    {thumbUri ? (
                      <Image
                        source={{ uri: thumbUri }}
                        style={styles.complaintThumb}
                        resizeMode="cover"
                      />
                    ) : null}
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 11, fontWeight: "700", color: theme.primary }}>
                        {item.ticket_number} · {formatComplaintPlace(item)}
                      </Text>
                      <Text style={styles.title} numberOfLines={2}>
                        {item.title}
                      </Text>
                      {item.raised_by_name ? (
                        <Text style={styles.subText}>Raised by {item.raised_by_name}</Text>
                      ) : null}
                    </View>
                    <View
                      style={[
                        styles.badge,
                        done
                          ? styles.badgeOk
                          : item.is_overdue
                            ? styles.badgeDanger
                            : styles.badgeWarn,
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          {
                            color: done
                              ? theme.success
                              : item.is_overdue
                                ? theme.danger
                                : theme.warning,
                          },
                        ]}
                      >
                        {displayComplaintStatusLabel(item)}
                      </Text>
                    </View>
                  </View>
                  {item.description ? (
                    <Text style={styles.desc} numberOfLines={3}>
                      {item.description}
                    </Text>
                  ) : null}
                  <View style={styles.metaGrid}>
                    <Text style={styles.metaPill}>{item.category.replaceAll("_", " ")}</Text>
                    <Text
                      style={[styles.metaPill, item.priority === "URGENT" && styles.urgentPill]}
                    >
                      {item.priority}
                    </Text>
                    {item.raised_by_name ? (
                      <Text style={styles.metaPill}>By {item.raised_by_name}</Text>
                    ) : null}
                    {item.status !== "RESOLVED" &&
                    item.status !== "CLOSED" &&
                    item.work_status === "PENDING_APPROVAL" ? (
                      <Text style={[styles.metaPill, { backgroundColor: theme.infoSubtle, color: theme.info, fontWeight: "700" }]}>
                        Pending Admin Approval
                      </Text>
                    ) : item.status !== "RESOLVED" &&
                      item.status !== "CLOSED" &&
                      item.work_status === "IN_PROGRESS" ? (
                      <Text style={[styles.metaPill, { backgroundColor: theme.infoSubtle, color: theme.info, fontWeight: "700" }]}>
                        Work Started
                      </Text>
                    ) : null}
                    {(item.comment_count ?? 0) > 0 ? (
                      <Text style={styles.metaPill}>💬 {item.comment_count}</Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            }}
          />
        )
      ) : loading && items.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={listHeader}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footer}>
                <ActivityIndicator size="small" color={theme.primary} />
                <Text style={styles.footerText}>Loading more…</Text>
              </View>
            ) : items.length > 0 && page >= pages ? (
              <View style={styles.footer}>
                <Text style={styles.footerText}>End of list ({total} total)</Text>
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons
                name={department === "maintenance" ? "construct-outline" : "sparkles-outline"}
                size={32}
                color={theme.textMuted}
              />
              <Text style={styles.emptyTitle}>No {label.toLowerCase()} tasks</Text>
            </View>
          }
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={reloadAll}
              colors={[theme.primary]}
              tintColor={theme.primary}
            />
          }
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          updateCellsBatchingPeriod={50}
          windowSize={5}
          removeClippedSubviews
        />
      )}

      {canManage ? (
        <CreateTaskModal
          visible={createOpen}
          department={department}
          onClose={() => setCreateOpen(false)}
          onSaved={() => {
            setCreateOpen(false);
            reloadAll();
          }}
          theme={theme}
          styles={styles}
        />
      ) : null}
      <ComplaintDetailModal
        complaint={selectedComplaint}
        canAssign={
          principal.is_super_admin || principal.permissions.includes("complaint.manage")
        }
        onClose={() => setSelectedComplaint(null)}
        onChanged={() => void loadComplaints()}
      />
    </View>
  );
}

function CreateTaskModal({
  visible,
  department,
  onClose,
  onSaved,
  theme,
  styles,
}: {
  visible: boolean;
  department: "maintenance" | "housekeeping";
  onClose: () => void;
  onSaved: () => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  const [title, setTitle] = useState("");
  const [area, setArea] = useState("");
  const [description, setDescription] = useState("");
  const [dueOn, setDueOn] = useState(new Date().toISOString().slice(0, 10));
  const [assignedTo, setAssignedTo] = useState<string | null>(null);
  const [staff, setStaff] = useState<{ id: string; full_name: string; roles: string[] }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setTitle("");
    setArea("");
    setDescription("");
    setDueOn(new Date().toISOString().slice(0, 10));
    setAssignedTo(null);
    setError(null);
    if (department === "maintenance") {
      api
        .get<{ items: { id: string; full_name: string; roles: string[] }[] }>(
          "/maintenance/staff",
          { limit: 100 },
        )
        .then((res) => setStaff(res.items ?? []))
        .catch(() => undefined);
    } else {
      setStaff([]);
    }
  }, [visible, department]);

  const save = async () => {
    if (!title.trim()) {
      setError("Enter a task title.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.post(`/${department}/tasks`, {
        title: title.trim(),
        area: area.trim() || null,
        description: description.trim() || null,
        due_on: dueOn.trim() || new Date().toISOString().slice(0, 10),
        priority: "MEDIUM",
        assigned_to: assignedTo,
      });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not create task.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>New {department} task</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </Pressable>
          </View>
          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
          <Text style={styles.inputLabel}>Title *</Text>
          <TextInput
            style={styles.textInput}
            value={title}
            onChangeText={setTitle}
            placeholder="Clean terrace tank"
            placeholderTextColor={theme.textMuted}
          />
          <Text style={styles.inputLabel}>Area</Text>
          <TextInput
            style={styles.textInput}
            value={area}
            onChangeText={setArea}
            placeholder="Terrace / Lobby"
            placeholderTextColor={theme.textMuted}
          />
          <Text style={styles.inputLabel}>Due date (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.textInput}
            value={dueOn}
            onChangeText={setDueOn}
            placeholder="2026-12-30"
            placeholderTextColor={theme.textMuted}
          />
          {department === "maintenance" && staff.length > 0 ? (
            <>
              <Text style={styles.inputLabel}>Assign to Maintenance</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6, paddingVertical: 4 }}
              >
                <Pressable
                  style={[styles.chip, !assignedTo && styles.chipSelected]}
                  onPress={() => setAssignedTo(null)}
                >
                  <Text style={[styles.chipText, !assignedTo && styles.chipTextSelected]}>
                    Unassigned
                  </Text>
                </Pressable>
                {staff.map((m) => {
                  const active = assignedTo === m.id;
                  const shortRole = m.roles.includes("MAINTENANCE_ADMIN") ? "Admin" : "Staff";
                  return (
                    <Pressable
                      key={m.id}
                      style={[styles.chip, active && styles.chipSelected]}
                      onPress={() => setAssignedTo(m.id)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextSelected]}>
                        {m.full_name} ({shortRole})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          ) : null}
          <Text style={styles.inputLabel}>Description</Text>
          <TextInput
            style={[styles.textInput, { height: 72, textAlignVertical: "top", paddingTop: 10 }]}
            multiline
            value={description}
            onChangeText={setDescription}
            placeholder="Optional notes…"
            placeholderTextColor={theme.textMuted}
          />
          <View style={styles.modalFooter}>
            <Pressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable style={styles.submitBtn} disabled={saving} onPress={() => void save()}>
              {saving ? (
                <ActivityIndicator color={theme.primaryForeground} size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Create</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.background },
    sectionToggleWrap: {
      flexDirection: "row",
      gap: 6,
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 2,
    },
    sectionTab: {
      flex: 1,
      alignItems: "center",
      paddingVertical: 9,
      borderRadius: 10,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
    },
    sectionTabActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    sectionTabText: { fontSize: 12, fontWeight: "700", color: theme.textMuted },
    sectionTabTextActive: { color: theme.primaryForeground },
    complaintThumb: { width: 52, height: 52, borderRadius: 8, backgroundColor: theme.surfaceAlt },
    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.background,
    },
    listContent: { padding: 14, paddingBottom: 32 },
    headerWrap: { marginBottom: 10 },
    statsRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
    statCard: {
      flex: 1,
      backgroundColor: theme.surface,
      borderRadius: Math.max(8, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 12,
      alignItems: "center",
    },
    statLabel: { fontSize: 11, color: theme.textMuted },
    statValue: { fontSize: 20, fontWeight: "700", color: theme.text, marginTop: 2 },
    searchBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      height: 42,
      borderRadius: Math.max(8, theme.radius - 2),
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
      paddingHorizontal: 12,
      marginBottom: 10,
    },
    searchInput: { flex: 1, fontSize: 14, color: theme.text },
    filterRow: { gap: 8, paddingBottom: 10 },
    metaBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 4,
    },
    countText: { fontSize: 12, color: theme.textMuted },
    secondaryBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: Math.max(6, theme.radius - 4),
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
    },
    secondaryBtnText: { fontSize: 11, fontWeight: "600", color: theme.text },
    primaryBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: Math.max(6, theme.radius - 4),
      backgroundColor: theme.primary,
    },
    primaryBtnText: { fontSize: 12, fontWeight: "700", color: theme.primaryForeground },
    card: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 10,
    },
    cardTop: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      gap: 8,
    },
    title: { fontSize: 15, fontWeight: "700", color: theme.text },
    subText: { fontSize: 12, color: theme.textMuted, marginTop: 2 },
    desc: { fontSize: 12, color: theme.textMuted, marginTop: 6, lineHeight: 17 },
    badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
    badgeOk: { backgroundColor: theme.successSubtle },
    badgeDanger: { backgroundColor: theme.dangerSubtle },
    badgeWarn: { backgroundColor: theme.warningSubtle },
    badgeText: { fontSize: 10, fontWeight: "700" },
    metaGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
    metaPill: {
      fontSize: 11,
      color: theme.textMuted,
      backgroundColor: theme.surfaceAlt,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      overflow: "hidden",
    },
    urgentPill: { backgroundColor: theme.dangerSubtle, color: theme.danger, fontWeight: "700" },
    actionRow: {
      gap: 8,
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: theme.border,
    },
    transBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surfaceAlt,
    },
    transBtnPrimary: { backgroundColor: theme.primary, borderColor: theme.primary },
    transText: { fontSize: 11, fontWeight: "700", color: theme.text },
    footer: {
      paddingVertical: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    footerText: { fontSize: 12, color: theme.textMuted },
    emptyBox: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: theme.border,
      padding: 32,
      alignItems: "center",
      gap: 6,
      marginTop: 12,
    },
    emptyTitle: { fontSize: 15, fontWeight: "700", color: theme.text },
    errorBox: {
      backgroundColor: theme.dangerSubtle,
      borderRadius: Math.max(6, theme.radius - 4),
      padding: 10,
      marginBottom: 10,
    },
    errorText: { fontSize: 12, color: theme.danger },
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalSheet: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
      maxHeight: "88%",
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
    },
    modalTitle: { fontSize: 18, fontWeight: "700", color: theme.text },
    inputLabel: { fontSize: 12, fontWeight: "600", color: theme.text, marginTop: 10, marginBottom: 5 },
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
    modalFooter: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 16 },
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
      paddingHorizontal: 18,
      height: 42,
      borderRadius: Math.max(8, theme.radius - 4),
      backgroundColor: theme.primary,
      alignItems: "center",
      justifyContent: "center",
      minWidth: 90,
    },
    submitBtnText: { color: theme.primaryForeground, fontSize: 13, fontWeight: "700" },
  });
