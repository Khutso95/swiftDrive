import { useCallback, useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Button } from "../components/Button";
import { PulseDot, RiseIn } from "../components/motion";
import { DriverAvatar } from "../components/DriverAvatar";
import { Paper } from "../components/Paper";
import { RouteMap } from "../components/RouteMap";
import { StatusPill } from "../components/StatusPill";
import { Eyebrow, Text } from "../components/Text";
import { useApp } from "../context/AppContext";
import { cities, corridors, getCity } from "../data/places";
import { useShareLocation } from "../hooks/useShareLocation";
import { departureBookings, type BookingDto } from "../lib/api";
import { formatClock, formatDate, formatKm, modeLabel, money, todayIso } from "../lib/format";
import { hash } from "../lib/hash";
import { heldSeats, openPending } from "../lib/seats";
import { useStackNav } from "../navigation/useStackNav";
import { colors, fonts, radius } from "../theme";

export function DriveScreen() {
  const { posts, requests, cancelPost, profile, earnings, refreshSystem, systemOnline, driverId } = useApp();
  const navigation = useStackNav();
  const tabNav = useNavigation();
  const { sharingId, sharing, lastError, start, stop } = useShareLocation();
  const pending = openPending(posts, requests);
  const scheduled = posts.filter((post) => post.status === "scheduled");
  const cancelled = posts.filter((post) => post.status === "cancelled");
  const today = todayIso();
  const [bookingsByPost, setBookingsByPost] = useState<Record<string, BookingDto[]>>({});
  const nextPost = scheduled[0];
  const home = getCity(profile.homeCityId) ?? getCity("jhb")!;

  const mapCorridor = useMemo(() => {
    if (nextPost) {
      const from = getCity(nextPost.fromId);
      const to = getCity(nextPost.toId);
      if (from && to) {
        return {
          from,
          to,
          caption: `${from.name} → ${to.name} · ${formatDate(nextPost.date)} · ${formatClock(nextPost.departMinutes)}`,
        };
      }
    }
    const demand = corridors.find((corridor) => corridor.fromId === home.id) ?? corridors[0];
    const from = getCity(demand.fromId) ?? home;
    const to = getCity(demand.toId);
    if (!to) return { from: home, to: undefined, caption: "Post a departure that crosses a provincial border" };
    return {
      from,
      to,
      caption: `Live map · try ${from.name} → ${to.name}`,
    };
  }, [home, nextPost]);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      const load = async () => {
        const refreshed = await refreshSystem();
        if (!alive || !refreshed) return;
        const next: Record<string, BookingDto[]> = {};
        await Promise.all(
          refreshed
            .filter((post) => post.status === "scheduled")
            .slice(0, 20)
            .map(async (post) => {
              try {
                next[post.id] = await departureBookings(post.id);
              } catch {
                next[post.id] = [];
              }
            }),
        );
        if (alive) setBookingsByPost(next);
      };
      void load();
      return () => {
        alive = false;
      };
    }, [refreshSystem]),
  );

  return (
    <Paper footer={<Button label="Post a departure" onPress={() => navigation.navigate("PostTrip")} />}>
      <View style={styles.topRow}>
        <View style={styles.topCopy}>
          <Eyebrow>Live map · South Africa</Eyebrow>
          <Text style={styles.welcome}>{profile.name.split(" ")[0] || "Driver"}</Text>
        </View>
        <DriverAvatar
          name={profile.name}
          photoUri={profile.photoUri}
          size={48}
          onPress={() => tabNav.navigate("Profile" as never)}
        />
      </View>
      <Text style={styles.title}>Where are you driving?</Text>
      <Text style={styles.lede}>
        Your next corridor on the map — post a departure, share live GPS, and open active trips for riders.
      </Text>

      <View style={styles.map}>
        <RouteMap
          from={mapCorridor.from}
          to={mapCorridor.to}
          height={300}
          cities={cities}
          movable
          showUserLocation
          showEndpointLabels
          caption={mapCorridor.caption}
        />
      </View>

      <RiseIn>
      <View style={styles.earn}>
        <View style={styles.earnCopy}>
          <Text style={styles.earnLabel}>Confirmed fares</Text>
          <Text style={styles.earnAmount}>{money(earnings)}</Text>
        </View>
        <Text style={styles.earnHint}>
          {systemOnline
            ? pending.length === 0
              ? `Bound as ${driverId} · no one waiting`
              : `Bound as ${driverId} · ${pending.length} waiting on a yes`
            : "Swift system offline — reconnect to refresh."}
        </Text>
      </View>
      </RiseIn>

      <Text style={styles.section}>Your departures</Text>
      {scheduled.length === 0 ? (
        <Text style={styles.empty}>Post a departure between two provinces. Sample riders will ask for seats.</Text>
      ) : null}

      {scheduled.map((post) => {
        const from = getCity(post.fromId);
        const to = getCity(post.toId);
        const held = heldSeats(post.id, requests);
        const waiting = requests.filter((request) => request.postId === post.id && request.status === "pending").length;
        return (
          <View key={post.id} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.route}>
                {from?.name} to {to?.name}
              </Text>
              <StatusPill status="scheduled" />
            </View>
            <Text style={styles.meta}>
              {formatDate(post.date)} · {formatClock(post.departMinutes)} · {formatKm(post.km)}
            </Text>
            <Text style={styles.meta}>
              {modeLabel(post.mode)} · {held} of {post.seatsTotal} seats held · {money(post.price)}
              {post.mode === "shared" ? " per seat" : " for the car"}
            </Text>
            <View style={styles.waitingRow}>
              {waiting > 0 ? <PulseDot color={colors.clay} /> : null}
              <Text style={styles.waiting}>
                {waiting === 0 ? "No open requests" : `${waiting} open request${waiting === 1 ? "" : "s"}`}
              </Text>
            </View>
            {(bookingsByPost[post.id] ?? []).map((booking) => {
              const openTrip = (navigateTo?: "fetch" | "drop") =>
                navigation.navigate("ActiveTrip", {
                  departureId: post.id,
                  bookingId: booking.id,
                  fromId: post.fromId,
                  toId: post.toId,
                  passengerName: booking.passengerName,
                  phone: booking.phone,
                  seats: booking.seats,
                  pickup: booking.pickup,
                  dropoff: booking.dropoff,
                  pickupLat: booking.pickupLat,
                  pickupLng: booking.pickupLng,
                  dropoffLat: booking.dropoffLat,
                  dropoffLng: booking.dropoffLng,
                  date: post.date,
                  departMinutes: post.departMinutes,
                  navigateTo,
                });
              return (
                <View key={booking.id} style={styles.rider}>
                  <Text style={styles.riderName}>
                    {booking.passengerName} · {booking.seats} {booking.seats === 1 ? "seat" : "seats"}
                  </Text>
                  <Text style={styles.riderFetch}>Fetch at {booking.pickup}</Text>
                  <Pressable onPress={() => openTrip("fetch")} hitSlop={4}>
                    <Text style={styles.riderMaps}>Navigate to fetch on map</Text>
                  </Pressable>
                  <Text style={styles.riderFetch}>Drop at {booking.dropoff}</Text>
                  <Text style={styles.riderPhone}>{booking.phone}</Text>
                  <View style={styles.riderActions}>
                    <Pressable style={styles.riderNavigate} onPress={() => openTrip("fetch")}>
                      <Text style={styles.riderNavigateText}>Navigate</Text>
                    </Pressable>
                    <Pressable onPress={() => openTrip()}>
                      <Text style={styles.riderOpen}>Open active trip →</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
            {post.date <= today ? (
              <Pressable
                style={styles.shareBtn}
                onPress={() => {
                  if (sharingId === post.id) {
                    stop();
                    return;
                  }
                  void start(post.id);
                }}
              >
                <Text style={styles.shareLabel}>
                  {sharingId === post.id && sharing ? "Stop live GPS" : "Share live GPS"}
                </Text>
              </Pressable>
            ) : null}
            {sharingId === post.id && lastError ? <Text style={styles.shareError}>{lastError}</Text> : null}
            {sharingId === post.id && sharing && !lastError ? (
              <Text style={styles.shareHint}>Passengers on this departure see your pin live.</Text>
            ) : null}
            <Pressable
              onPress={() =>
                Alert.alert("Cancel this departure?", "Pending requests are declined on the Swift system.", [
                  { text: "Keep it", style: "cancel" },
                  {
                    text: "Cancel departure",
                    style: "destructive",
                    onPress: () => {
                      if (sharingId === post.id) stop();
                      void cancelPost(post.id).then((result) => {
                        if (!result.ok) Alert.alert("Cancel failed", result.message);
                      });
                    },
                  },
                ])
              }
            >
              <Text style={styles.cancel}>Cancel departure</Text>
            </Pressable>
          </View>
        );
      })}

      {cancelled.length > 0 ? <Text style={styles.section}>Cancelled</Text> : null}
      {cancelled.map((post) => {
        const from = getCity(post.fromId);
        const to = getCity(post.toId);
        return (
          <View key={post.id} style={[styles.card, styles.cardMuted]}>
            <View style={styles.cardTop}>
              <Text style={styles.route}>
                {from?.name} to {to?.name}
              </Text>
              <StatusPill status="cancelled" />
            </View>
            <Text style={styles.meta}>
              {formatDate(post.date)} · {formatClock(post.departMinutes)}
            </Text>
          </View>
        );
      })}

      <Text style={styles.section}>Corridors people run</Text>
      <Text style={styles.sectionHint}>Tap to prefill Post trip — same idea as passenger search shortcuts.</Text>
      {corridors.map((corridor) => {
        const from = getCity(corridor.fromId);
        const to = getCity(corridor.toId);
        if (!from || !to) return null;
        const seats = 16 + (hash(`${corridor.fromId}:${corridor.toId}`) % 34);
        return (
          <Pressable
            key={`${corridor.fromId}-${corridor.toId}`}
            style={({ pressed }) => [styles.demand, pressed && styles.pressed]}
            onPress={() => navigation.navigate("PostTrip", { fromId: corridor.fromId, toId: corridor.toId })}
          >
            <View style={styles.demandCopy}>
              <Text style={styles.demandRoute}>
                {from.name} to {to.name}
              </Text>
              <Text style={styles.meta}>{seats} seat requests in a typical week</Text>
              <Text style={styles.demandBlurb}>{corridor.blurb}</Text>
            </View>
            <Text style={styles.postLink}>Post →</Text>
          </Pressable>
        );
      })}
    </Paper>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 4,
  },
  topCopy: {
    flex: 1,
  },
  welcome: {
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    marginTop: 4,
  },
  title: {
    fontFamily: fonts.bodySemi,
    fontSize: 28,
    lineHeight: 34,
    marginTop: 8,
  },
  lede: {
    color: colors.mute,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
    marginBottom: 14,
  },
  map: {
    marginBottom: 14,
    borderRadius: 16,
    overflow: "hidden",
  },
  earn: {
    backgroundColor: colors.night,
    borderRadius: radius.lg,
    padding: 14,
    marginBottom: 8,
  },
  earnCopy: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 12,
  },
  earnLabel: {
    color: colors.paperMute,
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  earnAmount: {
    fontFamily: fonts.bodySemi,
    color: colors.ink,
    fontSize: 28,
    lineHeight: 32,
  },
  earnHint: {
    color: colors.paperMute,
    marginTop: 6,
    fontSize: 13,
  },
  empty: {
    color: colors.inkSoft,
    lineHeight: 21,
    marginBottom: 12,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 14,
    marginBottom: 10,
  },
  cardMuted: {
    opacity: 0.72,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  route: {
    flex: 1,
    fontFamily: fonts.bodySemi,
    fontSize: 18,
    lineHeight: 24,
  },
  meta: {
    color: colors.mute,
    fontSize: 13,
    marginTop: 4,
  },
  waitingRow: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  waiting: {
    fontFamily: fonts.bodyMedium,
  },
  rider: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  riderName: {
    fontFamily: fonts.bodySemi,
    fontSize: 14,
  },
  riderFetch: {
    color: colors.ink,
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  riderMaps: {
    marginTop: 4,
    fontFamily: fonts.bodySemi,
    color: colors.focus,
    fontSize: 13,
  },
  riderPhone: {
    color: colors.mute,
    fontSize: 12,
    marginTop: 4,
  },
  riderActions: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  riderNavigate: {
    backgroundColor: colors.ink,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  riderNavigateText: {
    fontFamily: fonts.bodySemi,
    color: colors.primaryText,
    fontSize: 13,
  },
  riderOpen: {
    fontFamily: fonts.bodySemi,
    fontSize: 13,
    color: colors.focus,
  },
  shareBtn: {
    marginTop: 12,
    alignSelf: "flex-start",
    backgroundColor: colors.night,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  shareLabel: {
    color: colors.primaryText,
    fontFamily: fonts.bodySemi,
    fontSize: 13,
  },
  shareHint: {
    color: colors.mute,
    fontSize: 12,
    marginTop: 6,
  },
  shareError: {
    color: colors.clay,
    fontSize: 12,
    marginTop: 6,
  },
  cancel: {
    color: colors.clay,
    fontFamily: fonts.bodySemi,
    marginTop: 10,
  },
  section: {
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    marginTop: 16,
    marginBottom: 10,
  },
  sectionHint: {
    color: colors.mute,
    fontSize: 13,
    marginTop: -4,
    marginBottom: 10,
  },
  demand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 14,
    marginBottom: 8,
  },
  pressed: {
    backgroundColor: colors.paperDeep,
  },
  demandCopy: {
    flex: 1,
  },
  demandRoute: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
  },
  demandBlurb: {
    fontFamily: fonts.bodyMedium,
    color: colors.mute,
    fontSize: 13,
    marginTop: 4,
  },
  postLink: {
    fontFamily: fonts.bodySemi,
    color: colors.ink,
    fontSize: 13,
  },
});
