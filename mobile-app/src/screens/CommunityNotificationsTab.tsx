import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { GLASS_TAB_BAR_CLEARANCE } from "../components/GlassTabBar";
import { toastError } from "../services/toast";
import { ApiError, api } from "../services/api";

const THEME = {
  bg: "#F5F3FF",
  surface: "#FFFFFF",
  primary: "#4F46E5",
  primarySubtle: "#EEF2FF",
  text: "#1E1B4B",
  textMuted: "#6B7280",
  border: "#E0E7FF",
};

interface SocialNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  ref_id: string | null;
  is_read: boolean;
  created_at: string;
}

function timeAgo(iso: string): string {
  const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diff < 60) return "Just now";
  const m = Math.floor(diff / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function CommunityNotificationsTab({
  onOpenEvents,
}: {
  onOpenEvents?: () => void;
}) {
  const [items, setItems] = useState<SocialNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get<{ items: SocialNotification[]; unread_count: number }>(
        "/social/notifications",
      );
      setItems(res.items);
      setUnreadCount(res.unread_count);
    } catch (e) {
      toastError("Could not load notifications", e instanceof ApiError ? e.message : "Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePress = async (n: SocialNotification) => {
    if (!n.is_read) {
      try {
        await api.post(`/social/notifications/${n.id}/read`);
        setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        /* ignore */
      }
    }
    if (n.kind === "EVENT_INVITE" && onOpenEvents) {
      onOpenEvents();
    }
  };

  const handleMarkAll = async () => {
    try {
      await api.post("/social/notifications/read-all");
      setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
      setUnreadCount(0);
    } catch {
      /* ignore */
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={THEME.primary} />
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <View style={styles.headerRow}>
        <Text style={styles.headerTitle}>
          Notifications {unreadCount > 0 ? `(${unreadCount} new)` : ""}
        </Text>
        {unreadCount > 0 ? (
          <Pressable onPress={() => void handleMarkAll()}>
            <Text style={styles.markAllText}>Mark all read</Text>
          </Pressable>
        ) : null}
      </View>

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
        {items.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="notifications-outline" size={42} color={THEME.primary} />
            <Text style={styles.emptyTitle}>No notifications yet</Text>
            <Text style={styles.emptyHint}>
              Event invitations and community updates will appear here.
            </Text>
          </View>
        ) : (
          items.map((n) => (
            <Pressable
              key={n.id}
              onPress={() => void handlePress(n)}
              style={[styles.card, !n.is_read && styles.cardUnread]}
            >
              <View style={styles.iconWrap}>
                <Ionicons
                  name={n.kind === "EVENT_INVITE" ? "calendar" : "notifications"}
                  size={20}
                  color={THEME.primary}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{n.title}</Text>
                <Text style={styles.body}>{n.body}</Text>
                <Text style={styles.time}>{timeAgo(n.created_at)}</Text>
              </View>
              {!n.is_read ? <View style={styles.dot} /> : null}
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: THEME.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: THEME.bg },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  headerTitle: { fontSize: 14, fontWeight: "800", color: THEME.text },
  markAllText: { fontSize: 12, fontWeight: "700", color: THEME.primary },
  content: { padding: 14, paddingBottom: GLASS_TAB_BAR_CLEARANCE, gap: 10 },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: THEME.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 14,
  },
  cardUnread: {
    backgroundColor: THEME.primarySubtle,
    borderColor: "#C7D2FE",
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 14, fontWeight: "700", color: THEME.text },
  body: { fontSize: 13, color: THEME.text, marginTop: 2, lineHeight: 18 },
  time: { fontSize: 11, color: THEME.textMuted, marginTop: 4 },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: THEME.primary,
    marginTop: 6,
  },
  empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: "700", color: THEME.text },
  emptyHint: { fontSize: 13, color: THEME.textMuted, textAlign: "center", maxWidth: 260 },
});
