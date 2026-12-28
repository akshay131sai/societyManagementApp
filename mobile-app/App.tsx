import "react-native-gesture-handler";
import { Ionicons } from "@expo/vector-icons";
import {
  createDrawerNavigator,
  DrawerContentScrollView,
  type DrawerContentComponentProps,
} from "@react-navigation/drawer";
import {
  createNavigationContainerRef,
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from "@react-navigation/native";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import { Root as PopupConfirmRoot } from "@sekizlipenguen/react-native-popup-confirm-toast";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import ToastManager from "toastify-react-native";

import { Avatar } from "./src/components/Avatar";
import { ComingSoonScreen } from "./src/screens/ComingSoonScreen";
import { AmenitiesScreen } from "./src/screens/AmenitiesScreen";
import { AppearanceScreen } from "./src/screens/AppearanceScreen";
import { BillBuilderScreen } from "./src/screens/BillBuilderScreen";
import { BillBuilderV2Screen } from "./src/screens/BillBuilderV2Screen";
import { BillingMasterScreen } from "./src/screens/BillingMasterScreen";
import { BillsScreen } from "./src/screens/BillsScreen";
import { BillsV2Screen } from "./src/screens/BillsV2Screen";
import { ComplaintsScreen } from "./src/screens/ComplaintsScreen";
import { CommunityShell } from "./src/screens/CommunityShell";
import { DashboardScreen, type TabKey } from "./src/screens/DashboardScreen";
import { FamilyScreen } from "./src/screens/FamilyScreen";
import { FlatsScreen } from "./src/screens/FlatsScreen";
import { LoginScreen } from "./src/screens/LoginScreen";
import { MaintenanceStaffScreen } from "./src/screens/MaintenanceStaffScreen";
import { NoticesScreen } from "./src/screens/NoticesScreen";
import { ParkingScreen } from "./src/screens/ParkingScreen";
import { PaymentsScreen } from "./src/screens/PaymentsScreen";
import { PetsScreen } from "./src/screens/PetsScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { ReportsScreen } from "./src/screens/ReportsScreen";
import { SecurityScreen } from "./src/screens/SecurityScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { StructureScreen } from "./src/screens/StructureScreen";
import { UsersScreen } from "./src/screens/UsersScreen";
import { UtilityIntegrationsScreen } from "./src/screens/UtilityIntegrationsScreen";
import { UtilityScreen } from "./src/screens/UtilityScreen";
import { VehiclesScreen } from "./src/screens/VehiclesScreen";
import { VisitorsScreen } from "./src/screens/VisitorsScreen";
import { WorkScreen } from "./src/screens/WorkScreen";
import { Viewer3DScreen } from "./src/features/viewer3d/Viewer3DScreen";
import { api, loadSessionConfig, resolveMediaUrl, saveSessionEmail } from "./src/services/api";
import {
  registerForPushNotificationsAsync,
  routeKeyFromLink,
  unregisterPushTokenAsync,
  type PushRegistrationStatus,
} from "./src/services/notifications";
import { AppThemeProvider, useAppTheme } from "./src/ThemeContext";
import { COLORS, formatRole } from "./src/theme";
import type { MeResponse, NavItem } from "./src/types";

const Drawer = createDrawerNavigator();

const FALLBACK_NAV: NavItem[] = [
  { key: "dashboard", label: "Dashboard", icon: "LayoutDashboard", path: "/app/dashboard" },
  { key: "buildings", label: "Structure", icon: "Building", path: "/app/buildings" },
  { key: "flats", label: "Flats", icon: "DoorOpen", path: "/app/flats" },
  { key: "users", label: "Users & Roles", icon: "UserCog", path: "/app/users" },
];

const FLAT_ADMIN_ROLES = new Set(["FLAT_OWNER", "FLAT_CO_ADMIN"]);

function canAccessFamily(principal: MeResponse["principal"]): boolean {
  const isFlatAdmin = principal.roles.some((r) => FLAT_ADMIN_ROLES.has(r));
  const isSocietyScoped =
    principal.roles.includes("SOCIETY_ADMIN") ||
    principal.permissions.includes("resident.manage");
  return (
    isFlatAdmin &&
    !isSocietyScoped &&
    principal.permissions.includes("family.manage")
  );
}

function iconForNavKey(key: string): keyof typeof Ionicons.glyphMap {
  switch (key) {
    case "dashboard":
      return "grid-outline";
    case "3d-view":
      return "cube-outline";
    case "buildings":
      return "git-network-outline";
    case "flats":
      return "home-outline";
    case "residents":
      return "people-outline";
    case "family":
      return "people-circle-outline";
    case "users":
      return "person-circle-outline";
    case "billing-master":
      return "pricetag-outline";
    case "bill-builder":
    case "bill-builder-v2":
      return "calculator-outline";
    case "bills":
    case "bills-v2":
      return "receipt-outline";
    case "payments":
      return "wallet-outline";
    case "water":
      return "water-outline";
    case "electricity":
      return "flash-outline";
    case "utility-integrations":
      return "sync-outline";
    case "parking":
      return "car-sport-outline";
    case "vehicles":
      return "car-outline";
    case "pets":
      return "paw-outline";
    case "complaints":
      return "chatbox-ellipses-outline";
    case "maintenance":
      return "construct-outline";
    case "staff":
      return "people-outline";
    case "housekeeping":
      return "sparkles-outline";
    case "security":
      return "shield-checkmark-outline";
    case "visitors":
      return "person-add-outline";
    case "notices":
      return "megaphone-outline";
    case "amenities":
      return "leaf-outline";
    case "reports":
      return "bar-chart-outline";
    case "appearance":
      return "color-palette-outline";
    case "settings":
      return "settings-outline";
    default:
      return "apps-outline";
  }
}

function mapTabKeyToRoute(tab: TabKey): string {
  switch (tab) {
    case "structure":
      return "buildings";
    default:
      return tab;
  }
}

interface CustomDrawerProps extends DrawerContentComponentProps {
  me: MeResponse;
  navItems: NavItem[];
  onSignOut: () => void;
}

function CustomDrawerContent({
  state,
  navigation,
  me,
  navItems,
  onSignOut,
}: CustomDrawerProps) {
  const { theme } = useAppTheme();
  const activeRouteName = state.routes[state.index]?.name;
  const primaryRole = me.principal.roles[0] ? formatRole(me.principal.roles[0]) : "Member";
  const isFlatScoped =
    !me.principal.permissions.includes("resident.manage") &&
    (me.principal.flat_numbers?.length ?? 0) > 0;
  const flatLabel = isFlatScoped ? `Flat ${me.principal.flat_numbers!.join(", ")}` : null;

  return (
    <SafeAreaView
      style={[styles.drawerSafe, { backgroundColor: theme.sidebar }]}
      edges={["top", "bottom"]}
    >
      {/* Drawer Header */}
      <View style={[styles.drawerHeader, { borderBottomColor: theme.sidebarBorder }]}>
        {theme.logoUrl ? (
          <Image
            source={{ uri: theme.logoUrl }}
            style={styles.drawerLogoImg}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.drawerLogo, { backgroundColor: theme.primary }]}>
            <Text style={[styles.drawerLogoText, { color: theme.primaryForeground }]}>
              {(me.society?.name ?? "N")[0].toUpperCase()}
            </Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text
            style={[styles.drawerSociety, { color: theme.sidebarForeground }]}
            numberOfLines={1}
          >
            {me.society?.name ?? "NestFlow"}
          </Text>
          <Text
            style={[styles.drawerUser, { color: theme.sidebarForeground, opacity: 0.78 }]}
            numberOfLines={1}
          >
            {me.principal.display_name || me.principal.email}
          </Text>
          <Text style={[styles.drawerRole, { color: theme.primary }]}>
            {primaryRole}
            {flatLabel ? ` · ${flatLabel}` : ""}
          </Text>
        </View>
      </View>

      {/* Nav Items */}
      <DrawerContentScrollView
        contentContainerStyle={styles.drawerScroll}
        showsVerticalScrollIndicator={false}
      >
        {navItems.map((item) => {
          const isActive = activeRouteName === item.key;
          return (
            <Pressable
              key={item.key}
              style={[
                styles.drawerItem,
                isActive && { backgroundColor: theme.sidebarActiveBg },
              ]}
              onPress={() => {
                navigation.navigate(item.key);
                navigation.closeDrawer();
              }}
            >
              <Ionicons
                name={iconForNavKey(item.key)}
                size={19}
                color={isActive ? theme.primary : theme.sidebarForeground}
              />
              <Text
                style={[
                  styles.drawerItemLabel,
                  { color: isActive ? theme.primary : theme.sidebarForeground },
                  isActive && styles.drawerItemLabelActive,
                ]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
              {isActive ? (
                <View style={[styles.activeDot, { backgroundColor: theme.primary }]} />
              ) : null}
            </Pressable>
          );
        })}
      </DrawerContentScrollView>

      {/* Footer / Sign Out */}
      <View style={[styles.drawerFooter, { borderTopColor: theme.sidebarBorder }]}>
        <Pressable
          style={[styles.signOutBtn, { backgroundColor: theme.dangerSubtle }]}
          onPress={onSignOut}
        >
          <Ionicons name="log-out-outline" size={19} color={theme.danger} />
          <Text style={[styles.signOutText, { color: theme.danger }]}>Sign Out</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function AuthenticatedDrawer({
  me,
  onSignOut,
  onProfileUpdated,
  onEnterCommunity,
  pushStatus,
  pushMessage,
  onRefreshPush,
}: {
  me: MeResponse;
  onSignOut: () => void;
  onProfileUpdated: (patch: Partial<MeResponse["principal"]>) => void;
  onEnterCommunity: () => void;
  pushStatus: PushRegistrationStatus;
  pushMessage?: string;
  onRefreshPush: () => Promise<void>;
}) {
  const { theme } = useAppTheme();
  const navigationRef = useMemo(() => createNavigationContainerRef<Record<string, undefined>>(), []);
  const navItems = useMemo(() => {
    const raw = me.navigation && me.navigation.length > 0 ? me.navigation : FALLBACK_NAV;
    const seen = new Set<string>();
    const list = raw.filter((item) => {
      if (!item.key || seen.has(item.key)) return false;
      if (item.key === "family" && !canAccessFamily(me.principal)) return false;
      seen.add(item.key);
      return true;
    });
    // Ensure "3D View" is always available in the drawer right after Dashboard
    if (!seen.has("3d-view")) {
      const dashIdx = list.findIndex((i) => i.key === "dashboard");
      const entry: NavItem = {
        key: "3d-view",
        label: "3D View",
        icon: "Box",
        path: "/app/3d-view",
      };
      if (dashIdx >= 0) {
        list.splice(dashIdx + 1, 0, entry);
      } else {
        list.unshift(entry);
      }
    }
    return list;
  }, [me.navigation, me.principal]);

  const initialRoute = navItems.some((i) => i.key === "dashboard")
    ? "dashboard"
    : navItems[0]?.key ?? "dashboard";

  useEffect(() => {
    const navigateFromResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const data = response.notification.request.content.data as { link?: string } | undefined;
      const target = routeKeyFromLink(data?.link);
      if (!target || !navigationRef.isReady()) return;
      const allowed = target === "profile" || navItems.some((n) => n.key === target);
      navigationRef.navigate(allowed ? target : initialRoute);
    };

    const sub = Notifications.addNotificationResponseReceivedListener(navigateFromResponse);
    void Notifications.getLastNotificationResponseAsync().then(navigateFromResponse).catch(() => undefined);

    return () => {
      sub.remove();
    };
  }, [initialRoute, navItems, navigationRef]);

  const navTheme = useMemo(() => {
    const base = theme.isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.primary,
        background: theme.background,
        card: theme.surface,
        text: theme.text,
        border: theme.border,
      },
    };
  }, [theme]);

  return (
    <NavigationContainer ref={navigationRef} theme={navTheme}>
      <Drawer.Navigator
        initialRouteName={initialRoute}
        screenOptions={({ navigation }) => ({
          headerStyle: {
            backgroundColor: theme.surface,
            borderBottomWidth: 1,
            borderBottomColor: theme.border,
            elevation: 0,
            shadowOpacity: 0,
          },
          headerTintColor: theme.text,
          headerTitleStyle: {
            fontSize: 16,
            fontWeight: "700",
          },
          sceneStyle: {
            backgroundColor: theme.background,
          },
          drawerStyle: {
            width: 290,
            backgroundColor: theme.sidebar,
          },
          headerRight: () => {
            const isFlatScoped =
              !me.principal.permissions.includes("resident.manage") &&
              (me.principal.flat_numbers?.length ?? 0) > 0;
            return (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginRight: 14 }}>
                {isFlatScoped ? (
                  <Pressable
                    onPress={() => navigation.navigate("flats")}
                    style={{
                      backgroundColor: theme.primarySubtle,
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: 999,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: theme.primary }}>
                      Flat {me.principal.flat_numbers![0]}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => navigation.navigate("profile")}
                  accessibilityLabel="Open profile"
                >
                  <Avatar
                    name={me.principal.display_name || me.principal.email}
                    imageUrl={resolveMediaUrl(me.principal.avatar_url)}
                    size={34}
                  />
                </Pressable>
              </View>
            );
          },
        })}
        drawerContent={(props) => (
          <CustomDrawerContent
            {...props}
            me={me}
            navItems={navItems}
            onSignOut={onSignOut}
          />
        )}
      >
        {navItems.map((item) => (
          <Drawer.Screen
            key={item.key}
            name={item.key}
            options={{
              title: item.label,
              ...(item.key === "3d-view" ? { swipeEnabled: false } : {}),
            }}
          >
            {({ navigation }) => {
              if (item.key === "dashboard") {
                return (
                  <DashboardScreen
                    me={me}
                    onNavigate={(tab) => navigation.navigate(mapTabKeyToRoute(tab))}
                    onEnterCommunity={onEnterCommunity}
                  />
                );
              }
              if (item.key === "3d-view") {
                return <Viewer3DScreen />;
              }
              if (item.key === "users") {
                return <UsersScreen principal={me.principal} />;
              }
              if (item.key === "buildings") {
                return (
                  <StructureScreen
                    principal={me.principal}
                    onOpenFlats={() => {
                      if (navItems.some((n) => n.key === "flats")) {
                        navigation.navigate("flats");
                      }
                    }}
                  />
                );
              }
              if (item.key === "flats") {
                return <FlatsScreen principal={me.principal} />;
              }
              if (item.key === "family") {
                return <FamilyScreen />;
              }
              if (item.key === "billing-master") {
                return (
                  <BillingMasterScreen
                    onOpenBillBuilder={() => {
                      if (navItems.some((n) => n.key === "bill-builder")) {
                        navigation.navigate("bill-builder");
                      }
                    }}
                  />
                );
              }
              if (item.key === "bill-builder") {
                return (
                  <BillBuilderScreen
                    onOpenBills={() => {
                      if (navItems.some((n) => n.key === "bills")) {
                        navigation.navigate("bills");
                      }
                    }}
                    onOpenBillingMaster={() => {
                      if (navItems.some((n) => n.key === "billing-master")) {
                        navigation.navigate("billing-master");
                      }
                    }}
                  />
                );
              }
              if (item.key === "bill-builder-v2") {
                return (
                  <BillBuilderV2Screen
                    onOpenBillsV2={() => {
                      if (navItems.some((n) => n.key === "bills-v2")) {
                        navigation.navigate("bills-v2");
                      }
                    }}
                  />
                );
              }
              if (item.key === "bills") {
                return <BillsScreen principal={me.principal} />;
              }
              if (item.key === "bills-v2") {
                return <BillsV2Screen />;
              }
              if (item.key === "payments") {
                return (
                  <PaymentsScreen
                    onOpenBills={() => {
                      if (navItems.some((n) => n.key === "bills")) {
                        navigation.navigate("bills");
                      }
                    }}
                  />
                );
              }
              if (item.key === "water") {
                return <UtilityScreen utility="water" principal={me.principal} />;
              }
              if (item.key === "electricity") {
                return <UtilityScreen utility="electricity" principal={me.principal} />;
              }
              if (item.key === "utility-integrations") {
                return <UtilityIntegrationsScreen />;
              }
              if (item.key === "parking") {
                return <ParkingScreen principal={me.principal} />;
              }
              if (item.key === "vehicles") {
                return <VehiclesScreen principal={me.principal} />;
              }
              if (item.key === "pets") {
                return <PetsScreen principal={me.principal} />;
              }
              if (item.key === "complaints") {
                return <ComplaintsScreen principal={me.principal} />;
              }
              if (item.key === "maintenance") {
                return <WorkScreen department="maintenance" principal={me.principal} />;
              }
              if (item.key === "staff") {
                return <MaintenanceStaffScreen principal={me.principal} />;
              }
              if (item.key === "housekeeping") {
                return <WorkScreen department="housekeeping" principal={me.principal} />;
              }
              if (item.key === "security") {
                return <SecurityScreen principal={me.principal} />;
              }
              if (item.key === "visitors") {
                return <VisitorsScreen principal={me.principal} />;
              }
              if (item.key === "notices") {
                return <NoticesScreen principal={me.principal} />;
              }
              if (item.key === "amenities") {
                return <AmenitiesScreen principal={me.principal} />;
              }
              if (item.key === "reports") {
                return <ReportsScreen />;
              }
              if (item.key === "appearance") {
                return <AppearanceScreen />;
              }
              if (item.key === "settings") {
                return <SettingsScreen />;
              }
              return <ComingSoonScreen label={item.label} routeKey={item.key} />;
            }}
          </Drawer.Screen>
        ))}
        <Drawer.Screen
          name="profile"
          options={{
            title: "My Profile",
            drawerItemStyle: { display: "none" },
          }}
        >
          {() => (
            <ProfileScreen
              me={me}
              onSignOut={onSignOut}
              onProfileUpdated={onProfileUpdated}
              pushStatus={pushStatus}
              pushMessage={pushMessage}
              onRefreshPush={onRefreshPush}
            />
          )}
        </Drawer.Screen>
      </Drawer.Navigator>
    </NavigationContainer>
  );
}

