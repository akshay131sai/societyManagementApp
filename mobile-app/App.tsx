import "react-native-gesture-handler";
import { Ionicons } from "@expo/vector-icons";
import {
  createDrawerNavigator,
  DrawerContentScrollView,
  type DrawerContentComponentProps,
} from "@react-navigation/drawer";
import { NavigationContainer } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { Avatar } from "./src/components/Avatar";
import { ComingSoonScreen } from "./src/screens/ComingSoonScreen";
import { DashboardScreen, type TabKey } from "./src/screens/DashboardScreen";
import { FlatsScreen } from "./src/screens/FlatsScreen";
import { LoginScreen } from "./src/screens/LoginScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { StructureScreen } from "./src/screens/StructureScreen";
import { UsersScreen } from "./src/screens/UsersScreen";
import { api, loadSessionConfig, saveSessionEmail } from "./src/services/api";
import { COLORS, formatRole } from "./src/theme";
import type { MeResponse, NavItem } from "./src/types";

const Drawer = createDrawerNavigator();

const FALLBACK_NAV: NavItem[] = [
  { key: "dashboard", label: "Dashboard", icon: "LayoutDashboard", path: "/app/dashboard" },
  { key: "buildings", label: "Structure", icon: "Building", path: "/app/buildings" },
  { key: "flats", label: "Flats", icon: "DoorOpen", path: "/app/flats" },
  { key: "users", label: "Users & Roles", icon: "UserCog", path: "/app/users" },
];

function iconForNavKey(key: string): keyof typeof Ionicons.glyphMap {
  switch (key) {
    case "dashboard":
      return "grid-outline";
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
  const activeRouteName = state.routes[state.index]?.name;
  const primaryRole = me.principal.roles[0] ? formatRole(me.principal.roles[0]) : "Member";

  return (
    <SafeAreaView style={styles.drawerSafe} edges={["top", "bottom"]}>
      {/* Drawer Header */}
      <View style={styles.drawerHeader}>
        <View style={styles.drawerLogo}>
          <Text style={styles.drawerLogoText}>N</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.drawerSociety} numberOfLines={1}>
            {me.society?.name ?? "NestFlow"}
          </Text>
          <Text style={styles.drawerUser} numberOfLines={1}>
            {me.principal.display_name || me.principal.email}
          </Text>
          <Text style={styles.drawerRole}>{primaryRole}</Text>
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
              style={[styles.drawerItem, isActive && styles.drawerItemActive]}
              onPress={() => {
                navigation.navigate(item.key);
                navigation.closeDrawer();
              }}
            >
              <Ionicons
                name={iconForNavKey(item.key)}
                size={19}
                color={isActive ? COLORS.primary : COLORS.textMuted}
              />
              <Text
                style={[styles.drawerItemLabel, isActive && styles.drawerItemLabelActive]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
              {isActive ? <View style={styles.activeDot} /> : null}
            </Pressable>
          );
        })}
      </DrawerContentScrollView>

      {/* Footer / Sign Out */}
      <View style={styles.drawerFooter}>
        <Pressable style={styles.signOutBtn} onPress={onSignOut}>
          <Ionicons name="log-out-outline" size={19} color={COLORS.danger} />
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function AuthenticatedDrawer({
  me,
  onSignOut,
}: {
  me: MeResponse;
  onSignOut: () => void;
}) {
  const navItems = useMemo(() => {
    const raw = me.navigation && me.navigation.length > 0 ? me.navigation : FALLBACK_NAV;
    const seen = new Set<string>();
    return raw.filter((item) => {
      if (!item.key || seen.has(item.key)) return false;
      seen.add(item.key);
      return true;
    });
  }, [me.navigation]);

  const initialRoute = navItems.some((i) => i.key === "dashboard")
    ? "dashboard"
    : navItems[0]?.key ?? "dashboard";

  return (
    <NavigationContainer>
      <Drawer.Navigator
        initialRouteName={initialRoute}
        screenOptions={({ navigation }) => ({
          headerStyle: {
            backgroundColor: COLORS.surface,
            borderBottomWidth: 1,
            borderBottomColor: COLORS.border,
            elevation: 0,
            shadowOpacity: 0,
          },
          headerTintColor: COLORS.text,
          headerTitleStyle: {
            fontSize: 16,
            fontWeight: "700",
          },
          drawerStyle: {
            width: 290,
            backgroundColor: COLORS.surface,
          },
          headerRight: () => (
            <Pressable
              onPress={() => navigation.navigate("profile")}
              style={{ marginRight: 14 }}
              accessibilityLabel="Open profile"
            >
              <Avatar
                name={me.principal.display_name || me.principal.email}
                imageUrl={null}
                size={34}
              />
            </Pressable>
          ),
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
            options={{ title: item.label }}
          >
            {({ navigation }) => {
              if (item.key === "dashboard") {
                return (
                  <DashboardScreen
                    me={me}
                    onNavigate={(tab) => navigation.navigate(mapTabKeyToRoute(tab))}
                  />
                );
              }
              if (item.key === "users") {
                return <UsersScreen />;
              }
              if (item.key === "buildings") {
                return (
                  <StructureScreen
                    onOpenFlats={() => {
                      if (navItems.some((n) => n.key === "flats")) {
                        navigation.navigate("flats");
                      }
                    }}
                  />
                );
              }
              if (item.key === "flats") {
                return <FlatsScreen />;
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
          {() => <ProfileScreen me={me} onSignOut={onSignOut} />}
        </Drawer.Screen>
      </Drawer.Navigator>
    </NavigationContainer>
  );
}

function MainApp() {
  const [booting, setBooting] = useState(true);
  const [me, setMe] = useState<MeResponse | null>(null);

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

  const handleSignOut = async () => {
    await saveSessionEmail(null);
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
      <SafeAreaView style={styles.flex}>
        <StatusBar style="dark" />
        <LoginScreen onSignedIn={(data) => setMe(data)} />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.flex}>
      <StatusBar style="dark" />
      <AuthenticatedDrawer me={me} onSignOut={() => void handleSignOut()} />
    </View>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <MainApp />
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
