import { useEffect, useMemo, useState } from "react";
import { Alert, Dimensions, Linking, Platform, Pressable, StyleSheet, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import * as Location from "expo-location";
import { Button } from "../components/Button";
import type { LatLng } from "../components/mapGeometry";
import { Paper } from "../components/Paper";
import { RouteMap } from "../components/RouteMap";
import { StatusPill } from "../components/StatusPill";
import { Text } from "../components/Text";
import { TopBar } from "../components/TopBar";
import { getCity, type City } from "../data/places";
import { useRoadRoute } from "../hooks/useRoadRoute";
import { useShareLocation } from "../hooks/useShareLocation";
import { formatClock, formatDate } from "../lib/format";
import { distanceKm, etaMinutes, formatDistance } from "../lib/maps";
import type { RootStackParamList } from "../navigation/types";
import { colors, fonts, radius, space } from "../theme";

type Props = NativeStackScreenProps<RootStackParamList, "ActiveTrip">;
type NavTarget = "fetch" | "drop";

function dialable(phone: string) {
  return phone.replace(/[^\d+]/g, "");
}

function asNavCity(base: City, id: string, name: string, point: LatLng): City {
  return { ...base, id, name, lat: point.latitude, lng: point.longitude, points: base.points };
}

export function ActiveTripScreen({ navigation, route }: Props) {
  const trip = route.params;
  const from = getCity(trip.fromId);
  const to = getCity(trip.toId);
  const { sharing, lastError, start, stop } = useShareLocation();
  const [driverPoint, setDriverPoint] = useState<LatLng | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [navTarget, setNavTarget] = useState<NavTarget | null>(trip.navigateTo ?? null);
  const [locating, setLocating] = useState(false);
  const [mapFocusKey, setMapFocusKey] = useState(0);

  const fetchPoint = useMemo<LatLng>(() => {
    if (trip.pickupLat != null && trip.pickupLng != null) {
      return { latitude: trip.pickupLat, longitude: trip.pickupLng };
    }
    return { latitude: from?.lat ?? 0, longitude: from?.lng ?? 0 };
  }, [from?.lat, from?.lng, trip.pickupLat, trip.pickupLng]);

  const dropPoint = useMemo<LatLng>(() => {
    if (trip.dropoffLat != null && trip.dropoffLng != null) {
      return { latitude: trip.dropoffLat, longitude: trip.dropoffLng };
    }
    return { latitude: to?.lat ?? 0, longitude: to?.lng ?? 0 };
  }, [to?.lat, to?.lng, trip.dropoffLat, trip.dropoffLng]);

  const destination = navTarget === "drop" ? dropPoint : fetchPoint;
  const destinationLabel = navTarget === "drop" ? trip.dropoff : trip.pickup;
  const navigating = navTarget != null;

  const routeOrigin =
    driverPoint ?? (from ? { latitude: from.lat, longitude: from.lng } : null);
  const liveRoute = useRoadRoute(navigating ? routeOrigin : null, navigating ? destination : null, {
    enabled: navigating && Boolean(routeOrigin),
    live: true,
  });
  const corridorRoute = useRoadRoute(fetchPoint, dropPoint, { enabled: !navigating, live: false });
  const activeRoute = navigating ? liveRoute : corridorRoute;

  const remainingKm = useMemo(() => {
    if (activeRoute && navigating) return activeRoute.distanceKm;
    if (!driverPoint) return null;
    return distanceKm(driverPoint, destination);
  }, [activeRoute, destination, driverPoint, navigating]);

  const remainingEta = useMemo(() => {
    if (activeRoute && navigating) return activeRoute.durationMinutes;
    if (remainingKm == null) return null;
    return etaMinutes(remainingKm);
  }, [activeRoute, navigating, remainingKm]);

  useEffect(() => {
    void start(trip.departureId);
    return () => stop();
  }, [start, stop, trip.departureId]);

  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    let alive = true;
    (async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted || !alive) return;
      const accuracy = navigating ? Location.Accuracy.High : Location.Accuracy.Balanced;
      const current = await Location.getCurrentPositionAsync({ accuracy });
      if (!alive) return;
      setDriverPoint({ latitude: current.coords.latitude, longitude: current.coords.longitude });
      if (current.coords.heading != null && current.coords.heading >= 0) {
        setHeading(current.coords.heading);
      }
      sub = await Location.watchPositionAsync(
        {
          accuracy,
          timeInterval: navigating ? 2_000 : 4_000,
          distanceInterval: navigating ? 8 : 20,
        },
        (update) => {
          setDriverPoint({ latitude: update.coords.latitude, longitude: update.coords.longitude });
          if (update.coords.heading != null && update.coords.heading >= 0) {
            setHeading(update.coords.heading);
          }
        },
      );
    })().catch(() => undefined);
    return () => {
      alive = false;
      sub?.remove();
    };
  }, [navigating]);

  async function callPassenger() {
    const number = dialable(trip.phone);
    if (!number) {
      Alert.alert("No number", "This rider has no phone on the booking.");
      return;
    }
    const url = `tel:${number}`;
    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      Alert.alert("Cannot call", "Calling is not available on this device.");
      return;
    }
    await Linking.openURL(url);
  }

  async function messagePassenger() {
    const number = dialable(trip.phone);
    if (!number) {
      Alert.alert("No number", "This rider has no phone on the booking.");
      return;
    }
    const body = encodeURIComponent(
      `Hi ${trip.passengerName.split(" ")[0] || "there"}, I'm your Swift driver — on my way to fetch you at ${trip.pickup}.`,
    );
    const url = Platform.select({
      ios: `sms:${number}&body=${body}`,
      default: `sms:${number}?body=${body}`,
    })!;
    await Linking.openURL(url);
  }

  function beginNav(target: NavTarget) {
    setNavTarget(target);
    if (!sharing) void start(trip.departureId);
  }

  async function pickMyLocation() {
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Location needed", "Allow location so we can show you on the map.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setDriverPoint({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      if (position.coords.heading != null && position.coords.heading >= 0) {
        setHeading(position.coords.heading);
      }
      setMapFocusKey((key) => key + 1);
    } catch {
      Alert.alert("Location failed", "Could not read your position. Try again in a moment.");
    } finally {
      setLocating(false);
    }
  }

  if (!from || !to) {
    return (
      <Paper header={<TopBar title="Active trip" onBack={() => navigation.goBack()} />}>
        <Text>That corridor is not on the map.</Text>
      </Paper>
    );
  }

  const mapHeight = navigating
    ? Math.round(Dimensions.get("window").height * 0.58)
    : 360;

  const navOrigin = driverPoint ?? { latitude: from.lat, longitude: from.lng };
  const mapFrom = navigating
    ? asNavCity(from, "nav-you", "You", navOrigin)
    : from;
  const mapTo = navigating
    ? asNavCity(to, "nav-dest", navTarget === "drop" ? "Drop-off" : "Fetch", destination)
    : to;
  const mapFromCoord = navigating ? navOrigin : fetchPoint;
  const mapToCoord = navigating ? destination : dropPoint;

  const caption = navigating
    ? remainingKm == null
      ? navTarget === "drop"
        ? "Drop-off mode · road route to the rider's end point"
        : "Fetch mode · road route to the rider's pickup"
      : `Navigating · ${formatDistance(remainingKm)} · ~${remainingEta ?? etaMinutes(remainingKm)} min`
    : sharing
      ? "Sharing live GPS with passenger · pick Navigate to fetch or drop-off"
      : "Live GPS starting… · pick Navigate to fetch or drop-off";

  const mapDrivers = driverPoint
    ? [
        {
          id: "you",
          name: "You",
          rating: 5,
          latitude: driverPoint.latitude,
          longitude: driverPoint.longitude,
          heading,
          etaLabel: navigating
            ? remainingKm != null
              ? formatDistance(remainingKm)
              : "Live"
            : sharing
              ? "Live"
              : undefined,
        },
      ]
    : [];

  const chipRow = (
    <View style={[styles.editRow, navigating && styles.editRowNav]}>
      <Pressable
        onPress={() => beginNav("fetch")}
        style={[styles.editChip, navTarget === "fetch" && styles.editChipOn]}
      >
        <Text style={[styles.editChipText, navTarget === "fetch" && styles.editChipTextOn]}>
          Navigate to fetch
        </Text>
      </Pressable>
      <Pressable
        onPress={() => beginNav("drop")}
        style={[styles.editChip, navTarget === "drop" && styles.editChipOn]}
      >
        <Text style={[styles.editChipText, navTarget === "drop" && styles.editChipTextOn]}>
          Navigate to drop-off
        </Text>
      </Pressable>
      <Pressable onPress={() => void pickMyLocation()} style={[styles.editChip, styles.editChipAccent]}>
        <Text style={[styles.editChipText, styles.editChipTextAccent]}>
          {locating ? "Locating…" : "My location"}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <Paper
      scroll={!navigating}
      header={
        <TopBar
          title={navigating ? (navTarget === "drop" ? "To drop-off" : "To fetch") : "Active trip"}
          subtitle={
            navigating
              ? destinationLabel
              : `${formatDate(trip.date)} · ${formatClock(trip.departMinutes)}`
          }
          onBack={() => {
            if (navigating) {
              setNavTarget(null);
              return;
            }
            navigation.goBack();
          }}
        />
      }
      footer={
        <View style={styles.footer}>
          <View style={styles.footerActions}>
            <Pressable style={styles.circleBtn} onPress={() => void callPassenger()}>
              <Text style={styles.circleLabel}>Call</Text>
            </Pressable>
            <Pressable style={styles.circleBtn} onPress={() => void messagePassenger()}>
              <Text style={styles.circleLabel}>SMS</Text>
            </Pressable>
            {navigating ? (
              <Pressable style={[styles.circleBtn, styles.circlePrimary]} onPress={() => setNavTarget(null)}>
                <Text style={[styles.circleLabel, styles.circleLabelOn]}>End nav</Text>
              </Pressable>
            ) : (
              <Pressable style={[styles.circleBtn, styles.circlePrimary]} onPress={() => beginNav("fetch")}>
                <Text style={[styles.circleLabel, styles.circleLabelOn]}>Navigate</Text>
              </Pressable>
            )}
          </View>
          {navigating ? (
            <Button
              label={navTarget === "fetch" ? "Switch to drop-off" : "Switch to fetch"}
              tone="ghost"
              onPress={() => beginNav(navTarget === "fetch" ? "drop" : "fetch")}
            />
          ) : (
            <Button
              label={sharing ? "Live GPS on · keep driving" : "Start live GPS"}
              onPress={() => {
                if (sharing) return;
                void start(trip.departureId);
              }}
            />
          )}
        </View>
      }
    >
      {navigating ? (
        <View style={styles.navLayout}>
          {chipRow}
          <RouteMap
            key={`nav-${mapFocusKey}-${navTarget}`}
            from={mapFrom}
            to={mapTo}
            fromCoordinate={mapFromCoord}
            toCoordinate={mapToCoord}
            fromLabel={navTarget === "drop" ? trip.pickup : null}
            toLabel={destinationLabel}
            path={activeRoute?.coordinates}
            height={mapHeight}
            bleed
            movable
            showUserLocation
            showEndpointLabels
            caption={caption}
            drivers={mapDrivers}
          />
          <View style={styles.navCard}>
            <Text style={styles.navEyebrow}>{navTarget === "drop" ? "Drop-off" : "Fetch"}</Text>
            <Text style={styles.navAddress}>{destinationLabel}</Text>
            <Text style={styles.navMeta}>
              {trip.passengerName}
              {remainingKm != null
                ? ` · ${formatDistance(remainingKm)} · ~${remainingEta ?? etaMinutes(remainingKm)} min`
                : " · waiting for GPS"}
            </Text>
          </View>
        </View>
      ) : (
        <>
          {chipRow}
          <View style={[styles.map, styles.mapAfterEdit]}>
            <RouteMap
              key={`idle-${mapFocusKey}`}
              from={mapFrom}
              to={mapTo}
              fromCoordinate={mapFromCoord}
              toCoordinate={mapToCoord}
              fromLabel={trip.pickup || null}
              toLabel={trip.dropoff || null}
              path={activeRoute?.coordinates}
              height={mapHeight}
              bleed
              movable
              showUserLocation
              showEndpointLabels
              caption={caption}
              drivers={mapDrivers}
            />
          </View>
          <View style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.name}>{trip.passengerName}</Text>
              <StatusPill status={sharing ? "enroute" : "scheduled"} label={sharing ? "Live GPS" : "Starting"} />
            </View>
            <Text style={styles.meta}>
              {trip.seats} {trip.seats === 1 ? "seat" : "seats"} · {trip.phone}
            </Text>
            {lastError ? <Text style={styles.error}>{lastError}</Text> : null}
            <Text style={styles.section}>Fetch here</Text>
            <Text style={styles.address}>{trip.pickup}</Text>
            <Text style={styles.section}>Drop here</Text>
            <Text style={styles.address}>{trip.dropoff}</Text>
          </View>
          <Text style={styles.hint}>
            Navigation stays in Swift — your live pin and route update on this map while you drive.
          </Text>
        </>
      )}
    </Paper>
  );
}

