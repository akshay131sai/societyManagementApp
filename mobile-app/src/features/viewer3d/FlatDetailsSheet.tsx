import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { useAppTheme, type ResolvedTheme } from "../../ThemeContext";
import { getFlatColor, getOccupancyLabel } from "./constants";
import { fetchFlatDetail } from "./data";
import type {
  AmenityItem,
  FlatDetailApiResponse,
  FlatUnitModel,
  ParkingSlotItem,
} from "./types";

const SCREEN_H = Dimensions.get("window").height;
const SHEET_MAX_H = Math.min(SCREEN_H * 0.68, 560);

interface FlatDetailsSheetProps {
  flat: FlatUnitModel | null;
  parkingSlots: ParkingSlotItem[];
  amenities: AmenityItem[];
  onClose: () => void;
}

export function FlatDetailsSheet({
  flat,
  parkingSlots,
  amenities,
  onClose,
}: FlatDetailsSheetProps) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [detail, setDetail] = useState<FlatDetailApiResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const translateY = useSharedValue(SHEET_MAX_H + 60);

  useEffect(() => {
    if (flat) {
      translateY.value = withSpring(0, { damping: 24, stiffness: 210, mass: 0.9 });
      setLoadingDetail(true);
      setDetail(null);
      let cancelled = false;
      fetchFlatDetail(flat.id)
        .then((res) => {
          if (!cancelled) setDetail(res);
        })
        .finally(() => {
          if (!cancelled) setLoadingDetail(false);
        });
      return () => {
        cancelled = true;
      };
    }
    translateY.value = withTiming(SHEET_MAX_H + 60, { duration: 220 });
    return undefined;
  }, [flat, translateY]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .onUpdate((e) => {
          if (e.translationY > 0) {
            translateY.value = e.translationY;
          }
        })
        .onEnd((e) => {
          if (e.translationY > 110 || e.velocityY > 700) {
            translateY.value = withTiming(SHEET_MAX_H + 60, { duration: 200 }, () => {
              runOnJS(onClose)();
            });
          } else {
            translateY.value = withSpring(0, { damping: 22, stiffness: 220 });
          }
        }),
    [onClose, translateY],
  );

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  if (!flat) return null;

  const statusColor = getFlatColor(flat.occupancyStatus, false);
  const statusLabel = getOccupancyLabel(flat.occupancyStatus);
  const carpetArea =
    detail?.carpet_area_sqft !== undefined && detail?.carpet_area_sqft !== null
      ? Number(detail.carpet_area_sqft)
      : flat.carpetAreaSqft;
  const builtUpArea =
    detail?.area_sqft !== undefined && detail?.area_sqft !== null
      ? Number(detail.area_sqft)
      : flat.areaSqft;
  const maintenanceOverride =
    detail?.base_maintenance_override !== undefined
      ? detail.base_maintenance_override
      : flat.baseMaintenanceOverride;
  const notes = detail?.notes ?? flat.notes;
  const residents = detail?.residents ?? [];

  return (
    <Animated.View style={[styles.sheet, animStyle]}>
      <GestureDetector gesture={panGesture}>
        <View style={styles.handleWrap}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.flatHeading}>Flat {flat.flatNumber}</Text>
              <Text style={styles.subHeading}>
                {flat.buildingName}
                {flat.blockName ? ` · ${flat.blockName}` : ""} · {flat.floorName}
              </Text>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: `${statusColor}22` }]}>
              <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
              <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={10}
              accessibilityLabel="Close flat details"
            >
              <Ionicons name="close" size={20} color={theme.textMuted} />
            </Pressable>
          </View>
        </View>
      </GestureDetector>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Core real specs */}
        <View style={styles.specGrid}>
          <SpecTile
            icon="business-outline"
            label="Tower"
            value={flat.buildingName}
            styles={styles}
            theme={theme}
          />
          <SpecTile
            icon="layers-outline"
            label="Floor"
            value={`${flat.floorName} (#${flat.floorNumber})`}
            styles={styles}
            theme={theme}
          />
          {flat.flatType ? (
            <SpecTile
              icon="bed-outline"
              label="Configuration"
              value={flat.flatType}
              styles={styles}
              theme={theme}
            />
          ) : null}
          <SpecTile
            icon="resize-outline"
            label="Built-up Area"
            value={`${builtUpArea.toLocaleString("en-IN")} sq.ft`}
            styles={styles}
            theme={theme}
          />
          {carpetArea ? (
            <SpecTile
              icon="grid-outline"
              label="Carpet Area"
              value={`${carpetArea.toLocaleString("en-IN")} sq.ft`}
              styles={styles}
              theme={theme}
            />
          ) : null}
          {maintenanceOverride !== null && maintenanceOverride !== undefined ? (
            <SpecTile
              icon="receipt-outline"
              label="Base Maintenance"
              value={`₹${Number(maintenanceOverride).toLocaleString("en-IN")}`}
              styles={styles}
              theme={theme}
            />
          ) : null}
        </View>

        {/* Parking linked to this flat */}
        {parkingSlots.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Parking ({parkingSlots.length})</Text>
            {parkingSlots.map((slot) => (
              <View key={slot.id} style={styles.infoRow}>
                <Ionicons name="car-sport-outline" size={16} color={theme.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Slot {slot.slot_number}</Text>
                  <Text style={styles.rowSub}>
                    {slot.slot_type.replace(/_/g, " ")}
                    {slot.level ? ` · ${slot.level}` : ""}
                    {slot.is_covered !== undefined
                      ? ` · ${slot.is_covered ? "Covered" : "Open"}`
                      : ""}
                  </Text>
                </View>
                {slot.monthly_charge !== undefined && slot.monthly_charge !== null ? (
                  <Text style={styles.rowValue}>
                    ₹{Number(slot.monthly_charge).toLocaleString("en-IN")}/mo
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        {/* Residents (live from GET /flats/{id}) */}
        {loadingDetail ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={theme.primary} />
            <Text style={styles.rowSub}>Loading flat records…</Text>
          </View>
        ) : residents.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Residents ({residents.length})</Text>
            {residents.map((r) => (
              <View key={r.id} style={styles.infoRow}>
                <Ionicons name="person-outline" size={16} color={theme.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>
                    {r.full_name}
                    {r.is_primary ? " (Primary)" : ""}
                  </Text>
                  <Text style={styles.rowSub}>{r.resident_type.replace(/_/g, " ")}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : flat.residentCount > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Residents</Text>
            <Text style={styles.rowSub}>{flat.residentCount} registered resident(s)</Text>
          </View>
        ) : null}

        {/* Notes */}
        {notes ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Notes</Text>
            <Text style={styles.notesText}>{notes}</Text>
          </View>
        ) : null}

        {/* Society amenities */}
        {amenities.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Society Amenities ({amenities.length})</Text>
            <View style={styles.amenityWrap}>
              {amenities.slice(0, 12).map((a) => (
                <View key={a.id} style={styles.amenityPill}>
                  <Ionicons name="leaf-outline" size={12} color={theme.primary} />
                  <Text style={styles.amenityText}>{a.name}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Transparent data availability note */}
        <View style={styles.noteBox}>
          <Ionicons name="information-circle-outline" size={15} color={theme.textMuted} />
          <Text style={styles.noteText}>
            Showing only recorded society data for this flat. Optional sales fields
            (price, facing, balcony area, floor plan, documents) appear automatically
            when configured in the backend.
          </Text>
        </View>
      </ScrollView>
    </Animated.View>
  );
}

function SpecTile({
  icon,
  label,
  value,
  styles,
  theme,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  styles: ReturnType<typeof makeStyles>;
  theme: ResolvedTheme;
}) {
  return (
    <View style={styles.specTile}>
      <View style={styles.specLabelRow}>
        <Ionicons name={icon} size={13} color={theme.primary} />
        <Text style={styles.specLabel}>{label}</Text>
      </View>
      <Text style={styles.specValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    sheet: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      maxHeight: SHEET_MAX_H,
      backgroundColor: theme.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderWidth: 1,
      borderBottomWidth: 0,
      borderColor: theme.border,
      shadowColor: "#000",
      shadowOpacity: 0.22,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: -4 },
      elevation: 16,
      zIndex: 40,
    },
    handleWrap: {
      paddingTop: 10,
      paddingHorizontal: 16,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    handle: {
      alignSelf: "center",
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.border,
      marginBottom: 10,
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    flatHeading: {
      fontSize: 19,
      fontWeight: "800",
      color: theme.text,
    },
    subHeading: {
      fontSize: 12,
      color: theme.textMuted,
      marginTop: 1,
    },
    statusBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
    },
    statusDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    statusText: {
      fontSize: 11,
      fontWeight: "700",
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: theme.surfaceAlt,
      alignItems: "center",
      justifyContent: "center",
    },
    scroll: {
      flexGrow: 0,
    },
    scrollContent: {
      padding: 16,
      paddingBottom: 28,
      gap: 12,
    },
    specGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    specTile: {
      width: "48.5%",
      backgroundColor: theme.surfaceAlt,
      borderRadius: Math.max(8, theme.radius - 2),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 10,
    },
    specLabelRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      marginBottom: 3,
    },
    specLabel: {
      fontSize: 11,
      color: theme.textMuted,
      fontWeight: "600",
    },
    specValue: {
      fontSize: 13,
      fontWeight: "700",
      color: theme.text,
    },
    section: {
      gap: 8,
    },
    sectionTitle: {
      fontSize: 12,
      fontWeight: "700",
      color: theme.textMuted,
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    infoRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: theme.surfaceAlt,
      borderRadius: Math.max(8, theme.radius - 2),
      borderWidth: 1,
      borderColor: theme.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    rowTitle: { fontSize: 13, fontWeight: "700", color: theme.text },
    rowSub: { fontSize: 11, color: theme.textMuted, marginTop: 1 },
    rowValue: { fontSize: 12, fontWeight: "700", color: theme.primary },
    loadingRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
    notesText: {
      fontSize: 13,
      color: theme.text,
      lineHeight: 19,
      backgroundColor: theme.surfaceAlt,
      borderRadius: Math.max(8, theme.radius - 2),
      padding: 10,
      borderWidth: 1,
      borderColor: theme.border,
    },
    amenityWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
    },
    amenityPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.primarySubtle,
    },
    amenityText: { fontSize: 11, fontWeight: "600", color: theme.primary },
    noteBox: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 7,
      backgroundColor: theme.surfaceAlt,
      borderRadius: Math.max(8, theme.radius - 2),
      padding: 10,
      borderWidth: 1,
      borderColor: theme.border,
    },
    noteText: { flex: 1, fontSize: 11, color: theme.textMuted, lineHeight: 16 },
  });
