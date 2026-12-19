import Ionicons from "@expo/vector-icons/Ionicons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StyleSheet, View } from "react-native";
import { DriverAvatar } from "../components/DriverAvatar";
import { useApp } from "../context/AppContext";
import { openPending } from "../lib/seats";
import { ActiveTripScreen } from "../screens/ActiveTripScreen";
import { DriveScreen } from "../screens/DriveScreen";
import { LoginScreen } from "../screens/LoginScreen";
import { PostTripScreen } from "../screens/PostTripScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { RequestsScreen } from "../screens/RequestsScreen";
import { SignUpScreen } from "../screens/SignUpScreen";
import { VerifyScreen } from "../screens/VerifyScreen";
import { WelcomeScreen } from "../screens/WelcomeScreen";
import { colors, fonts } from "../theme";
import type { RootStackParamList } from "./types";

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator();

const tabOptions = {
  headerShown: false,
  tabBarActiveTintColor: colors.ink,
  tabBarInactiveTintColor: colors.mute,
  tabBarHideOnKeyboard: true,
  tabBarStyle: {
    backgroundColor: colors.card,
    borderTopColor: colors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    height: 60,
    paddingTop: 4,
  },
  tabBarLabelStyle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
  },
};

function DriverTabs() {
  const { posts, requests, profile } = useApp();
  const pending = openPending(posts, requests).length;
  return (
    <Tabs.Navigator screenOptions={tabOptions}>
      <Tabs.Screen
        name="Drive"
        component={DriveScreen}
        options={{
          tabBarLabel: "Drive",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? "car-sport" : "car-sport-outline"} color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="Requests"
        component={RequestsScreen}
        options={{
          tabBarLabel: "Riders",
          tabBarBadge: pending > 0 ? pending : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.clay,
            color: colors.ink,
            fontFamily: fonts.bodySemi,
            fontSize: 11,
          },
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? "people" : "people-outline"} color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarLabel: "Profile",
          tabBarIcon: ({ focused }) => (
            <View style={[styles.tabAvatar, focused && styles.tabAvatarOn]}>
              <DriverAvatar name={profile.name} photoUri={profile.photoUri} size={26} showRing={focused} />
            </View>
          ),
        }}
      />
    </Tabs.Navigator>
  );
}

export function RootNavigator() {
  const { session, verified } = useApp();
  const unlocked = Boolean(session && verified);

  return (
    <Stack.Navigator
      key={unlocked ? "app" : session ? "verify" : "gate"}
      initialRouteName={unlocked ? "Main" : session ? "Verify" : "Welcome"}
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }}
    >
      {unlocked ? (
        <>
          <Stack.Screen name="Main" component={DriverTabs} />
          <Stack.Screen name="PostTrip" component={PostTripScreen} />
          <Stack.Screen name="ActiveTrip" component={ActiveTripScreen} />
        </>
      ) : session ? (
        <Stack.Screen name="Verify" component={VerifyScreen} />
      ) : (
        <>
          <Stack.Screen name="Welcome" component={WelcomeScreen} />
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="SignUp" component={SignUpScreen} />
          <Stack.Screen name="Verify" component={VerifyScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  tabAvatar: {
    opacity: 0.72,
  },
  tabAvatarOn: {
    opacity: 1,
  },
});
