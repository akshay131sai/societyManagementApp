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

import { GLASS_TAB_BAR_CLEARANCE } from "../components/GlassTabBar";
import { toastError, toastSuccess, toastWarning } from "../services/toast";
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
  warning: "#D97706",
  warningSubtle: "#FEF3C7",
  danger: "#DC2626",
  dangerSubtle: "#FEE2E2",
};

const PRODUCT_CATEGORIES = ["Vegetables", "Fruits", "Groceries", "Dairy", "Staples", "Other"];
const PRICE_UNITS = ["kg", "litre", "piece", "packet", "dozen"];
const STATUS_STEPS = ["OPEN", "CLOSED", "AWAITING_CONFIRMATION", "CONFIRMED", "PURCHASED", "DELIVERED", "COMPLETED"];

interface BuyingProduct {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  price: number;
  price_unit: string;
  min_quantity: number;
  max_quantity: number | null;
  category: string;
  decision_status: "PENDING" | "CONFIRMED" | "PROCEEDED_BELOW_THRESHOLD" | "CANCELLED";
  requested_qty: number;
  order_count: number;
  my_qty: number;
  threshold_reached: boolean;
  threshold_pct: number;
  shortfall_qty: number;
}

interface BuyingCampaign {
  id: string;
  title: string;
  description: string | null;
  status: string;
  order_open_date: string;
  order_close_date: string;
  purchase_date: string;
  expected_delivery_date: string;
  created_by_name: string;
  is_admin: boolean;
  my_order_status: string | null;
  my_payment_status: string | null;
  products: BuyingProduct[];
}

interface DraftProduct {
  name: string;
  description: string;
  price: string;
  price_unit: string;
  min_quantity: string;
  max_quantity: string;
  category: string;
  pickedUri: string | null;
  pickedMeta: { name: string; type: string } | null;
}

interface SummaryOrder {
  id: string;
  resident_name: string;
  status: string;
  payment_status: string;
  total_amount: number;
  items: { name: string; unit: string; quantity: number; amount: number }[];
}

type Bucket = "active" | "upcoming" | "past" | "all";