function ThemedAuthenticatedShell({
  me,
  onSignOut,
  onProfileUpdated,
  onEnterCommunity,
  pushStatus,
  pushMessage,
  onRefreshPush,
}: {
  me: MeResponse;
  onSignOut: () => void;
  onProfileUpdated: (patch: Partial<MeResponse["principal"]>) => void;
  onEnterCommunity: () => void;
  pushStatus: PushRegistrationStatus;
  pushMessage?: string;
  onRefreshPush: () => Promise<void>;
}) {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? "light" : "dark"} />
      <AuthenticatedDrawer
        me={me}
        onSignOut={onSignOut}
        onProfileUpdated={onProfileUpdated}
        onEnterCommunity={onEnterCommunity}
        pushStatus={pushStatus}
        pushMessage={pushMessage}
        onRefreshPush={onRefreshPush}
      />
    </View>
  );
}

function MainApp() {
  const [booting, setBooting] = useState(true);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [appMode, setAppMode] = useState<"society" | "community">("society");
  const [pushStatus, setPushStatus] = useState<PushRegistrationStatus>("undetermined");
  const [pushMessage, setPushMessage] = useState<string | undefined>(undefined);
  const pushTokenRef = useRef<string | null>(null);

  const registerPush = async (promptIfNeeded: boolean) => {
    const res = await registerForPushNotificationsAsync(promptIfNeeded);
    pushTokenRef.current = res.token;
    setPushStatus(res.status);
    setPushMessage(res.message);
  };

  useEffect(() => {
    (async () => {
      try {
        const { email } = await loadSessionConfig();
        if (email) {
          const data = await api.get<MeResponse>("/auth/me", undefined, `dev:${email}`);
          setMe(data);
        }
      } catch {
        await saveSessionEmail(null);
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!me) {
      pushTokenRef.current = null;
      return;
    }
    void registerPush(true);
  }, [me?.principal.id, me?.society?.id]);

  const handleSignOut = async () => {
    await unregisterPushTokenAsync(pushTokenRef.current);
    pushTokenRef.current = null;
    await saveSessionEmail(null);
    setAppMode("society");
    setMe(null);
  };

  if (booting) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.bootText}>Loading NestFlow…</Text>
      </SafeAreaView>
    );
  }

  if (!me) {
    return (
      <View style={styles.flex}>
        <StatusBar style="dark" />
        <LoginScreen onSignedIn={(data) => setMe(data)} />
      </View>
    );
  }

  if (appMode === "community") {
    return (
      <View style={styles.flex}>
        <StatusBar style="dark" />
        <CommunityShell
          me={me}
          onBackToSociety={() => setAppMode("society")}
          onSignOut={() => void handleSignOut()}
          onProfileUpdated={(patch) =>
            setMe((prev) =>
              prev ? { ...prev, principal: { ...prev.principal, ...patch } } : prev,
            )
          }
        />
      </View>
    );
  }

  return (
    <AppThemeProvider key={me.society?.id ?? me.principal.id} initialTheme={me.theme}>
      <ThemedAuthenticatedShell
        me={me}
        onSignOut={() => void handleSignOut()}
        onEnterCommunity={() => setAppMode("community")}
        onProfileUpdated={(patch) =>
          setMe((prev) =>
            prev ? { ...prev, principal: { ...prev.principal, ...patch } } : prev,
          )
        }
        pushStatus={pushStatus}
        pushMessage={pushMessage}
        onRefreshPush={() => registerPush(true)}
      />
    </AppThemeProvider>
  );
}

