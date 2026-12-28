import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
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

const CATEGORIES = [
  { key: "ALL", label: "All", icon: "grid-outline" as const },
  { key: "FURNITURE", label: "Furniture", icon: "bed-outline" as const },
  { key: "ELECTRONICS", label: "Electronics", icon: "phone-portrait-outline" as const },
  { key: "VEHICLES", label: "Vehicles", icon: "car-outline" as const },
  { key: "HOME", label: "Home", icon: "home-outline" as const },
  { key: "KIDS", label: "Kids", icon: "happy-outline" as const },
  { key: "SPORTS", label: "Sports", icon: "football-outline" as const },
  { key: "BOOKS", label: "Books", icon: "book-outline" as const },
  { key: "OTHER", label: "Other", icon: "pricetag-outline" as const },
];

const CONDITIONS: { key: "NEW" | "LIKE_NEW" | "GOOD" | "FAIR"; label: string }[] = [
  { key: "NEW", label: "New" },
  { key: "LIKE_NEW", label: "Like New" },
  { key: "GOOD", label: "Good" },
  { key: "FAIR", label: "Fair" },
];

interface MarketListing {
  id: string;
  seller_id: string;
  seller_name: string;
  seller_avatar_url?: string | null;
  seller_phone: string | null;
  seller_phone_visible: boolean;
  title: string;
  price: number;
  category: string;
  condition: string;
  description: string | null;
  location: string | null;
  image_url: string | null;
  status: "AVAILABLE" | "SOLD";
  can_manage: boolean;
  created_at: string;
}

function formatPrice(val: number): string {
  if (!val || val <= 0) return "Free";
  return `₹${val.toLocaleString("en-IN")}`;
}