const styles = StyleSheet.create({
  editRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10,
  },
  editRowNav: {
    marginHorizontal: space[5],
    marginTop: 4,
  },
  editChip: {
    backgroundColor: colors.paperDeep,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  editChipOn: {
    backgroundColor: colors.ink,
  },
  editChipAccent: {
    backgroundColor: colors.focus,
  },
  editChipText: {
    fontFamily: fonts.bodySemi,
    fontSize: 13,
    color: colors.ink,
  },
  editChipTextOn: {
    color: colors.primaryText,
  },
  editChipTextAccent: {
    color: colors.ink,
  },
  map: {
    marginHorizontal: -space[5],
    marginTop: -space[3],
    marginBottom: 4,
  },
  mapAfterEdit: {
    marginTop: 0,
  },
  navLayout: {
    flex: 1,
  },
  footer: {
    gap: 12,
  },
  footerActions: {
    flexDirection: "row",
    gap: 10,
  },
  circleBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.paperDeep,
    borderRadius: radius.md,
    paddingVertical: 12,
  },
  circlePrimary: {
    backgroundColor: colors.ink,
  },
  circleLabel: {
    fontFamily: fonts.bodySemi,
    fontSize: 14,
    color: colors.ink,
  },
  circleLabelOn: {
    color: colors.primaryText,
  },
  card: {
    marginTop: 14,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 14,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  name: {
    flex: 1,
    fontFamily: fonts.bodySemi,
    fontSize: 20,
  },
  meta: {
    color: colors.mute,
    marginTop: 4,
    fontSize: 13,
  },
  error: {
    color: colors.clay,
    marginTop: 8,
    fontSize: 13,
  },
  section: {
    marginTop: 14,
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.mute,
  },
  address: {
    marginTop: 4,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  hint: {
    marginTop: space[4],
    color: colors.mute,
    fontSize: 13,
    lineHeight: 19,
  },
  navCard: {
    marginTop: 12,
    marginHorizontal: space[5],
    marginBottom: space[3],
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 14,
  },
  navEyebrow: {
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: colors.mute,
  },
  navAddress: {
    marginTop: 4,
    fontFamily: fonts.bodySemi,
    fontSize: 18,
    lineHeight: 24,
    color: colors.ink,
  },
  navMeta: {
    marginTop: 6,
    color: colors.inkSoft,
    fontSize: 13,
  },
});