export function CommunityBuyingTab({ me }: { me: MeResponse }) {
  const isAdmin = me.principal.roles.includes("SOCIETY_ADMIN");

  const [bucket, setBucket] = useState<Bucket>("active");
  const [campaigns, setCampaigns] = useState<BuyingCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Selected campaign detail modal
  const [selected, setSelected] = useState<BuyingCampaign | null>(null);
  const [detailTab, setDetailTab] = useState<"order" | "decisions" | "summary">("order");
  const [qtyDraft, setQtyDraft] = useState<Record<string, number>>({});
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [summaryOrders, setSummaryOrders] = useState<SummaryOrder[]>([]);

  // Admin Create Campaign 3-step wizard
  const [createOpen, setCreateOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [campTitle, setCampTitle] = useState("");
  const [campDesc, setCampDesc] = useState("");
  const [openDate, setOpenDate] = useState("");
  const [closeDate, setCloseDate] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [draftProducts, setDraftProducts] = useState<DraftProduct[]>([]);
  const [savingCamp, setSavingCamp] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await api.get<BuyingCampaign[]>("/buying/campaigns", { bucket });
        setCampaigns(res);
      } catch (e) {
        toastError("Could not load campaigns", e instanceof ApiError ? e.message : "Try again.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [bucket],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = (c: BuyingCampaign) => {
    setSelected(c);
    setDetailTab("order");
    const init: Record<string, number> = {};
    c.products.forEach((p) => {
      init[p.id] = p.my_qty || 0;
    });
    setQtyDraft(init);
    if (isAdmin) {
      api
        .get<{ orders: SummaryOrder[] }>(`/buying/campaigns/${c.id}/summary`)
        .then((r) => setSummaryOrders(r.orders))
        .catch(() => setSummaryOrders([]));
    }
  };

  const refreshSelected = async (campaignId: string) => {
    const res = await api.get<BuyingCampaign[]>("/buying/campaigns", { bucket: "all" });
    const found = res.find((x) => x.id === campaignId);
    if (found) setSelected(found);
    if (isAdmin) {
      const sum = await api.get<{ orders: SummaryOrder[] }>(`/buying/campaigns/${campaignId}/summary`);
      setSummaryOrders(sum.orders);
    }
    void load(true);
  };

  const handleSubmitOrder = async () => {
    if (!selected) return;
    setSubmittingOrder(true);
    try {
      const items = selected.products.map((p) => ({
        product_id: p.id,
        quantity: qtyDraft[p.id] ?? 0,
      }));
      await api.post(`/buying/campaigns/${selected.id}/orders`, { items });
      toastSuccess("Order saved!", "Your community buying quantities have been updated.");
      await refreshSelected(selected.id);
    } catch (e) {
      toastError("Order failed", e instanceof ApiError ? e.message : "Try again.");
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleProductDecision = async (
    product: BuyingProduct,
    decision: "CONFIRM" | "PROCEED_BELOW_THRESHOLD" | "CANCEL",
  ) => {
    if (!selected) return;
    const run = async () => {
      try {
        const res = await api.post<{ notified: number }>(
          `/buying/campaigns/${selected.id}/products/${product.id}/decide`,
          { decision },
        );
        toastSuccess("Decision saved", `Notified ${res.notified} interested resident(s).`);
        await refreshSelected(selected.id);
      } catch (e) {
        toastError("Failed", e instanceof ApiError ? e.message : "Try again.");
      }
    };

    if (decision === "PROCEED_BELOW_THRESHOLD") {
      showConfirm({
        title: "Below minimum threshold",
        message: `Requested: ${product.requested_qty} ${product.price_unit}\nMinimum: ${product.min_quantity} ${product.price_unit}\n\nDo you want to proceed anyway?`,
        confirmText: "Yes, Proceed",
        onConfirm: () => void run(),
      });
    } else if (decision === "CANCEL") {
      showConfirm({
        title: `Cancel ${product.name}?`,
        message: "Only residents who ordered this product will be notified.",
        confirmText: "Yes, Cancel Product",
        cancelText: "No",
        destructive: true,
        onConfirm: () => void run(),
      });
    } else {
      await run();
    }
  };

  const handleStatusChange = async (status: string) => {
    if (!selected) return;
    try {
      await api.patch(`/buying/campaigns/${selected.id}/status`, { status });
      await refreshSelected(selected.id);
    } catch (e) {
      toastError("Update failed", e instanceof ApiError ? e.message : "Try again.");
    }
  };

  const handleOrderUpdate = async (orderId: string, patch: { status?: string; payment_status?: string }) => {
    if (!selected) return;
    try {
      await api.patch(`/buying/orders/${orderId}`, patch);
      await refreshSelected(selected.id);
    } catch (e) {
      toastError("Update failed", e instanceof ApiError ? e.message : "Try again.");
    }
  };

  // Wizard helpers
  const emptyProduct = (): DraftProduct => ({
    name: "",
    description: "",
    price: "",
    price_unit: "kg",
    min_quantity: "50",
    max_quantity: "",
    category: "Vegetables",
    pickedUri: null,
    pickedMeta: null,
  });

  const openCreateWizard = () => {
    setStep(1);
    setCampTitle("");
    setCampDesc("");
    setOpenDate("");
    setCloseDate("");
    setPurchaseDate("");
    setDeliveryDate("");
    setDraftProducts([emptyProduct()]);
    setCreateOpen(true);
  };

  const pickProdImage = async (idx: number) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toastWarning("Permission required", "Allow photo library access.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.7,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    const ext = (asset.fileName || "prod.jpg").split(".").pop()?.toLowerCase() || "jpg";
    const safeExt = ["png", "jpg", "jpeg", "webp"].includes(ext) ? ext : "jpg";
    setDraftProducts((prev) =>
      prev.map((p, i) =>
        i === idx
          ? {
              ...p,
              pickedUri: asset.uri,
              pickedMeta: { name: `product.${safeExt}`, type: `image/${safeExt === "jpg" ? "jpeg" : safeExt}` },
            }
          : p,
      ),
    );
  };

  const handlePublishCampaign = async (publishNow: boolean) => {
    if (campTitle.trim().length < 2) {
      toastWarning("Title required", "Enter a campaign title.");
      return;
    }
    const validProds = draftProducts.filter((p) => p.name.trim().length >= 2 && Number(p.price) >= 0);
    if (validProds.length === 0) {
      toastWarning("Add a product", "Add at least one product with name and price.");
      return;
    }
    setSavingCamp(true);
    try {
      const prepared = [];
      for (const dp of validProds) {
        let imageUrl: string | null = null;
        if (dp.pickedUri && dp.pickedMeta) {
          const form = new FormData();
          form.append("file", {
            uri: dp.pickedUri,
            name: dp.pickedMeta.name,
            type: dp.pickedMeta.type,
          } as unknown as Blob);
          form.append("compress", "true");
          const uploaded = await apiUpload<{ media_url: string }>("/social/media", form);
          imageUrl = uploaded.media_url;
        }
        prepared.push({
          name: dp.name.trim(),
          description: dp.description.trim() || null,
          image_url: imageUrl,
          price: Number(dp.price || "0"),
          price_unit: dp.price_unit,
          min_quantity: Number(dp.min_quantity || "1"),
          max_quantity: dp.max_quantity ? Number(dp.max_quantity) : null,
          category: dp.category,
        });
      }

      await api.post("/buying/campaigns", {
        title: campTitle.trim(),
        description: campDesc.trim() || null,
        order_open_date: openDate.trim(),
        order_close_date: closeDate.trim(),
        purchase_date: purchaseDate.trim(),
        expected_delivery_date: deliveryDate.trim(),
        products: prepared,
        publish_now: publishNow,
      });
      setCreateOpen(false);
      await load(true);
      toastSuccess(publishNow ? "Published!" : "Draft saved", publishNow
          ? "All residents have been notified about the new Community Buying campaign."
          : "Campaign saved as draft.");
    } catch (e) {
      toastError("Failed", e instanceof ApiError ? e.message : "Could not save campaign.");
    } finally {
      setSavingCamp(false);
    }
  };

  const estimatedTotal = selected
    ? selected.products.reduce((s, p) => s + (qtyDraft[p.id] ?? 0) * p.price, 0)
    : 0;

  return (
    <View style={styles.flex}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {(
            [
              { key: "active", label: "Active" },
              { key: "upcoming", label: "Upcoming" },
              { key: "past", label: "Previous" },
              { key: "all", label: "All" },
            ] as { key: Bucket; label: string }[]
          ).map((b) => {
            const active = bucket === b.key;
            return (
              <Pressable
                key={b.key}
                onPress={() => setBucket(b.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && { color: "#FFFFFF" }]}>{b.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {isAdmin ? (
          <Pressable style={styles.createBtn} onPress={openCreateWizard}>
            <Ionicons name="add" size={17} color="#FFFFFF" />
            <Text style={styles.createBtnText}>New</Text>
          </Pressable>
        ) : null}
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
          {campaigns.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="bag-handle-outline" size={44} color={THEME.primary} />
              <Text style={styles.emptyTitle}>No campaigns here</Text>
              <Text style={styles.emptyHint}>
                {isAdmin
                  ? "Tap \"+ New\" to organize a collective bulk purchase for residents."
                  : "Check back soon for upcoming bulk buying campaigns."}
              </Text>
            </View>
          ) : (
            campaigns.map((c) => {
              const reachedCount = c.products.filter((p) => p.threshold_reached).length;
              return (
                <Pressable key={c.id} style={styles.card} onPress={() => openDetail(c)}>
                  <View style={styles.cardHead}>
                    <View style={styles.iconBox}>
                      <Ionicons name="bag-handle" size={20} color={THEME.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.campTitle}>{c.title}</Text>
                      <Text style={styles.campMeta}>
                        {c.products.length} product(s) · {reachedCount} threshold reached
                      </Text>
                    </View>
                    <View style={styles.statusBadge}>
                      <Text style={styles.statusText}>{c.status.replace(/_/g, " ")}</Text>
                    </View>
                  </View>

                  {c.expected_delivery_date ? (
                    <Text style={styles.dateLine}>
                      Closes: {c.order_close_date || "TBD"} · Delivery: {c.expected_delivery_date}
                    </Text>
                  ) : null}

                  {/* Mini progress preview for first 2 products */}
                  {c.products.slice(0, 2).map((p) => (
                    <View key={p.id} style={styles.miniProd}>
                      <View style={styles.miniProdRow}>
                        <Text style={styles.miniProdName} numberOfLines={1}>
                          {p.name} · ₹{p.price}/{p.price_unit}
                        </Text>
                        <Text
                          style={[
                            styles.miniPct,
                            { color: p.threshold_reached ? THEME.success : THEME.warning },
                          ]}
                        >
                          {p.requested_qty}/{p.min_quantity} {p.price_unit} ({p.threshold_pct}%)
                        </Text>
                      </View>
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            {
                              width: `${Math.min(100, p.threshold_pct)}%`,
                              backgroundColor: p.threshold_reached ? THEME.success : THEME.primary,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  ))}
                </Pressable>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Campaign Detail Modal */}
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
              {selected?.title ?? "Campaign"}
            </Text>
            <View style={{ width: 22 }} />
          </View>

          {isAdmin ? (
            <View style={styles.subTabBar}>
              {(["order", "decisions", "summary"] as const).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setDetailTab(t)}
                  style={[styles.subTab, detailTab === t && styles.subTabActive]}
                >
                  <Text style={[styles.subTabText, detailTab === t && { color: "#FFFFFF" }]}>
                    {t === "order" ? "Products" : t === "decisions" ? "Confirm" : "Orders"}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {selected ? (
            <ScrollView contentContainerStyle={styles.modalBody}>
              <Text style={styles.detailMeta}>
                Status: {selected.status.replace(/_/g, " ")} · Delivery:{" "}
                {selected.expected_delivery_date || "TBD"}
              </Text>

              {detailTab === "order" ? (
                <>
                  {selected.products.map((p) => {
                    const qty = qtyDraft[p.id] ?? 0;
                    const cancelled = p.decision_status === "CANCELLED";
                    return (
                      <View key={p.id} style={styles.prodCard}>
                        {resolveMediaUrl(p.image_url) ? (
                          <Image
                            source={{ uri: resolveMediaUrl(p.image_url)! }}
                            style={styles.prodImg}
                            resizeMode="cover"
                          />
                        ) : null}
                        <View style={styles.prodHead}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.prodName}>{p.name}</Text>
                            <Text style={styles.prodPrice}>
                              ₹{p.price}/{p.price_unit} · {p.category}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.pillSmall,
                              cancelled
                                ? { backgroundColor: THEME.dangerSubtle }
                                : p.threshold_reached
                                  ? { backgroundColor: THEME.successSubtle }
                                  : { backgroundColor: THEME.warningSubtle },
                            ]}
                          >
                            <Text
                              style={[
                                styles.pillSmallText,
                                {
                                  color: cancelled
                                    ? THEME.danger
                                    : p.threshold_reached
                                      ? THEME.success
                                      : THEME.warning,
                                },
                              ]}
                            >
                              {cancelled
                                ? "Cancelled"
                                : p.decision_status === "CONFIRMED" ||
                                    p.decision_status === "PROCEEDED_BELOW_THRESHOLD"
                                  ? "Confirmed"
                                  : p.threshold_reached
                                    ? "Reached"
                                    : `${p.shortfall_qty} ${p.price_unit} left`}
                            </Text>
                          </View>
                        </View>
                        {p.description ? <Text style={styles.prodDesc}>{p.description}</Text> : null}

                        <View style={styles.progressTrack}>
                          <View
                            style={[
                              styles.progressFill,
                              {
                                width: `${Math.min(100, p.threshold_pct)}%`,
                                backgroundColor: p.threshold_reached ? THEME.success : THEME.primary,
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.progressLabel}>
                          {p.requested_qty} / {p.min_quantity} {p.price_unit} requested (
                          {p.threshold_pct}%)
                        </Text>

                        {!cancelled && selected.status === "OPEN" ? (
                          <View style={styles.qtyRow}>
                            <Text style={styles.qtyLabel}>My quantity ({p.price_unit}):</Text>
                            <View style={styles.stepper}>
                              <Pressable
                                style={styles.stepBtn}
                                onPress={() =>
                                  setQtyDraft((d) => ({ ...d, [p.id]: Math.max(0, (d[p.id] ?? 0) - 1) }))
                                }
                              >
                                <Ionicons name="remove" size={18} color={THEME.primary} />
                              </Pressable>
                              <Text style={styles.qtyValue}>{qty}</Text>
                              <Pressable
                                style={styles.stepBtn}
                                onPress={() =>
                                  setQtyDraft((d) => ({ ...d, [p.id]: (d[p.id] ?? 0) + 1 }))
                                }
                              >
                                <Ionicons name="add" size={18} color={THEME.primary} />
                              </Pressable>
                            </View>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}

                  {selected.status === "OPEN" ? (
                    <Pressable
                      style={[styles.primaryBtn, submittingOrder && { opacity: 0.7 }]}
                      disabled={submittingOrder}
                      onPress={() => void handleSubmitOrder()}
                    >
                      {submittingOrder ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryBtnText}>
                          Save My Order (Est. ₹{estimatedTotal.toFixed(0)})
                        </Text>
                      )}
                    </Pressable>
                  ) : null}
                </>
              ) : null}

              {detailTab === "decisions" && isAdmin ? (
                <>
                  <Text style={styles.sectionHeading}>Product-Level Confirmation</Text>
                  {selected.products.map((p) => (
                    <View key={p.id} style={styles.prodCard}>
                      <Text style={styles.prodName}>{p.name}</Text>
                      <Text style={styles.prodDesc}>
                        Requested: {p.requested_qty} {p.price_unit} / Min: {p.min_quantity}{" "}
                        {p.price_unit} · Decision: {p.decision_status}
                      </Text>
                      <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                        {p.threshold_reached ? (
                          <Pressable
                            style={[styles.decBtn, { backgroundColor: THEME.success }]}
                            onPress={() => void handleProductDecision(p, "CONFIRM")}
                          >
                            <Text style={styles.decBtnText}>Confirm</Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            style={[styles.decBtn, { backgroundColor: THEME.warning }]}
                            onPress={() =>
                              void handleProductDecision(p, "PROCEED_BELOW_THRESHOLD")
                            }
                          >
                            <Text style={styles.decBtnText}>Proceed Anyway</Text>
                          </Pressable>
                        )}
                        <Pressable
                          style={[styles.decBtn, { backgroundColor: THEME.danger }]}
                          onPress={() => void handleProductDecision(p, "CANCEL")}
                        >
                          <Text style={styles.decBtnText}>Cancel Product</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))}

                  <Text style={[styles.sectionHeading, { marginTop: 16 }]}>Campaign Status</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {STATUS_STEPS.map((st) => (
                      <Pressable
                        key={st}
                        onPress={() => void handleStatusChange(st)}
                        style={[styles.chip, selected.status === st && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, selected.status === st && { color: "#FFFFFF" }]}>
                          {st.replace(/_/g, " ")}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </>
              ) : null}

              {detailTab === "summary" && isAdmin ? (
                <>
                  <Text style={styles.sectionHeading}>Consolidated Shopping List</Text>
                  <View style={styles.prodCard}>
                    {selected.products.map((p) => (
                      <View key={p.id} style={styles.sumRow}>
                        <Text style={styles.sumName}>{p.name}</Text>
                        <Text style={styles.sumQty}>
                          {p.requested_qty} {p.price_unit}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <Text style={[styles.sectionHeading, { marginTop: 14 }]}>
                    Resident Orders ({summaryOrders.length})
                  </Text>
                  {summaryOrders.map((o) => (
                    <View key={o.id} style={styles.prodCard}>
                      <Text style={styles.prodName}>
                        {o.resident_name} · ₹{o.total_amount}
                      </Text>
                      {o.items.map((it, idx) => (
                        <Text key={idx} style={styles.prodDesc}>
                          • {it.name}: {it.quantity} {it.unit} (₹{it.amount})
                        </Text>
                      ))}
                      <View style={{ flexDirection: "row", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
                        <Pressable
                          style={[
                            styles.chip,
                            o.status === "DELIVERED" && { backgroundColor: THEME.success },
                          ]}
                          onPress={() =>
                            void handleOrderUpdate(o.id, {
                              status: o.status === "DELIVERED" ? "ACTIVE" : "DELIVERED",
                            })
                          }
                        >
                          <Text
                            style={[
                              styles.chipText,
                              o.status === "DELIVERED" && { color: "#FFFFFF" },
                            ]}
                          >
                            {o.status === "DELIVERED" ? "Delivered ✓" : "Mark Delivered"}
                          </Text>
                        </Pressable>
                        {(["PENDING", "PAID", "REFUNDED"] as const).map((ps) => (
                          <Pressable
                            key={ps}
                            style={[
                              styles.chip,
                              o.payment_status === ps && styles.chipActive,
                            ]}
                            onPress={() =>
                              void handleOrderUpdate(o.id, { payment_status: ps })
                            }
                          >
                            <Text
                              style={[
                                styles.chipText,
                                o.payment_status === ps && { color: "#FFFFFF" },
                              ]}
                            >
                              {ps}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  ))}
                </>
              ) : null}
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>

      {/* Admin Create Campaign 3-Step Wizard */}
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
            <Text style={styles.modalTitle}>Step {step}/3 · New Campaign</Text>
            <View style={{ width: 44 }} />
          </View>

          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            {step === 1 ? (
              <>
                <Text style={styles.label}>Campaign Title *</Text>
                <TextInput
                  style={styles.input}
                  value={campTitle}
                  onChangeText={setCampTitle}
                  placeholder="e.g. January Fresh Produce Bulk Buy"
                  placeholderTextColor={THEME.textMuted}
                />
                <Text style={styles.label}>Description</Text>
                <TextInput
                  style={styles.input}
                  value={campDesc}
                  onChangeText={setCampDesc}
                  placeholder="Collective society purchase for better rates"
                  placeholderTextColor={THEME.textMuted}
                />

                <Text style={[styles.sectionHeading, { marginTop: 16 }]}>
                  Products ({draftProducts.length})
                </Text>
                {draftProducts.map((dp, idx) => (
                  <View key={idx} style={styles.prodCard}>
                    <Pressable style={styles.imgPickerSmall} onPress={() => void pickProdImage(idx)}>
                      {dp.pickedUri ? (
                        <Image source={{ uri: dp.pickedUri }} style={styles.fullImg} resizeMode="cover" />
                      ) : (
                        <Text style={{ fontSize: 12, color: THEME.primary, fontWeight: "700" }}>
                          + Upload Product Image
                        </Text>
                      )}
                    </Pressable>
                    <TextInput
                      style={[styles.input, { marginTop: 8 }]}
                      value={dp.name}
                      onChangeText={(v) =>
                        setDraftProducts((p) => p.map((x, i) => (i === idx ? { ...x, name: v } : x)))
                      }
                      placeholder="Product name (e.g. Fresh Onion)"
                      placeholderTextColor={THEME.textMuted}
                    />
                    <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        value={dp.price}
                        onChangeText={(v) =>
                          setDraftProducts((p) => p.map((x, i) => (i === idx ? { ...x, price: v } : x)))
                        }
                        keyboardType="numeric"
                        placeholder="Price (₹)"
                        placeholderTextColor={THEME.textMuted}
                      />
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        value={dp.min_quantity}
                        onChangeText={(v) =>
                          setDraftProducts((p) =>
                            p.map((x, i) => (i === idx ? { ...x, min_quantity: v } : x)),
                          )
                        }
                        keyboardType="numeric"
                        placeholder="Min qty (e.g. 50)"
                        placeholderTextColor={THEME.textMuted}
                      />
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 8 }}>
                      {PRICE_UNITS.map((u) => (
                        <Pressable
                          key={u}
                          onPress={() =>
                            setDraftProducts((p) =>
                              p.map((x, i) => (i === idx ? { ...x, price_unit: u } : x)),
                            )
                          }
                          style={[styles.chip, dp.price_unit === u && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, dp.price_unit === u && { color: "#FFFFFF" }]}>
                            /{u}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 6 }}>
                      {PRODUCT_CATEGORIES.map((cat) => (
                        <Pressable
                          key={cat}
                          onPress={() =>
                            setDraftProducts((p) =>
                              p.map((x, i) => (i === idx ? { ...x, category: cat } : x)),
                            )
                          }
                          style={[styles.chip, dp.category === cat && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, dp.category === cat && { color: "#FFFFFF" }]}>
                            {cat}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  </View>
                ))}
                <Pressable
                  style={styles.addProdBtn}
                  onPress={() => setDraftProducts((p) => [...p, emptyProduct()])}
                >
                  <Ionicons name="add-circle-outline" size={18} color={THEME.primary} />
                  <Text style={styles.addProdText}>Add Another Product</Text>
                </Pressable>
                <Pressable style={styles.primaryBtn} onPress={() => setStep(2)}>
                  <Text style={styles.primaryBtnText}>Next: Configure Dates →</Text>
                </Pressable>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <Text style={styles.label}>Order Opening Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  value={openDate}
                  onChangeText={setOpenDate}
                  placeholder="2026-12-28"
                  placeholderTextColor={THEME.textMuted}
                />
                <Text style={styles.label}>Order Closing Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  value={closeDate}
                  onChangeText={setCloseDate}
                  placeholder="2027-01-03"
                  placeholderTextColor={THEME.textMuted}
                />
                <Text style={styles.label}>Purchase Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  value={purchaseDate}
                  onChangeText={setPurchaseDate}
                  placeholder="2027-01-04"
                  placeholderTextColor={THEME.textMuted}
                />
                <Text style={styles.label}>Expected Delivery Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  value={deliveryDate}
                  onChangeText={setDeliveryDate}
                  placeholder="2027-01-05"
                  placeholderTextColor={THEME.textMuted}
                />
                <View style={{ flexDirection: "row", gap: 10, marginTop: 18 }}>
                  <Pressable style={[styles.secondaryBtn, { flex: 1 }]} onPress={() => setStep(1)}>
                    <Text style={styles.secondaryBtnText}>← Back</Text>
                  </Pressable>
                  <Pressable style={[styles.primaryBtn, { flex: 2, marginTop: 0 }]} onPress={() => setStep(3)}>
                    <Text style={styles.primaryBtnText}>Review & Publish →</Text>
                  </Pressable>
                </View>
              </>
            ) : null}

            {step === 3 ? (
              <>
                <View style={styles.prodCard}>
                  <Text style={styles.prodName}>{campTitle || "Untitled Campaign"}</Text>
                  <Text style={styles.prodDesc}>
                    Open: {openDate || "Now"} · Close: {closeDate || "TBD"} · Purchase:{" "}
                    {purchaseDate || "TBD"} · Delivery: {deliveryDate || "TBD"}
                  </Text>
                  {draftProducts.map((dp, i) => (
                    <Text key={i} style={styles.prodDesc}>
                      • {dp.name} — ₹{dp.price}/{dp.price_unit} (Min: {dp.min_quantity} {dp.price_unit})
                    </Text>
                  ))}
                </View>
                <Pressable
                  style={[styles.primaryBtn, savingCamp && { opacity: 0.7 }]}
                  disabled={savingCamp}
                  onPress={() => void handlePublishCampaign(true)}
                >
                  {savingCamp ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Publish & Notify Residents</Text>
                  )}
                </Pressable>
                <Pressable
                  style={[styles.secondaryBtn, { marginTop: 10 }]}
                  disabled={savingCamp}
                  onPress={() => void handlePublishCampaign(false)}
                >
                  <Text style={styles.secondaryBtnText}>Save as Draft</Text>
                </Pressable>
                <Pressable style={[styles.secondaryBtn, { marginTop: 10 }]} onPress={() => setStep(2)}>
                  <Text style={styles.secondaryBtnText}>← Back</Text>
                </Pressable>
              </>
            ) : null}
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
    paddingVertical: 10,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: THEME.surfaceAlt,
  },
  chipActive: { backgroundColor: THEME.primary },
  chipText: { fontSize: 12, fontWeight: "700", color: THEME.text },
  createBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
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
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: THEME.primarySubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  campTitle: { fontSize: 15, fontWeight: "800", color: THEME.text },
  campMeta: { fontSize: 12, color: THEME.textMuted, marginTop: 1 },
  statusBadge: {
    backgroundColor: THEME.primarySubtle,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusText: { fontSize: 10, fontWeight: "700", color: THEME.primary },
  dateLine: { fontSize: 11, color: THEME.textMuted, marginTop: 8 },
  miniProd: { marginTop: 10 },
  miniProdRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  miniProdName: { fontSize: 12, fontWeight: "600", color: THEME.text, flex: 1 },
  miniPct: { fontSize: 11, fontWeight: "700" },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: THEME.surfaceAlt,
    overflow: "hidden",
    marginTop: 4,
  },
  progressFill: { height: "100%", borderRadius: 4 },
  progressLabel: { fontSize: 11, color: THEME.textMuted, marginTop: 4 },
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
  modalBody: { padding: 16, paddingBottom: 40 },
  subTabBar: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  subTab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: THEME.surfaceAlt,
  },
  subTabActive: { backgroundColor: THEME.primary },
  subTabText: { fontSize: 12, fontWeight: "700", color: THEME.text },
  detailMeta: { fontSize: 12, color: THEME.textMuted, marginBottom: 10 },
  prodCard: {
    backgroundColor: THEME.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 12,
    marginBottom: 10,
  },
  prodImg: { width: "100%", height: 140, borderRadius: 10, marginBottom: 8 },
  prodHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  prodName: { fontSize: 15, fontWeight: "700", color: THEME.text },
  prodPrice: { fontSize: 12, color: THEME.primary, fontWeight: "700", marginTop: 1 },
  prodDesc: { fontSize: 12, color: THEME.textMuted, marginTop: 4 },
  pillSmall: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillSmallText: { fontSize: 10, fontWeight: "700" },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: THEME.border,
  },
  qtyLabel: { fontSize: 13, fontWeight: "600", color: THEME.text },
  stepper: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: THEME.primarySubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyValue: { fontSize: 15, fontWeight: "800", color: THEME.text, minWidth: 24, textAlign: "center" },
  primaryBtn: {
    backgroundColor: THEME.primary,
    borderRadius: 12,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  secondaryBtn: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { color: THEME.text, fontSize: 14, fontWeight: "700" },
  decBtn: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  decBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  sectionHeading: { fontSize: 14, fontWeight: "800", color: THEME.text, marginBottom: 8 },
  sumRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: THEME.border,
  },
  sumName: { fontSize: 13, color: THEME.text, fontWeight: "600" },
  sumQty: { fontSize: 13, color: THEME.primary, fontWeight: "700" },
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
  imgPickerSmall: {
    height: 80,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: THEME.border,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: THEME.surfaceAlt,
  },
  fullImg: { width: "100%", height: "100%" },
  addProdBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: THEME.primarySubtle,
    marginTop: 4,
  },
  addProdText: { fontSize: 13, fontWeight: "700", color: THEME.primary },
});
