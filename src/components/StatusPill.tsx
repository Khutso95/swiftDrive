import { StyleSheet, View } from "react-native";
import { colors, fonts } from "../theme";
import { Text } from "./Text";

export type PillTone = "confirmed" | "enroute" | "completed" | "cancelled" | "pending" | "accepted" | "scheduled";

const tones: Record<PillTone, { background: string; color: string; label: string }> = {
  confirmed: { background: colors.pineSoft, color: colors.pine, label: "Booked" },
  enroute: { background: colors.paperDeep, color: colors.ink, label: "On the road" },
  completed: { background: colors.paperDeep, color: colors.inkSoft, label: "Arrived" },
  cancelled: { background: colors.claySoft, color: colors.clay, label: "Cancelled" },
  pending: { background: "#1A2F55", color: "#93C5FD", label: "Pending" },
  accepted: { background: colors.pineSoft, color: colors.pine, label: "Booked" },
  scheduled: { background: colors.pineSoft, color: colors.pine, label: "Listed" },
};

export function StatusPill({ status, label }: { status: PillTone; label?: string }) {
  const tone = tones[status];
  return (
    <View style={[styles.pill, { backgroundColor: tone.background }]}>
      <Text style={[styles.label, { color: tone.color }]}>{label ?? tone.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  label: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
  },
});
