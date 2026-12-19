import { useCallback, useMemo } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { DriverAvatar } from "../components/DriverAvatar";
import { PulseDot, RiseIn } from "../components/motion";
import { Paper } from "../components/Paper";
import { StatusPill } from "../components/StatusPill";
import { Eyebrow, Text } from "../components/Text";
import { useApp } from "../context/AppContext";
import { getCity } from "../data/places";
import { formatClock, formatDate, formatKm, modeLabel, money, todayIso } from "../lib/format";
import { tap } from "../lib/haptics";
import { heldSeats } from "../lib/seats";
import { useStackNav } from "../navigation/useStackNav";
import type { DriverPost, SeatRequest } from "../types";
import { colors, fonts, radius } from "../theme";

export function RequestsScreen() {
  const { posts, requests, acceptRequest, declineRequest, profile, refreshSystem, systemOnline, openLanes, claimOpenLane, passOpenLane } = useApp();
  const tabNav = useNavigation();
  const navigation = useStackNav();
  const scheduled = posts
    .filter((post) => post.status === "scheduled")
    .sort((a, b) => a.date.localeCompare(b.date) || a.departMinutes - b.departMinutes);

  const pendingAll = useMemo(
    () => requests.filter((request) => request.status === "pending" && scheduled.some((post) => post.id === request.postId)),
    [requests, scheduled],
  );
  const bookedAll = useMemo(
    () => requests.filter((request) => request.status === "accepted" && scheduled.some((post) => post.id === request.postId)),
    [requests, scheduled],
  );

  useFocusEffect(
    useCallback(() => {
      void refreshSystem();
    }, [refreshSystem]),
  );

  return (
    <Paper>
      <View style={styles.topRow}>
        <View style={styles.topCopy}>
          <Eyebrow>Riders</Eyebrow>
          <Text style={styles.title}>Who is riding</Text>
        </View>
        <DriverAvatar
          name={profile.name}
          photoUri={profile.photoUri}
          size={44}
          onPress={() => tabNav.navigate("Profile" as never)}
        />
      </View>

      <View style={styles.summaryRow}>
        <View style={[styles.summaryChip, styles.summaryPending]}>
          <View style={styles.pendingCount}>
            {pendingAll.length > 0 ? <PulseDot color={colors.clay} /> : null}
            <Text style={styles.summaryCount}>{pendingAll.length}</Text>
          </View>
          <Text style={styles.summaryLabel}>Pending</Text>
        </View>
        <View style={[styles.summaryChip, styles.summaryBooked]}>
          <Text style={[styles.summaryCount, styles.summaryCountBooked]}>{bookedAll.length}</Text>
          <Text style={[styles.summaryLabel, styles.summaryLabelBooked]}>Booked</Text>
        </View>
      </View>

      <Text style={styles.lede}>
        {systemOnline
          ? "Addresses first. Accept pending seat asks, then open booked riders for the active trip."
          : "Swift system offline — reconnect to refresh rider requests."}
      </Text>

      {openLanes.length > 0 ? (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Looking for a driver</Text>
            <Text style={styles.sectionCount}>{openLanes.length}</Text>
          </View>
          {openLanes.map((lane) => {
            const leave = leaveMinutes(lane.date);
            return (
              <RiseIn key={lane.id}>
                <View style={[styles.riderCard, styles.riderPending]}>
                  <Text style={styles.address}>
                    {lane.fromName} to {lane.toName}
                  </Text>
                  <Text style={styles.passengerLine}>
                    {formatDate(lane.date)} · {modeLabel(lane.mode)} · {lane.seats} {lane.seats === 1 ? "seat" : "seats"} · {formatKm(lane.km)}
                  </Text>
                  <Text style={styles.addressLabel}>Fetch</Text>
                  <Text style={styles.address}>{lane.pickup}</Text>
                  <Text style={styles.addressLabel}>Drop</Text>
                  <Text style={styles.address}>{lane.dropoff}</Text>
                  <Text style={styles.passengerLine}>
                    {lane.passengerName} · {lane.phone} · {money(lane.total)} when you accept
                  </Text>
                  <Text style={styles.passengerLine}>
                    {leave == null ? "Too late to leave today." : `You leave at ${formatClock(leave)}.`}
                  </Text>
                  <View style={styles.actions}>
                    <Pressable
                      onPress={() => {
                        void passOpenLane(lane.id).then((result) => {
                          if (!result.ok) Alert.alert("Pass failed", result.message);
                        });
                      }}
                      hitSlop={6}
                      style={styles.declineBtn}
                    >
                      <Text style={styles.decline}>Not my corridor</Text>
                    </Pressable>
                    <Pressable
                      disabled={leave == null}
                      onPress={() => {
                        if (leave == null) return;
                        void claimOpenLane(lane.id, leave).then((result) => {
                          if (!result.ok) {
                            Alert.alert("Accept failed", result.message);
                            return;
                          }
                          tap("success");
                        });
                      }}
                      style={[styles.accept, leave == null && styles.acceptOff]}
                    >
                      <Text style={styles.acceptText}>{leave == null ? "Closed" : "Accept"}</Text>
                    </Pressable>
                  </View>
                </View>
              </RiseIn>
            );
          })}
        </View>
      ) : null}

      {scheduled.length === 0 && openLanes.length === 0 ? <Text style={styles.empty}>Post a departure and riders will land here.</Text> : null}

      {scheduled.map((post) => {
        const from = getCity(post.fromId);
        const to = getCity(post.toId);
        const pending = requests
          .filter((request) => request.postId === post.id && request.status === "pending")
          .sort((a, b) => a.passengerName.localeCompare(b.passengerName));
        const booked = requests
          .filter((request) => request.postId === post.id && request.status === "accepted")
          .sort((a, b) => a.passengerName.localeCompare(b.passengerName));
        const held = heldSeats(post.id, requests);
        if (pending.length === 0 && booked.length === 0) {
          return (
            <View key={post.id} style={styles.corridor}>
              <CorridorHeader from={from?.name} to={to?.name} post={post} held={held} />
              <Text style={styles.emptyInline}>No riders on this departure yet.</Text>
            </View>
          );
        }
        return (
          <View key={post.id} style={styles.corridor}>
            <CorridorHeader from={from?.name} to={to?.name} post={post} held={held} />

            {pending.length > 0 ? (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHead}>
                  <Text style={styles.sectionTitle}>Pending</Text>
                  <Text style={styles.sectionCount}>{pending.length}</Text>
                </View>
                {pending.map((request, index) => (
                  <RiseIn key={request.id} delay={index * 60}>
                  <RiderCard
                    post={post}
                    request={request}
                    held={held}
                    onAccept={() => {
                      void acceptRequest(request.id).then((result) => {
                        if (!result.ok) {
                          Alert.alert("Accept failed", result.message);
                          return;
                        }
                        tap("success");
                      });
                    }}
                    onDecline={() => {
                      void declineRequest(request.id).then((result) => {
                        if (!result.ok) Alert.alert("Decline failed", result.message);
                      });
                    }}
                  />
                  </RiseIn>
                ))}
              </View>
            ) : null}

            {booked.length > 0 ? (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHead}>
                  <Text style={[styles.sectionTitle, styles.sectionTitleBooked]}>Booked</Text>
                  <Text style={[styles.sectionCount, styles.sectionCountBooked]}>{booked.length}</Text>
                </View>
                {booked.map((request) => (
                  <RiderCard
                    key={request.id}
                    post={post}
                    request={request}
                    held={held}
                    onOpenTrip={(navigateTo) => {
                      const bookingId = request.bookingId;
                      if (!bookingId) {
                        Alert.alert("Booking missing", "This rider is held, but the booking id is not on the system yet. Refresh and try again.");
                        return;
                      }
                      navigation.navigate("ActiveTrip", {
                        departureId: post.id,
                        bookingId,
                        fromId: post.fromId,
                        toId: post.toId,
                        passengerName: request.passengerName,
                        phone: request.phone,
                        seats: request.seats,
                        pickup: request.pickup || post.pickup,
                        dropoff: request.dropoff || post.dropoff,
                        pickupLat: request.pickupLat,
                        pickupLng: request.pickupLng,
                        dropoffLat: request.dropoffLat,
                        dropoffLng: request.dropoffLng,
                        date: post.date,
                        departMinutes: post.departMinutes,
                        navigateTo,
                      });
                    }}
                  />
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </Paper>
  );
}

function CorridorHeader({
  from,
  to,
  post,
  held,
}: {
  from?: string;
  to?: string;
  post: DriverPost;
  held: number;
}) {
  return (
    <View style={styles.corridorHead}>
      <Text style={styles.route}>
        {from} to {to}
      </Text>
      <Text style={styles.meta}>
        {formatDate(post.date)} · {formatClock(post.departMinutes)} · {held} of {post.seatsTotal} booked
      </Text>
      {post.note ? <Text style={styles.note}>{post.note}</Text> : null}
    </View>
  );
}

function leaveMinutes(date: string) {
  const now = new Date();
  const today = todayIso(now);
  if (date > today) return 8 * 60;
  if (date < today) return null;
  const ahead = now.getHours() * 60 + now.getMinutes() + 90;
  if (ahead >= 22 * 60) return null;
  return ahead;
}

function RiderCard({
  post,
  request,
  held,
  onAccept,
  onDecline,
  onOpenTrip,
}: {
  post: DriverPost;
  request: SeatRequest;
  held: number;
  onAccept?: () => void;
  onDecline?: () => void;
  onOpenTrip?: (navigateTo?: "fetch" | "drop") => void;
}) {
  const pending = request.status === "pending";
  const room = post.seatsTotal - held;
  const canAccept = pending && (post.mode === "private" ? held === 0 : request.seats <= room);
  const pickup = request.pickup?.trim() || post.pickup;
  const dropoff = request.dropoff?.trim() || post.dropoff;

  return (
    <View style={[styles.riderCard, pending ? styles.riderPending : styles.riderBooked]}>
      <View style={styles.riderTop}>
        <StatusPill status={pending ? "pending" : "accepted"} />
        <Text style={styles.seatsMeta}>
          {request.seats} {request.seats === 1 ? "seat" : "seats"}
        </Text>
      </View>

      <Text style={styles.addressLabel}>Fetch</Text>
      <Text style={styles.address}>{pickup}</Text>
      {!pending ? (
        <Pressable onPress={() => onOpenTrip?.("fetch")} hitSlop={4}>
          <Text style={styles.mapsLink}>Navigate to fetch on map</Text>
        </Pressable>
      ) : null}

      <Text style={styles.addressLabel}>Drop</Text>
      <Text style={styles.address}>{dropoff}</Text>
      {!pending ? (
        <Pressable onPress={() => onOpenTrip?.("drop")} hitSlop={4}>
          <Text style={styles.mapsLink}>Navigate to drop-off on map</Text>
        </Pressable>
      ) : null}

      <Text style={styles.passengerLine}>
        {request.passengerName} · {request.phone}
        {request.fare ? ` · ${money(request.fare)} ${pending ? "when you accept" : "paid to you"}` : ""}
      </Text>

      {pending ? (
        <View style={styles.actions}>
          <Pressable onPress={onDecline} hitSlop={6} style={styles.declineBtn}>
            <Text style={styles.decline}>Decline</Text>
          </Pressable>
          <Pressable
            disabled={!canAccept}
            onPress={onAccept}
            style={[styles.accept, !canAccept && styles.acceptOff]}
          >
            <Text style={styles.acceptText}>{canAccept ? "Accept" : "Full"}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.bookedActions}>
          <Pressable onPress={() => onOpenTrip?.("fetch")} style={styles.navigateBtn}>
            <Text style={styles.navigateText}>Navigate on Swift map</Text>
          </Pressable>
          <Pressable onPress={() => onOpenTrip?.()} style={styles.openTrip}>
            <Text style={styles.openTripText}>Open active trip →</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  topCopy: {
    flex: 1,
  },
  title: {
    fontFamily: fonts.bodySemi,
    fontSize: 28,
    lineHeight: 34,
    marginTop: 6,
  },
  summaryRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  summaryChip: {
    flex: 1,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  summaryPending: {
    backgroundColor: "#1A2F55",
  },
  summaryBooked: {
    backgroundColor: colors.pineSoft,
  },
  pendingCount: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  summaryCount: {
    fontFamily: fonts.bodySemi,
    fontSize: 22,
    color: "#93C5FD",
  },
  summaryCountBooked: {
    color: colors.pine,
  },
  summaryLabel: {
    marginTop: 2,
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: "#93C5FD",
  },
  summaryLabelBooked: {
    color: colors.pine,
  },
  lede: {
    color: colors.inkSoft,
    marginTop: 12,
    marginBottom: 16,
    lineHeight: 21,
  },
  empty: {
    color: colors.mute,
  },
  emptyInline: {
    color: colors.mute,
    fontSize: 13,
    marginTop: 4,
  },
  corridor: {
    marginBottom: 22,
  },
  corridorHead: {
    marginBottom: 10,
  },
  route: {
    fontFamily: fonts.bodySemi,
    fontSize: 18,
    lineHeight: 24,
  },
  meta: {
    color: colors.mute,
    fontSize: 13,
    marginTop: 3,
  },
  note: {
    fontFamily: fonts.bodyMedium,
    color: colors.inkSoft,
    marginTop: 8,
    lineHeight: 20,
  },
  sectionBlock: {
    gap: 10,
    marginBottom: 12,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  sectionTitle: {
    fontFamily: fonts.bodySemi,
    fontSize: 13,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: "#93C5FD",
  },
  sectionTitleBooked: {
    color: colors.pine,
  },
  sectionCount: {
    fontFamily: fonts.bodySemi,
    fontSize: 13,
    color: "#93C5FD",
  },
  sectionCountBooked: {
    color: colors.pine,
  },
  riderCard: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 14,
    backgroundColor: colors.card,
    borderLeftWidth: 4,
  },
  riderPending: {
    borderLeftColor: "#3B82F6",
    backgroundColor: "#152238",
  },
  riderBooked: {
    borderLeftColor: colors.pine,
    backgroundColor: "#10241C",
  },
  riderTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 10,
  },
  seatsMeta: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.mute,
  },
  addressLabel: {
    marginTop: 8,
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: colors.mute,
  },
  address: {
    marginTop: 3,
    fontFamily: fonts.bodySemi,
    fontSize: 17,
    lineHeight: 23,
    color: colors.ink,
  },
  passengerLine: {
    marginTop: 12,
    fontSize: 13,
    color: colors.inkSoft,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 12,
    marginTop: 14,
  },
  declineBtn: {
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  decline: {
    color: colors.mute,
    fontFamily: fonts.bodySemi,
  },
  accept: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  acceptOff: {
    opacity: 0.4,
  },
  acceptText: {
    color: colors.primaryText,
    fontFamily: fonts.bodySemi,
    fontSize: 14,
  },
  mapsLink: {
    marginTop: 6,
    fontFamily: fonts.bodySemi,
    color: colors.focus,
    fontSize: 14,
  },
  bookedActions: {
    marginTop: 14,
    gap: 10,
  },
  navigateBtn: {
    alignSelf: "stretch",
    backgroundColor: colors.ink,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
  },
  navigateText: {
    fontFamily: fonts.bodySemi,
    color: colors.primaryText,
    fontSize: 14,
  },
  openTrip: {
    alignSelf: "flex-start",
    paddingVertical: 4,
  },
  openTripText: {
    fontFamily: fonts.bodySemi,
    color: colors.focus,
    fontSize: 14,
  },
});
