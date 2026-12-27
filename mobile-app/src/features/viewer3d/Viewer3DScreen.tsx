import { Ionicons } from "@expo/vector-icons";
import { Canvas } from "@react-three/fiber/native";
import React, {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { useAppTheme, type ResolvedTheme } from "../../ThemeContext";
import { getComplexPose, getFlatPose, getFloorPose, getTowerPose } from "./camera";
import { CameraRig, type OrbitControlState } from "./CameraRig";
import { ComplexEnvironment } from "./ComplexEnvironment";
import { OCCUPANCY_COLORS, getFlatColor } from "./constants";
import { loadComplex3DData } from "./data";
import { FlatDetailsSheet } from "./FlatDetailsSheet";
import { TowerMesh } from "./TowerMesh";
import type {
  CameraPose,
  ComplexDataModel,
  FlatUnitModel,
  FloorModel,
  ProjectedLabel,
  TowerModel,
  ViewLevel,
} from "./types";

/* -------------------------------------------------------------------------- */
/* Error Boundary for WebGL / OpenGL ES contexts                              */
/* -------------------------------------------------------------------------- */

class CanvasErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

/* -------------------------------------------------------------------------- */
/* Main 3D View Screen                                                        */
/* -------------------------------------------------------------------------- */

export function Viewer3DScreen() {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [data, setData] = useState<ComplexDataModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Navigation hierarchy state (preserves selected tower/floor when stepping back)
  const [viewLevel, setViewLevel] = useState<ViewLevel>("complex");
  const [selectedTowerId, setSelectedTowerId] = useState<string | null>(null);
  const [selectedFloorId, setSelectedFloorId] = useState<string | null>(null);
  const [selectedFlatId, setSelectedFlatId] = useState<string | null>(null);
  const [sheetFlat, setSheetFlat] = useState<FlatUnitModel | null>(null);

  // Search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState("");

  // Projected native tower labels (throttled updates from CameraRig)
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);

  // Smooth camera transition trigger
  const [desiredPose, setDesiredPose] = useState<CameraPose>(() => getComplexPose(null));
  const [poseVersion, setPoseVersion] = useState(0);

  // Shared mutable orbit gesture ref (never triggers React renders during drag/pinch!)
  const orbitRef = useRef<OrbitControlState>({
    pendingRotateX: 0,
    pendingRotateY: 0,
    pendingZoomScale: 1,
    pendingPanX: 0,
    pendingPanY: 0,
    userInteracting: false,
  });

  const lastPanXRef = useRef(0);
  const lastPanYRef = useRef(0);
  const lastPinchScaleRef = useRef(1);

  const pushPose = useCallback((pose: CameraPose) => {
    setDesiredPose(pose);
    setPoseVersion((v) => v + 1);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const model = await loadComplex3DData();
      setData(model);
      pushPose(getComplexPose(model));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load 3D complex data.");
    } finally {
      setLoading(false);
    }
  }, [pushPose]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Resolved selected entities
  const selectedTower = useMemo(
    () => data?.towers.find((t) => t.id === selectedTowerId) ?? null,
    [data, selectedTowerId],
  );
  const selectedFloor = useMemo(
    () => selectedTower?.floors.find((f) => f.id === selectedFloorId) ?? null,
    [selectedTower, selectedFloorId],
  );
  const selectedFlat = useMemo(
    () => (selectedFlatId ? data?.flatsById.get(selectedFlatId) ?? null : null),
    [data, selectedFlatId],
  );

  // Search matches across all flats
  const searchResults = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q || !data) return [];
    const results: FlatUnitModel[] = [];
    for (const flat of data.flatsById.values()) {
      if (
        flat.flatNumber.toLowerCase().includes(q) ||
        flat.buildingName.toLowerCase().includes(q) ||
        (flat.flatType ?? "").toLowerCase().includes(q)
      ) {
        results.push(flat);
        if (results.length >= 12) break;
      }
    }
    return results;
  }, [searchText, data]);

  // Hierarchy navigation handlers
  const goToComplex = useCallback(() => {
    setViewLevel("complex");
    setSheetFlat(null);
    pushPose(getComplexPose(data));
  }, [data, pushPose]);

  const handleSelectTower = useCallback(
    (tower: TowerModel, enterImmediately = false) => {
      if (viewLevel === "complex" && selectedTowerId === tower.id && !enterImmediately) {
        // Second tap enters tower close-up
        setViewLevel("tower");
        setSelectedFloorId(null);
        setSelectedFlatId(null);
        setSheetFlat(null);
        pushPose(getTowerPose(tower));
        return;
      }
      setSelectedTowerId(tower.id);
      if (enterImmediately) {
        setViewLevel("tower");
        setSelectedFloorId(null);
        setSelectedFlatId(null);
        setSheetFlat(null);
        pushPose(getTowerPose(tower));
      } else {
        setViewLevel("complex");
        pushPose(getTowerPose(tower));
      }
    },
    [viewLevel, selectedTowerId, pushPose],
  );

  const handleExploreTower = useCallback(
    (tower: TowerModel) => {
      setSelectedTowerId(tower.id);
      setViewLevel("tower");
      setSelectedFlatId(null);
      setSheetFlat(null);
      pushPose(getTowerPose(tower));
    },
    [pushPose],
  );

  const handleSelectFloor = useCallback(
    (tower: TowerModel, floor: FloorModel) => {
      setSelectedTowerId(tower.id);
      setSelectedFloorId(floor.id);
      setSelectedFlatId(null);
      setSheetFlat(null);
      setViewLevel("floor");
      pushPose(getFloorPose(tower, floor));
    },
    [pushPose],
  );

  const handleSelectFlat = useCallback(
    (tower: TowerModel, floor: FloorModel, flat: FlatUnitModel) => {
      setSelectedTowerId(tower.id);
      setSelectedFloorId(floor.id);
      setSelectedFlatId(flat.id);
      setSheetFlat(flat);
      setViewLevel("flat");
      pushPose(getFlatPose(tower, floor, flat));
    },
    [pushPose],
  );

  const handleJumpToFlat = useCallback(
    (flat: FlatUnitModel) => {
      if (!data) return;
      const tower = data.towers.find((t) => t.id === flat.buildingId);
      const floor = tower?.floors.find((f) => f.id === flat.floorId);
      if (tower && floor) {
        setSearchOpen(false);
        setSearchText("");
        handleSelectFlat(tower, floor, flat);
      }
    },
    [data, handleSelectFlat],
  );

  const handleBack = useCallback(() => {
    if (viewLevel === "flat" && selectedTower && selectedFloor) {
      setSheetFlat(null);
      setViewLevel("floor");
      pushPose(getFloorPose(selectedTower, selectedFloor));
      return;
    }
    if (viewLevel === "floor" && selectedTower) {
      setSheetFlat(null);
      setViewLevel("tower");
      pushPose(getTowerPose(selectedTower));
      return;
    }
    if (viewLevel === "tower") {
      setSheetFlat(null);
      setViewLevel("complex");
      pushPose(getComplexPose(data));
    }
  }, [viewLevel, selectedTower, selectedFloor, data, pushPose]);

  const handleCloseSheet = useCallback(() => {
    setSheetFlat(null);
    if (viewLevel === "flat" && selectedTower && selectedFloor) {
      setViewLevel("floor");
      pushPose(getFloorPose(selectedTower, selectedFloor));
    }
  }, [viewLevel, selectedTower, selectedFloor, pushPose]);

  // Multi-touch Gesture Handler (1-finger orbit, 2-finger pan, 2-finger pinch zoom)
  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .minDistance(6)
      .maxPointers(2)
      .runOnJS(true)
      .onStart((e) => {
        lastPanXRef.current = e.translationX;
        lastPanYRef.current = e.translationY;
        orbitRef.current.userInteracting = true;
      })
      .onUpdate((e) => {
        const dx = e.translationX - lastPanXRef.current;
        const dy = e.translationY - lastPanYRef.current;
        lastPanXRef.current = e.translationX;
        lastPanYRef.current = e.translationY;

        if (e.numberOfPointers >= 2) {
          orbitRef.current.pendingPanX += dx;
          orbitRef.current.pendingPanY += dy;
        } else {
          orbitRef.current.pendingRotateX += dx * 0.0085;
          orbitRef.current.pendingRotateY += dy * 0.0075;
        }
      })
      .onEnd(() => {
        orbitRef.current.userInteracting = false;
      });

    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onStart(() => {
        lastPinchScaleRef.current = 1;
        orbitRef.current.userInteracting = true;
      })
      .onUpdate((e) => {
        const deltaScale = lastPinchScaleRef.current / Math.max(0.05, e.scale);
        lastPinchScaleRef.current = e.scale;
        orbitRef.current.pendingZoomScale *= deltaScale;
      })
      .onEnd(() => {
        lastPinchScaleRef.current = 1;
        orbitRef.current.userInteracting = false;
      });

    return Gesture.Simultaneous(pan, pinch);
  }, []);

  // Parking slots for the selected flat in the sheet
  const sheetParking = useMemo(() => {
    if (!sheetFlat || !data) return [];
    const byId = data.parkingByFlatId.get(sheetFlat.id) ?? [];
    if (byId.length > 0) return byId;
    return data.parkingByFlatNumber.get(sheetFlat.flatNumber.trim().toLowerCase()) ?? [];
  }, [sheetFlat, data]);

  // Background sky / fog tuned to active theme
  const skyColor = theme.isDark ? "#0A1020" : "#DCE9F8";

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={styles.loadingText}>Building 3D apartment complex…</Text>
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={styles.center}>
        <Ionicons name="cube-outline" size={40} color={theme.textMuted} />
        <Text style={styles.errorTitle}>Unable to load 3D view</Text>
        <Text style={styles.errorSub}>{error ?? "No structure data available."}</Text>
        <Pressable style={styles.retryBtn} onPress={() => void loadData()}>
          <Text style={styles.retryText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  if (data.towers.length === 0) {
    return (
      <View style={styles.center}>
        <Ionicons name="business-outline" size={40} color={theme.textMuted} />
        <Text style={styles.errorTitle}>No buildings configured yet</Text>
        <Text style={styles.errorSub}>
          Add buildings, floors, and flats in Structure to explore them in 3D.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: skyColor }]}>
      {/* Interactive 3D Viewport */}
      <GestureDetector gesture={gesture}>
        <View style={styles.canvasWrap}>
          <CanvasErrorBoundary
            fallback={
              <View style={styles.center}>
                <Ionicons name="warning-outline" size={38} color={theme.warning} />
                <Text style={styles.errorTitle}>3D rendering unavailable on this device</Text>
                <Text style={styles.errorSub}>
                  Hardware OpenGL ES acceleration is required. Please open on a physical
                  Android or iOS device in Expo Go.
                </Text>
              </View>
            }
          >
            <Canvas
              camera={{
                fov: 44,
                near: 0.5,
                far: 320,
                position: [desiredPose.position.x, desiredPose.position.y, desiredPose.position.z],
              }}
              gl={{ antialias: true, powerPreference: "high-performance" }}
              onCreated={({ gl }) => {
                gl.setClearColor(skyColor);
              }}
            >
              <color attach="background" args={[skyColor]} />
              <fog attach="fog" args={[skyColor, 65, 195]} />

              {/* Balanced daylight / night lighting */}
              <hemisphereLight
                args={[
                  theme.isDark ? "#93C5FD" : "#FFFFFF",
                  theme.isDark ? "#0F172A" : "#94A3B8",
                  theme.isDark ? 0.65 : 0.95,
                ]}
              />
              <directionalLight
                position={[35, 58, 28]}
                intensity={theme.isDark ? 0.85 : 1.35}
                color={theme.isDark ? "#DBEAFE" : "#FFFBEB"}
              />
              <directionalLight
                position={[-28, 22, -24]}
                intensity={theme.isDark ? 0.45 : 0.4}
                color="#93C5FD"
              />

              <CameraRig
                desiredPose={desiredPose}
                poseVersion={poseVersion}
                orbitRef={orbitRef}
                towers={data.towers}
                viewLevel={viewLevel}
                onLabelsProjected={setLabels}
              />

              <ComplexEnvironment
                towers={data.towers}
                siteRadius={data.siteRadius}
                isDark={theme.isDark}
              />

              {data.towers.map((tower) => (
                <TowerMesh
                  key={tower.id}
                  tower={tower}
                  viewLevel={viewLevel}
                  isSelectedTower={selectedTowerId === tower.id}
                  selectedFloorId={selectedFloorId}
                  selectedFlatId={selectedFlatId}
                  isDark={theme.isDark}
                  onSelectTower={(t) => handleSelectTower(t, false)}
                  onSelectFloor={handleSelectFloor}
                  onSelectFlat={handleSelectFlat}
                />
              ))}
            </Canvas>
          </CanvasErrorBoundary>
        </View>
      </GestureDetector>

      {/* Projected Native Tower Labels (Complex Overview) */}
      {viewLevel === "complex"
        ? labels.map((lbl) => {
            if (!lbl.visible) return null;
            const tower = data.towers.find((t) => t.id === lbl.id);
            if (!tower) return null;
            const isSel = selectedTowerId === tower.id;
            return (
              <Pressable
                key={lbl.id}
                onPress={() => handleSelectTower(tower, isSel)}
                style={[
                  styles.worldLabel,
                  {
                    left: lbl.x - 52,
                    top: lbl.y - 22,
                    borderColor: isSel ? tower.accentColor : theme.border,
                    backgroundColor: isSel ? tower.accentColor : `${theme.surface}E8`,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.worldLabelText,
                    { color: isSel ? "#FFFFFF" : theme.text },
                  ]}
                  numberOfLines={1}
                >
                  {lbl.text}
                </Text>
                {lbl.subtext ? (
                  <Text
                    style={[
                      styles.worldLabelSub,
                      { color: isSel ? "#FFFFFFCC" : theme.textMuted },
                    ]}
                  >
                    {lbl.subtext}
                  </Text>
                ) : null}
              </Pressable>
            );
          })
        : null}

      {/* Top Floating Controls: Back, Breadcrumb, Search, Reset */}
      <View style={styles.topOverlay} pointerEvents="box-none">
        <View style={styles.topRow}>
          {viewLevel !== "complex" ? (
            <Pressable style={styles.iconCircle} onPress={handleBack} accessibilityLabel="Back">
              <Ionicons name="arrow-back" size={19} color={theme.text} />
            </Pressable>
          ) : null}

          <View style={styles.breadcrumbPill}>
            <Pressable onPress={goToComplex}>
              <Text
                style={[
                  styles.crumbText,
                  viewLevel === "complex" && { color: theme.primary, fontWeight: "700" },
                ]}
              >
                Complex
              </Text>
            </Pressable>
            {selectedTower && viewLevel !== "complex" ? (
              <>
                <Text style={styles.crumbSep}>›</Text>
                <Pressable onPress={() => handleExploreTower(selectedTower)}>
                  <Text
                    style={[
                      styles.crumbText,
                      viewLevel === "tower" && { color: theme.primary, fontWeight: "700" },
                    ]}
                    numberOfLines={1}
                  >
                    {selectedTower.code}
                  </Text>
                </Pressable>
              </>
            ) : null}
            {selectedFloor && (viewLevel === "floor" || viewLevel === "flat") ? (
              <>
                <Text style={styles.crumbSep}>›</Text>
                <Text
                  style={[
                    styles.crumbText,
                    viewLevel === "floor" && { color: theme.primary, fontWeight: "700" },
                  ]}
                >
                  F{selectedFloor.number}
                </Text>
              </>
            ) : null}
            {selectedFlat && viewLevel === "flat" ? (
              <>
                <Text style={styles.crumbSep}>›</Text>
                <Text style={[styles.crumbText, { color: OCCUPANCY_COLORS.SELECTED, fontWeight: "700" }]}>
                  {selectedFlat.flatNumber}
                </Text>
              </>
            ) : null}
          </View>

          <Pressable
            style={styles.iconCircle}
            onPress={() => setSearchOpen((o) => !o)}
            accessibilityLabel="Search flat number"
          >
            <Ionicons name={searchOpen ? "close" : "search"} size={18} color={theme.text} />
          </Pressable>

          <Pressable
            style={styles.iconCircle}
            onPress={goToComplex}
            accessibilityLabel="Reset to overview"
          >
            <Ionicons name="expand-outline" size={18} color={theme.text} />
          </Pressable>
        </View>

        {/* Expandable Flat Search Bar */}
        {searchOpen ? (
          <Animated.View
            entering={FadeIn.duration(160)}
            exiting={FadeOut.duration(140)}
            style={styles.searchCard}
          >
            <View style={styles.searchInputRow}>
              <Ionicons name="search-outline" size={16} color={theme.textMuted} />
              <TextInput
                style={styles.searchInput}
                value={searchText}
                onChangeText={setSearchText}
                placeholder="Search flat number (e.g. A-101, 204)…"
                placeholderTextColor={theme.textMuted}
                autoFocus
              />
              {searchText ? (
                <Pressable onPress={() => setSearchText("")}>
                  <Ionicons name="close-circle" size={16} color={theme.textMuted} />
                </Pressable>
              ) : null}
            </View>
            {searchResults.length > 0 ? (
              <ScrollView style={styles.searchList} keyboardShouldPersistTaps="handled">
                {searchResults.map((flat) => (
                  <Pressable
                    key={flat.id}
                    style={styles.searchItem}
                    onPress={() => handleJumpToFlat(flat)}
                  >
                    <View
                      style={[
                        styles.legendDot,
                        { backgroundColor: getFlatColor(flat.occupancyStatus, false) },
                      ]}
                    />
                    <Text style={styles.searchItemTitle}>Flat {flat.flatNumber}</Text>
                    <Text style={styles.searchItemMeta}>
                      {flat.buildingName} · {flat.floorName}
                      {flat.flatType ? ` · ${flat.flatType}` : ""}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : searchText.trim().length > 0 ? (
              <Text style={styles.searchEmpty}>No flats match "{searchText.trim()}"</Text>
            ) : null}
          </Animated.View>
        ) : null}

        {/* Availability Legend */}
        <View style={styles.legendBar}>
          <LegendDot color={OCCUPANCY_COLORS.VACANT} label="Vacant" styles={styles} />
          <LegendDot color={OCCUPANCY_COLORS.RENTED} label="Rented" styles={styles} />
          <LegendDot color={OCCUPANCY_COLORS.OWNER_OCCUPIED} label="Occupied" styles={styles} />
          <LegendDot color={OCCUPANCY_COLORS.SELECTED} label="Selected" styles={styles} />
        </View>
      </View>

      {/* Right Elevator-Style Floor Selector Rail (Tower View) */}
      {viewLevel === "tower" && selectedTower ? (
        <Animated.View
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(150)}
          style={styles.floorRail}
        >
          <Text style={styles.railTitle}>FLOORS</Text>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {[...selectedTower.floors].reverse().map((floor) => {
              const active = selectedFloorId === floor.id;
              return (
                <Pressable
                  key={floor.id}
                  style={[
                    styles.floorChip,
                    active && { backgroundColor: selectedTower.accentColor, borderColor: selectedTower.accentColor },
                  ]}
                  onPress={() => handleSelectFloor(selectedTower, floor)}
                >
                  <Text style={[styles.floorChipText, active && { color: "#FFFFFF" }]}>
                    {floor.number === 0 ? "G" : floor.number < 0 ? `B${Math.abs(floor.number)}` : floor.number}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>
      ) : null}

      {/* Bottom Floating Tower Info Card (Complex Mode with Tower Selected) */}
      {viewLevel === "complex" && selectedTower ? (
        <Animated.View
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(140)}
          style={styles.bottomCard}
        >
          <View style={styles.bottomCardRow}>
            <View style={[styles.towerSwatch, { backgroundColor: selectedTower.accentColor }]}>
              <Text style={styles.towerSwatchText}>{selectedTower.code}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{selectedTower.name}</Text>
              <Text style={styles.cardSub}>
                {selectedTower.floors.length} floors · {selectedTower.flatCount} flats
              </Text>
              <View style={styles.miniCounts}>
                <Text style={[styles.miniStat, { color: OCCUPANCY_COLORS.VACANT }]}>
                  {selectedTower.vacantCount} Vacant
                </Text>
                <Text style={[styles.miniStat, { color: OCCUPANCY_COLORS.RENTED }]}>
                  {selectedTower.rentedCount} Rented
                </Text>
                <Text style={[styles.miniStat, { color: OCCUPANCY_COLORS.OWNER_OCCUPIED }]}>
                  {selectedTower.occupiedCount} Occupied
                </Text>
              </View>
            </View>
            <Pressable
              style={[styles.exploreBtn, { backgroundColor: selectedTower.accentColor }]}
              onPress={() => handleExploreTower(selectedTower)}
            >
              <Text style={styles.exploreBtnText}>Explore</Text>
              <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
            </Pressable>
          </View>
        </Animated.View>
      ) : null}

      {/* Bottom Gesture Hint when nothing selected in Complex Mode */}
      {viewLevel === "complex" && !selectedTower ? (
        <View style={styles.hintPill} pointerEvents="none">
          <Ionicons name="hand-left-outline" size={13} color={theme.textMuted} />
          <Text style={styles.hintText}>
            Drag to orbit · Pinch to zoom · Tap a tower to explore
          </Text>
        </View>
      ) : null}

      {/* Bottom Quick Flat Strip (Floor View) */}
      {viewLevel === "floor" && selectedTower && selectedFloor ? (
        <Animated.View
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(140)}
          style={styles.bottomCard}
        >
          <View style={styles.floorHeaderRow}>
            <Text style={styles.cardTitle}>
              {selectedTower.name} · {selectedFloor.displayName}
            </Text>
            <Text style={styles.cardSub}>{selectedFloor.flats.length} flat(s)</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingTop: 8 }}
          >
            {selectedFloor.flats.map((flat) => {
              const color = getFlatColor(flat.occupancyStatus, selectedFlatId === flat.id);
              return (
                <Pressable
                  key={flat.id}
                  style={[styles.flatStripChip, { borderColor: color }]}
                  onPress={() => handleSelectFlat(selectedTower, selectedFloor, flat)}
                >
                  <View style={[styles.legendDot, { backgroundColor: color }]} />
                  <Text style={styles.flatStripText}>{flat.flatNumber}</Text>
                  {flat.flatType ? (
                    <Text style={styles.flatStripType}>{flat.flatType}</Text>
                  ) : null}
                </Pressable>
              );
            })}
            {selectedFloor.flats.length === 0 ? (
              <Text style={styles.cardSub}>No flats recorded on this floor.</Text>
            ) : null}
          </ScrollView>
        </Animated.View>
      ) : null}

      {/* Native Flat Details Bottom Sheet */}
      <FlatDetailsSheet
        flat={sheetFlat}
        parkingSlots={sheetParking}
        amenities={data.amenities}
        onClose={handleCloseSheet}
      />
    </View>
  );
}

function LegendDot({
  color,
  label,
  styles,
}: {
  color: string;
  label: string;
  styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendLabel}>{label}</Text>
    </View>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    root: { flex: 1 },
    canvasWrap: { flex: 1 },
    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.background,
      padding: 24,
      gap: 10,
    },
    loadingText: { fontSize: 13, color: theme.textMuted },
    errorTitle: { fontSize: 16, fontWeight: "700", color: theme.text, textAlign: "center" },
    errorSub: {
      fontSize: 13,
      color: theme.textMuted,
      textAlign: "center",
      lineHeight: 19,
    },
    retryBtn: {
      marginTop: 6,
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderRadius: Math.max(8, theme.radius - 2),
      backgroundColor: theme.primary,
    },
    retryText: { color: theme.primaryForeground, fontWeight: "700", fontSize: 14 },

    topOverlay: {
      position: "absolute",
      top: 12,
      left: 12,
      right: 12,
      gap: 8,
      zIndex: 20,
    },
    topRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    iconCircle: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: `${theme.surface}F0`,
      borderWidth: 1,
      borderColor: theme.border,
      alignItems: "center",
      justifyContent: "center",
      elevation: 4,
    },
    breadcrumbPill: {
      flex: 1,
      height: 38,
      borderRadius: 19,
      backgroundColor: `${theme.surface}F0`,
      borderWidth: 1,
      borderColor: theme.border,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 12,
      gap: 5,
      elevation: 4,
    },
    crumbText: { fontSize: 12, fontWeight: "600", color: theme.text },
    crumbSep: { fontSize: 13, color: theme.textMuted },

    searchCard: {
      backgroundColor: `${theme.surface}FA`,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 10,
      elevation: 6,
    },
    searchInputRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      height: 38,
      paddingHorizontal: 10,
      borderRadius: Math.max(8, theme.radius - 4),
      backgroundColor: theme.surfaceAlt,
      borderWidth: 1,
      borderColor: theme.border,
    },
    searchInput: { flex: 1, fontSize: 13, color: theme.text },
    searchList: { maxHeight: 190, marginTop: 6 },
    searchItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 9,
      paddingHorizontal: 8,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    searchItemTitle: { fontSize: 13, fontWeight: "700", color: theme.text },
    searchItemMeta: { fontSize: 11, color: theme.textMuted, marginLeft: "auto" },
    searchEmpty: { fontSize: 12, color: theme.textMuted, textAlign: "center", paddingVertical: 10 },

    legendBar: {
      alignSelf: "flex-start",
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: `${theme.surface}E6`,
      borderWidth: 1,
      borderColor: theme.border,
    },
    legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
    legendDot: { width: 8, height: 8, borderRadius: 4 },
    legendLabel: { fontSize: 10, fontWeight: "600", color: theme.textMuted },

    worldLabel: {
      position: "absolute",
      minWidth: 96,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 10,
      borderWidth: 1,
      alignItems: "center",
      elevation: 4,
      zIndex: 10,
    },
    worldLabelText: { fontSize: 11, fontWeight: "700" },
    worldLabelSub: { fontSize: 9, fontWeight: "600" },

    floorRail: {
      position: "absolute",
      right: 12,
      top: 116,
      bottom: 108,
      width: 52,
      backgroundColor: `${theme.surface}EB`,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.border,
      paddingVertical: 8,
      paddingHorizontal: 6,
      alignItems: "center",
      elevation: 6,
      zIndex: 20,
    },
    railTitle: {
      fontSize: 8,
      fontWeight: "800",
      color: theme.textMuted,
      letterSpacing: 0.6,
      marginBottom: 6,
    },
    floorChip: {
      width: 38,
      height: 32,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surfaceAlt,
      alignItems: "center",
      justifyContent: "center",
    },
    floorChipText: { fontSize: 11, fontWeight: "700", color: theme.text },

    bottomCard: {
      position: "absolute",
      left: 12,
      right: 12,
      bottom: 16,
      backgroundColor: `${theme.surface}F7`,
      borderRadius: Math.max(12, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 12,
      elevation: 8,
      zIndex: 20,
    },
    bottomCardRow: { flexDirection: "row", alignItems: "center", gap: 10 },
    towerSwatch: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
    },
    towerSwatchText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
    cardTitle: { fontSize: 14, fontWeight: "700", color: theme.text },
    cardSub: { fontSize: 11, color: theme.textMuted, marginTop: 1 },
    miniCounts: { flexDirection: "row", gap: 8, marginTop: 4 },
    miniStat: { fontSize: 10, fontWeight: "700" },
    exploreBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 10,
    },
    exploreBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },

    hintPill: {
      position: "absolute",
      alignSelf: "center",
      bottom: 18,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: `${theme.surface}E0`,
      borderWidth: 1,
      borderColor: theme.border,
      zIndex: 15,
    },
    hintText: { fontSize: 11, color: theme.textMuted, fontWeight: "500" },

    floorHeaderRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    flatStripChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 10,
      borderWidth: 1.5,
      backgroundColor: theme.surfaceAlt,
    },
    flatStripText: { fontSize: 12, fontWeight: "700", color: theme.text },
    flatStripType: { fontSize: 10, color: theme.textMuted, fontWeight: "600" },
  });
