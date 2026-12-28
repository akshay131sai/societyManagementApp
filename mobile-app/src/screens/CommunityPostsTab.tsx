import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { toastError, toastSuccess, toastWarning } from "../services/toast";
import { Avatar } from "../components/Avatar";
import { GLASS_TAB_BAR_CLEARANCE } from "../components/GlassTabBar";
import { ApiError, api, apiUpload, resolveMediaUrl } from "../services/api";
import type { MeResponse } from "../types";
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

interface PostItem {
  id: string;
  author_id: string;
  author_name: string;
  author_avatar_url?: string | null;
  caption: string;
  media_type: "NONE" | "IMAGE" | "VIDEO";
  media_url: string | null;
  visibility: "PUBLIC" | "FRIENDS" | "GROUP";
  likes_count: number;
  dislikes_count: number;
  comments_count: number;
  my_reaction: "LIKE" | "DISLIKE" | null;
  can_delete: boolean;
  created_at: string;
}

interface CommentItem {
  id: string;
  author_id: string;
  author_name: string;
  author_avatar_url?: string | null;
  body: string;
  can_delete: boolean;
  created_at: string;
}

type PostScope = "all" | "public" | "friends" | "mine";

function timeAgo(iso: string): string {
  const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diff < 60) return "Just now";
  const m = Math.floor(diff / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function CommunityPostsTab({ me }: { me: MeResponse }) {
  const [scope, setScope] = useState<PostScope>("all");
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Composer modal
  const [composeOpen, setComposeOpen] = useState(false);
  const [caption, setCaption] = useState("");
  const [visibility, setVisibility] = useState<"PUBLIC" | "FRIENDS">("PUBLIC");
  const [compressMedia, setCompressMedia] = useState(true);
  const [picked, setPicked] = useState<{
    uri: string;
    name: string;
    mime: string;
    type: "image" | "video";
    fileSize?: number;
  } | null>(null);
  const [publishing, setPublishing] = useState(false);

  // Comments modal
  const [commentPost, setCommentPost] = useState<PostItem | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentDraft, setCommentDraft] = useState("");
  const [sendingComment, setSendingComment] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await api.get<PostItem[]>("/social/posts", { scope });
        setPosts(res);
      } catch (e) {
        toastError("Could not load posts", e instanceof ApiError ? e.message : "Please try again.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [scope],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const pickMedia = async (kind: "image" | "video") => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toastWarning("Permission required", "Allow media library access to upload photos or videos.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: kind === "video" ? ["videos"] : ["images"],
      quality: compressMedia ? 0.55 : 1,
      videoExportPreset: compressMedia
        ? ImagePicker.VideoExportPreset.MediumQuality
        : ImagePicker.VideoExportPreset.HighestQuality,
    });
    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    const defaultExt = kind === "video" ? "mp4" : "jpg";
    const rawName = asset.fileName || `post.${defaultExt}`;
    const ext = rawName.split(".").pop()?.toLowerCase() || defaultExt;
    const mime =
      asset.mimeType || (kind === "video" ? "video/mp4" : `image/${ext === "jpg" ? "jpeg" : ext}`);

    setPicked({
      uri: asset.uri,
      name: `post.${ext}`,
      mime,
      type: kind,
      fileSize: asset.fileSize,
    });
  };

  const handlePublish = async () => {
    if (!caption.trim() && !picked) {
      toastWarning("Empty post", "Write something or attach a photo/video.");
      return;
    }
    setPublishing(true);
    try {
      let mediaType: "NONE" | "IMAGE" | "VIDEO" = "NONE";
      let mediaUrl: string | null = null;
      let compressionNote = "";

      if (picked) {
        const form = new FormData();
        form.append("file", {
          uri: picked.uri,
          name: picked.name,
          type: picked.mime,
        } as unknown as Blob);
        form.append("compress", compressMedia ? "true" : "false");

        const uploaded = await apiUpload<{
          media_url: string;
          media_type: "IMAGE" | "VIDEO";
          original_size: number;
          stored_size: number;
          compressed: boolean;
        }>("/social/media", form);
        mediaUrl = uploaded.media_url;
        mediaType = uploaded.media_type;
        if (uploaded.compressed) {
          compressionNote = `\nCompressed: ${formatBytes(uploaded.original_size)} → ${formatBytes(uploaded.stored_size)}`;
        }
      }

      await api.post("/social/posts", {
        caption: caption.trim(),
        media_type: mediaType,
        media_url: mediaUrl,
        visibility,
      });

      setComposeOpen(false);
      setCaption("");
      setPicked(null);
      setVisibility("PUBLIC");
      await load(true);
      toastSuccess("Published!", `Your post is now live.${compressionNote}`);
    } catch (e) {
      toastError("Publish failed", e instanceof ApiError ? e.message : "Please try again.");
    } finally {
      setPublishing(false);
    }
  };

  const handleReact = async (post: PostItem, reaction: "LIKE" | "DISLIKE") => {
    try {
      const res = await api.post<{
        my_reaction: "LIKE" | "DISLIKE" | null;
        likes_count: number;
        dislikes_count: number;
      }>(`/social/posts/${post.id}/react`, { reaction });
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? {
                ...p,
                my_reaction: res.my_reaction,
                likes_count: res.likes_count,
                dislikes_count: res.dislikes_count,
              }
            : p,
        ),
      );
    } catch {
      /* ignore */
    }
  };

  const handleDeletePost = (post: PostItem) => {
    showConfirm({
      title: "Delete post",
      message: "Remove this post permanently?",
      confirmText: "Delete",
      destructive: true,
      onConfirm: () => {
        void (async () => {
          try {
            await api.delete(`/social/posts/${post.id}`);
            setPosts((prev) => prev.filter((p) => p.id !== post.id));
          } catch (e) {
            toastError("Delete failed", e instanceof ApiError ? e.message : "Try again.");
          }
        })();
      },
    });
  };

  const openComments = async (post: PostItem) => {
    setCommentPost(post);
    setCommentDraft("");
    setComments([]);
    setCommentsLoading(true);
    try {
      const list = await api.get<CommentItem[]>(`/social/posts/${post.id}/comments`);
      setComments(list);
    } catch (e) {
      toastError("Could not load comments", e instanceof ApiError ? e.message : "Try again.");
    } finally {
      setCommentsLoading(false);
    }
  };

  const handleSendComment = async () => {
    if (!commentPost || !commentDraft.trim()) return;
    setSendingComment(true);
    try {
      await api.post(`/social/posts/${commentPost.id}/comments`, {
        body: commentDraft.trim(),
      });
      setCommentDraft("");
      const list = await api.get<CommentItem[]>(`/social/posts/${commentPost.id}/comments`);
      setComments(list);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === commentPost.id ? { ...p, comments_count: list.length } : p,
        ),
      );
    } catch (e) {
      toastError("Comment failed", e instanceof ApiError ? e.message : "Try again.");
    } finally {
      setSendingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!commentPost) return;
    try {
      await api.delete(`/social/posts/${commentPost.id}/comments/${commentId}`);
      const next = comments.filter((c) => c.id !== commentId);
      setComments(next);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === commentPost.id ? { ...p, comments_count: next.length } : p,
        ),
      );
    } catch {
      /* ignore */
    }
  };

  return (
    <View style={styles.flex}>
      {/* Facebook-style "What's on your mind?" composer bar */}
      <View style={styles.composerBar}>
        <Avatar
          name={me.principal.display_name || me.principal.email}
          imageUrl={resolveMediaUrl(me.principal.avatar_url)}
          size={40}
        />
        <Pressable style={styles.composerPill} onPress={() => setComposeOpen(true)}>
          <Text style={styles.composerPlaceholder}>Write a blog or post…</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setComposeOpen(true);
            void pickMedia("image");
          }}
          hitSlop={8}
        >
          <Ionicons name="image-outline" size={24} color={THEME.success} />
        </Pressable>
      </View>

      {/* Filter pills */}
      <View style={styles.scopeBar}>
        {(
          [
            { key: "all", label: "All" },
            { key: "public", label: "Public" },
            { key: "friends", label: "Friends" },
            { key: "mine", label: "My Posts" },
          ] as { key: PostScope; label: string }[]
        ).map((s) => {
          const active = scope === s.key;
          return (
            <Pressable
              key={s.key}
              onPress={() => setScope(s.key)}
              style={[styles.scopeChip, active && styles.scopeChipActive]}
            >
              <Text style={[styles.scopeText, active && styles.scopeTextActive]}>
                {s.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={THEME.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              colors={[THEME.primary]}
              tintColor={THEME.primary}
            />
          }
        >
          {posts.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="newspaper-outline" size={40} color={THEME.primary} />
              <Text style={styles.emptyTitle}>No posts yet</Text>
              <Text style={styles.emptyHint}>
                Tap &ldquo;Write a blog or post…&rdquo; to share with everyone or your friend circle.
              </Text>
            </View>
          ) : (
            posts.map((post) => {
              const mediaUri = resolveMediaUrl(post.media_url);
              return (
                <View key={post.id} style={styles.postCard}>
                  <View style={styles.postHeader}>
                    <Avatar
                      name={post.author_name}
                      imageUrl={resolveMediaUrl(post.author_avatar_url)}
                      size={40}
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.authorName} numberOfLines={1}>
                        {post.author_name}
                      </Text>
                      <View style={styles.metaRow}>
                        <Text style={styles.metaTime}>{timeAgo(post.created_at)}</Text>
                        <Text style={styles.metaTime}>·</Text>
                        <Ionicons
                          name={post.visibility === "PUBLIC" ? "globe-outline" : "people-outline"}
                          size={12}
                          color={post.visibility === "PUBLIC" ? THEME.success : THEME.primary}
                        />
                        <Text
                          style={[
                            styles.visLabel,
                            { color: post.visibility === "PUBLIC" ? THEME.success : THEME.primary },
                          ]}
                        >
                          {post.visibility === "PUBLIC" ? "Public" : "Friends"}
                        </Text>
                      </View>
                    </View>
                    {post.can_delete ? (
                      <Pressable onPress={() => handleDeletePost(post)} hitSlop={8}>
                        <Ionicons name="trash-outline" size={18} color={THEME.textMuted} />
                      </Pressable>
                    ) : null}
                  </View>

                  {post.caption ? <Text style={styles.caption}>{post.caption}</Text> : null}

                  {mediaUri && post.media_type === "IMAGE" ? (
                    <Image source={{ uri: mediaUri }} style={styles.postImage} resizeMode="cover" />
                  ) : null}

                  {mediaUri && post.media_type === "VIDEO" ? (
                    <Pressable
                      style={styles.videoCard}
                      onPress={() => void Linking.openURL(mediaUri)}
                    >
                      <View style={styles.playCircle}>
                        <Ionicons name="play" size={26} color="#FFFFFF" />
                      </View>
                      <Text style={styles.videoText}>Tap to play video</Text>
                    </Pressable>
                  ) : null}

                  {/* Counts bar */}
                  <View style={styles.countsRow}>
                    <Text style={styles.countText}>
                      {post.likes_count} like{post.likes_count === 1 ? "" : "s"} ·{" "}
                      {post.dislikes_count} dislike{post.dislikes_count === 1 ? "" : "s"}
                    </Text>
                    <Pressable onPress={() => void openComments(post)}>
                      <Text style={styles.countText}>
                        {post.comments_count} comment{post.comments_count === 1 ? "" : "s"}
                      </Text>
                    </Pressable>
                  </View>

                  {/* Facebook-style Action Row: Like / Dislike / Comment */}
                  <View style={styles.actionsRow}>
                    <Pressable
                      style={styles.actionBtn}
                      onPress={() => void handleReact(post, "LIKE")}
                    >
                      <Ionicons
                        name={post.my_reaction === "LIKE" ? "thumbs-up" : "thumbs-up-outline"}
                        size={19}
                        color={post.my_reaction === "LIKE" ? THEME.primary : THEME.textMuted}
                      />
                      <Text
                        style={[
                          styles.actionLabel,
                          post.my_reaction === "LIKE" && { color: THEME.primary, fontWeight: "700" },
                        ]}
                      >
                        Like
                      </Text>
                    </Pressable>

                    <Pressable
                      style={styles.actionBtn}
                      onPress={() => void handleReact(post, "DISLIKE")}
                    >
                      <Ionicons
                        name={
                          post.my_reaction === "DISLIKE" ? "thumbs-down" : "thumbs-down-outline"
                        }
                        size={19}
                        color={post.my_reaction === "DISLIKE" ? THEME.danger : THEME.textMuted}
                      />
                      <Text
                        style={[
                          styles.actionLabel,
                          post.my_reaction === "DISLIKE" && { color: THEME.danger, fontWeight: "700" },
                        ]}
                      >
                        Dislike
                      </Text>
                    </Pressable>

                    <Pressable style={styles.actionBtn} onPress={() => void openComments(post)}>
                      <Ionicons name="chatbubble-outline" size={18} color={THEME.textMuted} />
                      <Text style={styles.actionLabel}>Comment</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Create Post Modal */}
      <Modal
        visible={composeOpen}
        animationType="slide"
        onRequestClose={() => setComposeOpen(false)}
      >
        <SafeAreaView style={styles.modalSafe} edges={["top", "bottom"]}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setComposeOpen(false)}>
              <Text style={styles.modalCancel}>Cancel</Text>
            </Pressable>
            <Text style={styles.modalTitle}>Create Post</Text>
            <Pressable onPress={() => void handlePublish()} disabled={publishing}>
              <Text style={[styles.modalDone, publishing && { opacity: 0.5 }]}>
                {publishing ? "Posting…" : "Post"}
              </Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            {/* Visibility toggle */}
            <Text style={styles.label}>Audience</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={() => setVisibility("PUBLIC")}
                style={[styles.visChip, visibility === "PUBLIC" && styles.visChipActive]}
              >
                <Ionicons
                  name="globe-outline"
                  size={16}
                  color={visibility === "PUBLIC" ? "#FFFFFF" : THEME.text}
                />
                <Text style={[styles.visChipText, visibility === "PUBLIC" && { color: "#FFFFFF" }]}>
                  Public
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setVisibility("FRIENDS")}
                style={[styles.visChip, visibility === "FRIENDS" && styles.visChipActive]}
              >
                <Ionicons
                  name="people-outline"
                  size={16}
                  color={visibility === "FRIENDS" ? "#FFFFFF" : THEME.text}
                />
                <Text style={[styles.visChipText, visibility === "FRIENDS" && { color: "#FFFFFF" }]}>
                  Friend Circle
                </Text>
              </Pressable>
            </View>

            {/* Narration */}
            <Text style={styles.label}>What&apos;s on your mind?</Text>
            <TextInput
              style={styles.textArea}
              value={caption}
              onChangeText={setCaption}
              multiline
              placeholder="Write your blog or narration here…"
              placeholderTextColor={THEME.textMuted}
              textAlignVertical="top"
            />

            {/* Media buttons */}
            <View style={styles.mediaBtnRow}>
              <Pressable style={styles.mediaBtn} onPress={() => void pickMedia("image")}>
                <Ionicons name="image-outline" size={20} color={THEME.success} />
                <Text style={styles.mediaBtnText}>Add Photo</Text>
              </Pressable>
              <Pressable style={styles.mediaBtn} onPress={() => void pickMedia("video")}>
                <Ionicons name="videocam-outline" size={20} color={THEME.accent} />
                <Text style={styles.mediaBtnText}>Add Video</Text>
              </Pressable>
            </View>

            {/* Compression toggle */}
            <View style={styles.compressRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.compressTitle}>Compress before upload</Text>
                <Text style={styles.compressHint}>
                  Reduces image/video size using optimization &amp; FFmpeg before saving.
                </Text>
              </View>
              <Switch
                value={compressMedia}
                onValueChange={setCompressMedia}
                trackColor={{ false: "#D1D5DB", true: "#A5B4FC" }}
                thumbColor={compressMedia ? THEME.primary : "#F9FAFB"}
              />
            </View>

            {picked ? (
              <View style={styles.previewWrap}>
                {picked.type === "image" ? (
                  <Image source={{ uri: picked.uri }} style={styles.previewImg} resizeMode="cover" />
                ) : (
                  <View style={styles.previewVideoBox}>
                    <Ionicons name="videocam" size={32} color="#FFFFFF" />
                    <Text style={{ color: "#FFFFFF", fontWeight: "600", marginTop: 6 }}>
                      Video ready {picked.fileSize ? `(${formatBytes(picked.fileSize)})` : ""}
                    </Text>
                  </View>
                )}
                <Pressable style={styles.removePreview} onPress={() => setPicked(null)}>
                  <Ionicons name="close" size={16} color="#FFFFFF" />
                </Pressable>
              </View>
            ) : null}

            <Pressable
              style={[styles.publishBtn, publishing && { opacity: 0.7 }]}
              onPress={() => void handlePublish()}
              disabled={publishing}
            >
              {publishing ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.publishBtnText}>
                  Publish {visibility === "PUBLIC" ? "Publicly" : "to Friend Circle"}
                </Text>
              )}
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Comments Modal */}
      <Modal
        visible={commentPost !== null}
        animationType="slide"
        onRequestClose={() => setCommentPost(null)}
      >
        <SafeAreaView style={styles.modalSafe} edges={["top", "bottom"]}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setCommentPost(null)}>
              <Ionicons name="arrow-back" size={22} color={THEME.text} />
            </Pressable>
            <Text style={styles.modalTitle}>Comments</Text>
            <View style={{ width: 22 }} />
          </View>

          {commentsLoading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={THEME.primary} />
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.modalBody}>
              {comments.length === 0 ? (
                <Text style={styles.noComments}>No comments yet. Start the conversation!</Text>
              ) : (
                comments.map((c) => (
                  <View key={c.id} style={styles.commentRow}>
                    <Avatar
                      name={c.author_name}
                      imageUrl={resolveMediaUrl(c.author_avatar_url)}
                      size={34}
                    />
                    <View style={styles.commentBubble}>
                      <View style={styles.commentTop}>
                        <Text style={styles.commentAuthor}>{c.author_name}</Text>
                        <Text style={styles.metaTime}>{timeAgo(c.created_at)}</Text>
                      </View>
                      <Text style={styles.commentBody}>{c.body}</Text>
                    </View>
                    {c.can_delete ? (
                      <Pressable onPress={() => void handleDeleteComment(c.id)} hitSlop={8}>
                        <Ionicons name="trash-outline" size={16} color={THEME.textMuted} />
                      </Pressable>
                    ) : null}
                  </View>
                ))
              )}
            </ScrollView>
          )}

          <View style={styles.commentInputBar}>
            <TextInput
              style={styles.commentInput}
              value={commentDraft}
              onChangeText={setCommentDraft}
              placeholder="Write a comment…"
              placeholderTextColor={THEME.textMuted}
            />
            <Pressable
              style={[styles.sendBtn, (!commentDraft.trim() || sendingComment) && { opacity: 0.5 }]}
              disabled={!commentDraft.trim() || sendingComment}
              onPress={() => void handleSendComment()}
            >
              <Ionicons name="send" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: THEME.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  composerBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  composerPill: {
    flex: 1,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.surfaceAlt,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  composerPlaceholder: { fontSize: 13, color: THEME.textMuted },
  scopeBar: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  scopeChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: THEME.surfaceAlt,
  },
  scopeChipActive: { backgroundColor: THEME.primary },
  scopeText: { fontSize: 12, fontWeight: "600", color: THEME.text },
  scopeTextActive: { color: "#FFFFFF" },
  list: { paddingTop: 10, paddingBottom: GLASS_TAB_BAR_CLEARANCE },
  postCard: {
    backgroundColor: THEME.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: THEME.border,
    marginBottom: 10,
  },
  postHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
  },
  authorName: { fontSize: 14, fontWeight: "700", color: THEME.text },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  metaTime: { fontSize: 11, color: THEME.textMuted },
  visLabel: { fontSize: 11, fontWeight: "600" },
  caption: { fontSize: 14, color: THEME.text, lineHeight: 20, paddingHorizontal: 14, paddingBottom: 10 },
  postImage: { width: "100%", aspectRatio: 4 / 3, backgroundColor: THEME.surfaceAlt },
  videoCard: {
    width: "100%",
    aspectRatio: 16 / 9,
    backgroundColor: "#1E1B4B",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  playCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },
  videoText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  countsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: THEME.border,
  },
  countText: { fontSize: 12, color: THEME.textMuted },
  actionsRow: { flexDirection: "row", paddingVertical: 4 },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
  },
  actionLabel: { fontSize: 13, fontWeight: "600", color: THEME.textMuted },
  empty: { alignItems: "center", paddingVertical: 48, gap: 8, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 17, fontWeight: "700", color: THEME.text },
  emptyHint: { fontSize: 13, color: THEME.textMuted, textAlign: "center" },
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
  modalBody: { padding: 16, paddingBottom: 32 },
  label: { fontSize: 12, fontWeight: "700", color: THEME.text, marginTop: 12, marginBottom: 6 },
  visChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  visChipActive: { backgroundColor: THEME.primary, borderColor: THEME.primary },
  visChipText: { fontSize: 13, fontWeight: "700", color: THEME.text },
  textArea: {
    minHeight: 120,
    backgroundColor: THEME.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 12,
    fontSize: 14,
    color: THEME.text,
  },
  mediaBtnRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  mediaBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingVertical: 12,
  },
  mediaBtnText: { fontSize: 13, fontWeight: "700", color: THEME.text },
  compressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  compressTitle: { fontSize: 13, fontWeight: "700", color: THEME.text },
  compressHint: { fontSize: 11, color: THEME.textMuted, marginTop: 2 },
  previewWrap: { marginTop: 12, borderRadius: 12, overflow: "hidden", position: "relative" },
  previewImg: { width: "100%", aspectRatio: 4 / 3 },
  previewVideoBox: {
    width: "100%",
    height: 150,
    backgroundColor: "#1E1B4B",
    alignItems: "center",
    justifyContent: "center",
  },
  removePreview: {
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
  publishBtn: {
    backgroundColor: THEME.primary,
    borderRadius: 12,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  publishBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  noComments: { textAlign: "center", paddingVertical: 24, fontSize: 13, color: THEME.textMuted },
  commentRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginBottom: 12 },
  commentBubble: {
    flex: 1,
    backgroundColor: THEME.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  commentTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  commentAuthor: { fontSize: 12, fontWeight: "700", color: THEME.text },
  commentBody: { fontSize: 13, color: THEME.text, marginTop: 2, lineHeight: 18 },
  commentInputBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: THEME.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.border,
  },
  commentInput: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.surfaceAlt,
    paddingHorizontal: 14,
    fontSize: 13,
    color: THEME.text,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: THEME.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});