export function CommunityMarketTab() {
  const [listings, setListings] = useState<MarketListing[]>([]);
  const [category, setCategory] = useState("ALL");
  const [mineOnly, setMineOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Detail modal
  const [selected, setSelected] = useState<MarketListing | null>(null);

  // Sell modal
  const [sellOpen, setSellOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [sellCategory, setSellCategory] = useState("FURNITURE");
  const [condition, setCondition] = useState<"NEW" | "LIKE_NEW" | "GOOD" | "FAIR">("GOOD");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [pickedUri, setPickedUri] = useState<string | null>(null);
  const [pickedMeta, setPickedMeta] = useState<{ name: string; type: string } | null>(null);
  const [publishing, setPublishing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await api.get<MarketListing[]>("/social/market", {
          category: category === "ALL" ? undefined : category,
          q: search.trim() || undefined,
          mine: mineOnly ? "true" : undefined,
        });
        setListings(res);
      } catch (e) {
        toastError("Could not load marketplace", e instanceof ApiError ? e.message : "Please try again.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [category, mineOnly, search],
  );

  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    return () => clearTimeout(t);
  }, [load]);

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toastWarning("Permission required", "Allow photo library access to add an item photo.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const rawName = asset.fileName || "item.jpg";
    const ext = rawName.split(".").pop()?.toLowerCase() || "jpg";
    const safeExt = ["png", "jpg", "jpeg", "webp", "gif"].includes(ext) ? ext : "jpg";
    setPickedUri(asset.uri);
    setPickedMeta({
      name: `listing.${safeExt}`,
      type: safeExt === "png" ? "image/png" : safeExt === "webp" ? "image/webp" : "image/jpeg",
    });
  };

  const openSell = () => {
    setTitle("");
    setPrice("");
    setSellCategory("FURNITURE");
    setCondition("GOOD");
    setLocation("");
    setDescription("");
    setPickedUri(null);
    setPickedMeta(null);
    setSellOpen(true);
  };

  const handlePublish = async () => {
    if (title.trim().length < 2) {
      toastWarning("Title required", "Enter a title for your item.");
      return;
    }
    const parsedPrice = Number(price.replace(/[^\d.]/g, "") || "0");
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      toastWarning("Invalid price", "Enter a valid price or 0 for free.");
      return;
    }

    setPublishing(true);
    try {
      let imageUrl: string | null = null;
      if (pickedUri && pickedMeta) {
        const form = new FormData();
        form.append("file", {
          uri: pickedUri,
          name: pickedMeta.name,
          type: pickedMeta.type,
        } as unknown as Blob);
        const uploaded = await apiUpload<{ media_url: string }>("/social/media", form);
        imageUrl = uploaded.media_url;
      }

      await api.post("/social/market", {
        title: title.trim(),
        price: parsedPrice,
        category: sellCategory,
        condition,
        location: location.trim() || null,
        description: description.trim() || null,
        image_url: imageUrl,
      });
      setSellOpen(false);
      await load(true);
      toastSuccess("Listed!", "Your item is now live in the marketplace.");
    } catch (e) {
      toastError("Could not publish", e instanceof ApiError ? e.message : "Please try again.");
    } finally {
      setPublishing(false);
    }
  };

  const handleToggleSold = async (item: MarketListing) => {
    const nextStatus = item.status === "AVAILABLE" ? "SOLD" : "AVAILABLE";
    try {
      await api.patch(`/social/market/${item.id}`, { status: nextStatus });
      setSelected((prev) => (prev && prev.id === item.id ? { ...prev, status: nextStatus } : prev));
      await load(true);
    } catch (e) {
      toastError("Update failed", e instanceof ApiError ? e.message : "Please try again.");
    }
  };

  const handleDelete = (item: MarketListing) => {
    showConfirm({
      title: "Delete listing",
      message: `Remove "${item.title}" from the marketplace?`,
      confirmText: "Delete",
      destructive: true,
      onConfirm: () => {
        void (async () => {
          try {
            await api.delete(`/social/market/${item.id}`);
            setSelected(null);
            await load(true);
          } catch (e) {
            toastError("Delete failed", e instanceof ApiError ? e.message : "Please try again.");
          }
        })();
      },
    });
  };

  return (
    <View style={styles.flex}>
      {/* Action Bar: Search + Sell */}
      <View style={styles.topBar}>
        <View style={styles.searchRow}>
          <Ionicons name="search" size={16} color={THEME.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search Marketplace…"
            placeholderTextColor={THEME.textMuted}
          />
        </View>
        <Pressable style={styles.sellBtn} onPress={openSell}>
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={styles.sellBtnText}>Sell</Text>
        </Pressable>
      </View>

      {/* Categories + My Listings */}
      <View style={styles.catBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Pressable
            onPress={() => setMineOnly((v) => !v)}
            style={[styles.catChip, mineOnly && styles.catChipActive]}
          >
            <Ionicons
              name="person-outline"
              size={14}
              color={mineOnly ? "#FFFFFF" : THEME.text}
            />
            <Text style={[styles.catText, mineOnly && styles.catTextActive]}>My Listings</Text>
          </Pressable>
          {CATEGORIES.map((c) => {
            const active = category === c.key;
            return (
              <Pressable
                key={c.key}
                onPress={() => setCategory(c.key)}
                style={[styles.catChip, active && styles.catChipActive]}
              >
                <Ionicons
                  name={c.icon}
                  size={14}
                  color={active ? "#FFFFFF" : THEME.text}
                />
                <Text style={[styles.catText, active && styles.catTextActive]}>{c.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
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
              onRefresh={() => void load(true)}
              colors={[THEME.primary]}
              tintColor={THEME.primary}
            />
          }
        >
          {listings.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="storefront-outline" size={42} color={THEME.primary} />
              <Text style={styles.emptyTitle}>No items listed yet</Text>
              <Text style={styles.emptyHint}>
                Tap &ldquo;Sell&rdquo; to list furniture, electronics, or anything else for your neighbors.
              </Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {listings.map((item) => {
                const imgUri = resolveMediaUrl(item.image_url);
                return (
                  <Pressable
                    key={item.id}
                    style={styles.gridCard}
                    onPress={() => setSelected(item)}
                  >
                    <View style={styles.imgWrap}>
                      {imgUri ? (
                        <Image source={{ uri: imgUri }} style={styles.img} resizeMode="cover" />
                      ) : (
                        <View style={styles.imgPlaceholder}>
                          <Ionicons name="image-outline" size={30} color={THEME.textMuted} />
                        </View>
                      )}
                      {item.status === "SOLD" ? (
                        <View style={styles.soldBadge}>
                          <Text style={styles.soldText}>SOLD</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.cardBody}>
                      <Text style={styles.price}>{formatPrice(item.price)}</Text>
                      <Text style={styles.itemTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.itemMeta} numberOfLines={1}>
                        {item.location || item.condition.replace("_", " ")}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}

      {/* Listing Detail Modal */}
      <Modal
        visible={selected !== null}
        animationType="slide"
        onRequestClose={() => setSelected(null)}
      >
        <SafeAreaView style={styles.modalSafe} edges={["top", "bottom"]}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setSelected(null)}>
              <Ionicons name="arrow-back" size={22} color={THEME.text} />
            </Pressable>
            <Text style={styles.modalTitle} numberOfLines={1}>
              Listing Details
            </Text>
            <View style={{ width: 22 }} />
          </View>
          {selected ? (
            <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
              <View style={styles.detailImgWrap}>
                {resolveMediaUrl(selected.image_url) ? (
                  <Image
                    source={{ uri: resolveMediaUrl(selected.image_url)! }}
                    style={styles.detailImg}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.imgPlaceholder}>
                    <Ionicons name="image-outline" size={48} color={THEME.textMuted} />
                  </View>
                )}
              </View>

              <View style={styles.detailSection}>
                <View style={styles.priceRow}>
                  <Text style={styles.detailPrice}>{formatPrice(selected.price)}</Text>
                  <View
                    style={[
                      styles.statusPill,
                      selected.status === "AVAILABLE"
                        ? { backgroundColor: THEME.successSubtle }
                        : { backgroundColor: THEME.dangerSubtle },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: selected.status === "AVAILABLE" ? THEME.success : THEME.danger },
                      ]}
                    >
                      {selected.status}
                    </Text>
                  </View>
                </View>
                <Text style={styles.detailTitle}>{selected.title}</Text>
                <Text style={styles.detailMeta}>
                  {selected.category} · {selected.condition.replace("_", " ")}
                  {selected.location ? ` · ${selected.location}` : ""}
                </Text>
                {selected.description ? (
                  <Text style={styles.detailDesc}>{selected.description}</Text>
                ) : null}
              </View>

              <View style={styles.detailSection}>
                <Text style={styles.sectionHeading}>Seller Information</Text>
                <View style={styles.sellerRow}>
                  <Avatar
                    name={selected.seller_name}
                    imageUrl={resolveMediaUrl(selected.seller_avatar_url)}
                    size={44}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sellerName}>{selected.seller_name}</Text>
                    <Text style={styles.sellerPhone}>
                      {selected.seller_phone_visible
                        ? selected.seller_phone || "No phone listed"
                        : "Phone hidden by seller privacy settings"}
                    </Text>
                  </View>
                </View>
              </View>

              {selected.can_manage ? (
                <View style={styles.manageRow}>
                  <Pressable
                    style={styles.primaryActionBtn}
                    onPress={() => void handleToggleSold(selected)}
                  >
                    <Text style={styles.primaryActionText}>
                      {selected.status === "AVAILABLE" ? "Mark as Sold" : "Mark Available"}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={styles.deleteBtn}
                    onPress={() => handleDelete(selected)}
                  >
                    <Ionicons name="trash-outline" size={18} color={THEME.danger} />
                  </Pressable>
                </View>
              ) : null}
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>

      {/* Sell Item Modal */}
      <Modal
        visible={sellOpen}
        animationType="slide"
        onRequestClose={() => setSellOpen(false)}
      >
        <SafeAreaView style={styles.modalSafe} edges={["top", "bottom"]}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setSellOpen(false)}>
              <Text style={styles.modalCancel}>Cancel</Text>
            </Pressable>
            <Text style={styles.modalTitle}>New Listing</Text>
            <Pressable onPress={() => void handlePublish()} disabled={publishing}>
              <Text style={[styles.modalDone, publishing && { opacity: 0.5 }]}>
                {publishing ? "Posting…" : "Publish"}
              </Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.formBody} keyboardShouldPersistTaps="handled">
            <Pressable style={styles.photoPicker} onPress={() => void pickPhoto()}>
              {pickedUri ? (
                <Image source={{ uri: pickedUri }} style={styles.pickedImg} resizeMode="cover" />
              ) : (
                <View style={styles.photoPrompt}>
                  <Ionicons name="camera-outline" size={28} color={THEME.primary} />
                  <Text style={styles.photoPromptText}>Add Photo</Text>
                </View>
              )}
            </Pressable>

            <Text style={styles.label}>Title *</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Wooden Study Table"
              placeholderTextColor={THEME.textMuted}
            />

            <Text style={styles.label}>Price (₹) — enter 0 for Free</Text>
            <TextInput
              style={styles.input}
              value={price}
              onChangeText={setPrice}
              keyboardType="numeric"
              placeholder="1500"
              placeholderTextColor={THEME.textMuted}
            />

            <Text style={styles.label}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {CATEGORIES.filter((c) => c.key !== "ALL").map((c) => {
                const active = sellCategory === c.key;
                return (
                  <Pressable
                    key={c.key}
                    onPress={() => setSellCategory(c.key)}
                    style={[styles.catChip, active && styles.catChipActive]}
                  >
                    <Text style={[styles.catText, active && styles.catTextActive]}>{c.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={styles.label}>Condition</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {CONDITIONS.map((c) => {
                const active = condition === c.key;
                return (
                  <Pressable
                    key={c.key}
                    onPress={() => setCondition(c.key)}
                    style={[styles.catChip, active && styles.catChipActive]}
                  >
                    <Text style={[styles.catText, active && styles.catTextActive]}>{c.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.label}>Location (optional)</Text>
            <TextInput
              style={styles.input}
              value={location}
              onChangeText={setLocation}
              placeholder="e.g. Tower A, Flat 302"
              placeholderTextColor={THEME.textMuted}
            />

            <Text style={styles.label}>Description (optional)</Text>
            <TextInput
              style={[styles.input, { height: 90, textAlignVertical: "top", paddingTop: 10 }]}
              value={description}
              onChangeText={setDescription}
              multiline
              placeholder="Describe the condition, age, dimensions…"
              placeholderTextColor={THEME.textMuted}
            />

            <Pressable
              style={[styles.primaryActionBtn, { marginTop: 20 }, publishing && { opacity: 0.7 }]}
              onPress={() => void handlePublish()}
              disabled={publishing}
            >
              {publishing ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryActionText}>Publish Listing</Text>
              )}
            </Pressable>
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
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
    backgroundColor: THEME.surface,
  },
  searchRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.surfaceAlt,
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: { flex: 1, fontSize: 13, color: THEME.text },
  sellBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: THEME.primary,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 999,
  },
  sellBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  catBar: {
    backgroundColor: THEME.surface,
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  catChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: THEME.surfaceAlt,
  },
  catChipActive: { backgroundColor: THEME.primary },
  catText: { fontSize: 12, fontWeight: "600", color: THEME.text },
  catTextActive: { color: "#FFFFFF" },
  content: { padding: 12, paddingBottom: GLASS_TAB_BAR_CLEARANCE },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
  },
  gridCard: {
    width: "48.3%",
    backgroundColor: THEME.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    overflow: "hidden",
    marginBottom: 2,
  },
  imgWrap: { width: "100%", aspectRatio: 1, backgroundColor: THEME.surfaceAlt, position: "relative" },
  img: { width: "100%", height: "100%" },
  imgPlaceholder: { flex: 1, alignItems: "center", justifyContent: "center" },
  soldBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: "rgba(220,38,38,0.92)",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  soldText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  cardBody: { padding: 10 },
  price: { fontSize: 15, fontWeight: "800", color: THEME.text },
  itemTitle: { fontSize: 13, fontWeight: "600", color: THEME.text, marginTop: 1 },
  itemMeta: { fontSize: 11, color: THEME.textMuted, marginTop: 2 },
  empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: "700", color: THEME.text },
  emptyHint: { fontSize: 13, color: THEME.textMuted, textAlign: "center", maxWidth: 260 },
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
  detailImgWrap: { width: "100%", aspectRatio: 4 / 3, backgroundColor: THEME.surfaceAlt },
  detailImg: { width: "100%", height: "100%" },
  detailSection: {
    backgroundColor: THEME.surface,
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    marginBottom: 10,
  },
  priceRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  detailPrice: { fontSize: 22, fontWeight: "800", color: THEME.text },
  statusPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  statusText: { fontSize: 11, fontWeight: "700" },
  detailTitle: { fontSize: 18, fontWeight: "700", color: THEME.text, marginTop: 6 },
  detailMeta: { fontSize: 12, color: THEME.textMuted, marginTop: 4 },
  detailDesc: { fontSize: 14, color: THEME.text, lineHeight: 20, marginTop: 12 },
  sectionHeading: { fontSize: 13, fontWeight: "700", color: THEME.text, marginBottom: 10 },
  sellerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  sellerName: { fontSize: 15, fontWeight: "700", color: THEME.text },
  sellerPhone: { fontSize: 12, color: THEME.textMuted, marginTop: 2 },
  manageRow: { flexDirection: "row", gap: 10, paddingHorizontal: 16, marginTop: 6 },
  primaryActionBtn: {
    flex: 1,
    backgroundColor: THEME.primary,
    borderRadius: 10,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryActionText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  deleteBtn: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: THEME.dangerSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  formBody: { padding: 16, paddingBottom: 40 },
  photoPicker: {
    width: "100%",
    aspectRatio: 16 / 10,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: THEME.border,
    backgroundColor: THEME.surface,
    overflow: "hidden",
    marginBottom: 8,
  },
  pickedImg: { width: "100%", height: "100%" },
  photoPrompt: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6 },
  photoPromptText: { fontSize: 13, fontWeight: "700", color: THEME.primary },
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
});