const TOAST_ICONS = {
  success: <Ionicons name="checkmark-circle" size={24} color="#16A34A" />,
  error: <Ionicons name="alert-circle" size={24} color="#DC2626" />,
  warn: <Ionicons name="warning" size={24} color="#D97706" />,
  info: <Ionicons name="information-circle" size={24} color="#0284C7" />,
  default: <Ionicons name="information-circle" size={24} color="#0284C7" />,
};

const TOAST_CLOSE_ICON = <Ionicons name="close" size={20} color="#64748B" />;

export default function App() {
  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <PopupConfirmRoot>
          <MainApp />
          <ToastManager
            icons={TOAST_ICONS}
            closeIcon={TOAST_CLOSE_ICON}
            position="top"
            topOffset={54}
            duration={3500}
            animationStyle="fade"
            showProgressBar
            useModal
          />
        </PopupConfirmRoot>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.background },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.background,
    gap: 10,
  },
  bootText: { fontSize: 13, color: COLORS.textMuted },
  drawerSafe: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  drawerLogo: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  drawerLogoImg: {
    width: 40,
    height: 40,
    borderRadius: 12,
  },
  drawerLogoText: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "700",
  },
  drawerSociety: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.text,
  },
  drawerUser: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  drawerRole: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.primary,
    marginTop: 2,
  },
  drawerScroll: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 16,
  },
  drawerItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    marginBottom: 2,
  },
  drawerItemActive: {
    backgroundColor: COLORS.primarySubtle,
  },
  drawerItemLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
    color: COLORS.text,
  },
  drawerItemLabelActive: {
    color: COLORS.primary,
    fontWeight: "700",
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.primary,
  },
  drawerFooter: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    padding: 12,
  },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.dangerSubtle,
  },
  signOutText: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.danger,
  },
});
