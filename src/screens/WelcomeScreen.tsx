import { StatusBar } from "expo-status-bar";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { CorridorMark } from "../components/motion";
import { Text } from "../components/Text";
import { tap } from "../lib/haptics";
import type { RootStackParamList } from "../navigation/types";
import { colors, fonts, radius, space } from "../theme";

type Props = NativeStackScreenProps<RootStackParamList, "Welcome">;

export function WelcomeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space[7], paddingBottom: insets.bottom + space[5] },
        ]}
      >
        <Text style={styles.mark}>SWIFT DRIVER</Text>
        <Text style={styles.headline}>Interprovincial departures across South Africa</Text>
        <Text style={styles.sub}>
          Sign up or log in, verify with your ID and a facial scan, then post corridors and fill seats.
        </Text>

        <View style={styles.panel}>
          <CorridorMark
            routes={[
              [
                { city: "Pretoria", meta: "Gauteng · 06:00" },
                { city: "Polokwane", meta: "Limpopo · 10 seats" },
              ],
              [
                { city: "Johannesburg", meta: "Gauteng · shared" },
                { city: "Durban", meta: "KwaZulu-Natal" },
              ],
              [
                { city: "Cape Town", meta: "Western Cape" },
                { city: "Gqeberha", meta: "Eastern Cape" },
              ],
            ]}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            tap("medium");
            navigation.navigate("SignUp");
          }}
          style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
        >
          <Text style={styles.primaryTitle}>Sign up</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            tap("light");
            navigation.navigate("Login");
          }}
          style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
        >
          <Text style={styles.secondaryTitle}>Log in</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: space[5],
    justifyContent: "center",
  },
  mark: {
    fontFamily: fonts.bodySemi,
    color: colors.ink,
    letterSpacing: 3,
    fontSize: 13,
    marginBottom: space[4],
  },
  headline: {
    fontFamily: fonts.bodySemi,
    color: colors.ink,
    fontSize: 36,
    lineHeight: 42,
  },
  sub: {
    color: colors.mute,
    fontSize: 16,
    lineHeight: 24,
    marginTop: space[3],
    marginBottom: space[6],
  },
  panel: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: space[4],
    marginBottom: space[6],
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
  },
  line: {
    width: 2,
    height: 18,
    backgroundColor: colors.line,
    marginLeft: 4,
    marginVertical: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.ink,
  },
  dotOpen: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: colors.ink,
  },
  city: {
    fontFamily: fonts.bodySemi,
    fontSize: 17,
  },
  meta: {
    color: colors.mute,
    fontSize: 13,
    marginTop: 1,
  },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space[3],
  },
  primaryTitle: {
    fontFamily: fonts.bodySemi,
    color: colors.primaryText,
    fontSize: 16,
  },
  secondary: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.line,
  },
  secondaryTitle: {
    fontFamily: fonts.bodySemi,
    color: colors.ink,
    fontSize: 16,
  },
  pressed: {
    opacity: 0.88,
  },
});
