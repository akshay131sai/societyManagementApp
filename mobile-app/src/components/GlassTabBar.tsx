import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import React, {
  memo,
  useEffect,
  useMemo,
  useState,
  type ComponentRef,
  type RefObject,
} from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Extra bottom spacing screens should reserve so their scrollable content
 * clears the overlaid glass tab bar (bar height + safe-area inset + breathing
 * room).
 */
export const GLASS_TAB_BAR_CLEARANCE = 124;

const BAR_ROW_HEIGHT = 58;
const LENS_WIDTH = 58;
const LENS_HEIGHT = 30;
const LENS_TOP = 7;

export interface GlassTabItem<K extends string = string> {
  key: K;
  /** Full label used for accessibility. */
  label: string;
  /** Short label rendered under the icon (iOS tab bars use compact titles). */
  shortLabel?: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}

export type GlassBlurTarget = RefObject<ComponentRef<typeof View> | null>;

interface GlassTabBarProps<K extends string> {
  tabs: readonly GlassTabItem<K>[];
  activeKey: K | string | null;
  onSelect: (key: K) => void;
  blurTarget: GlassBlurTarget;
}

interface TabButtonProps<K extends string> {
  tab: GlassTabItem<K>;
  active: boolean;
  onSelect: (key: K) => void;
}

function TabButtonInner<K extends string>({
  tab,
  active,
  onSelect,
}: TabButtonProps<K>) {
  return (
    <Pressable
      onPress={() => onSelect(tab.key)}
      style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: active }}
      hitSlop={{ top: 6, bottom: 6 }}
    >
      <View style={styles.iconSlot}>
        <Ionicons
          name={active ? tab.activeIcon : tab.icon}
          size={23}
          color={active ? ACTIVE_COLOR : INACTIVE_COLOR}
        />
      </View>
      <Text
        numberOfLines={1}
        allowFontScaling={false}
        style={[styles.label, active && styles.labelActive]}
      >
        {tab.shortLabel ?? tab.label}
      </Text>
    </Pressable>
  );
}

const TabButton = memo(TabButtonInner) as typeof TabButtonInner;

/**
 * Full-bleed iOS-style glassmorphism tab bar.
 *
 * - Frosted blur over the scrolling content (native `expo-blur`, RenderNode
 *   backed on Android 12+).
 * - Tiny titles + icons, equal-width items and safe-area aware bottom padding.
 * - A frosted "lens" slides between items on the native animation driver so
 *   switching sections stays smooth and cheap to render.
 */
export function GlassTabBar<K extends string>({
  tabs,
  activeKey,
  onSelect,
  blurTarget,
}: GlassTabBarProps<K>) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const activeIndex = tabs.findIndex((t) => t.key === activeKey);
  const hasActive = activeIndex >= 0;
  const tabWidth = width / Math.max(1, tabs.length);
  const bottomPad = Math.max(insets.bottom, 6);

  const [position] = useState(
    () => new Animated.Value(hasActive ? activeIndex : 0),
  );
  const [lensOpacity] = useState(() => new Animated.Value(hasActive ? 1 : 0));

  useEffect(() => {
    Animated.timing(lensOpacity, {
      toValue: hasActive ? 1 : 0,
      duration: 160,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();

    if (hasActive) {
      Animated.spring(position, {
        toValue: activeIndex,
        stiffness: 280,
        damping: 24,
        mass: 0.9,
        useNativeDriver: true,
      }).start();
    }
  }, [activeIndex, hasActive, lensOpacity, position]);

  const translateX = useMemo(
    () =>
      position.interpolate({
        inputRange: [0, Math.max(1, tabs.length - 1)],
        outputRange: [0, Math.max(0, tabs.length - 1) * tabWidth],
      }),
    [position, tabs.length, tabWidth],
  );

  return (
    <View
      style={[styles.bar, { paddingBottom: bottomPad }]}
      accessibilityRole="tablist"
    >
      <BlurView
        blurTarget={blurTarget}
        blurMethod="dimezisBlurViewSdk31Plus"
        intensity={Platform.OS === "ios" ? 90 : 100}
        blurReductionFactor={2}
        tint="light"
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={styles.tint} pointerEvents="none" />
      <View style={styles.topLine} pointerEvents="none" />
      <View style={styles.topHighlight} pointerEvents="none" />

      <View style={styles.row}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.lensTrack,
            {
              width: tabWidth,
              opacity: lensOpacity,
              transform: [{ translateX }],
            },
          ]}
        >
          <View style={styles.lens}>
            <View style={styles.lensShine} />
          </View>
        </Animated.View>

        {tabs.map((tab) => (
          <TabButton
            key={tab.key}
            tab={tab}
            active={tab.key === activeKey}
            onSelect={onSelect}
          />
        ))}
      </View>
    </View>
  );
}

const ACTIVE_COLOR = "#4F46E5";
const INACTIVE_COLOR = "#6B7280";

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255,255,255,0.20)",
  },
  tint: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(255,255,255,0.26)",
  },
  topLine: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(79,70,229,0.18)",
  },
  topHighlight: {
    position: "absolute",
    top: StyleSheet.hairlineWidth,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.65)",
  },
  row: {
    height: BAR_ROW_HEIGHT,
    flexDirection: "row",
    alignItems: "stretch",
  },
  lensTrack: {
    position: "absolute",
    top: LENS_TOP,
    left: 0,
    height: LENS_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
  },
  lens: {
    width: LENS_WIDTH,
    height: LENS_HEIGHT,
    borderRadius: LENS_HEIGHT / 2,
    backgroundColor: "rgba(79,70,229,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.85)",
    overflow: "hidden",
  },
  lensShine: {
    position: "absolute",
    top: 1,
    left: 10,
    right: 10,
    height: 1,
    borderRadius: 1,
    backgroundColor: "rgba(255,255,255,0.9)",
  },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingTop: LENS_TOP,
    paddingBottom: 5,
  },
  tabPressed: {
    opacity: 0.55,
  },
  iconSlot: {
    height: LENS_HEIGHT,
    width: LENS_WIDTH,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    marginTop: 2,
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: "600",
    color: INACTIVE_COLOR,
    letterSpacing: 0.1,
  },
  labelActive: {
    color: ACTIVE_COLOR,
    fontWeight: "700",
  },
});
