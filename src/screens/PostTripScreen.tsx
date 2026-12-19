import Ionicons from "@expo/vector-icons/Ionicons";
import * as Location from "expo-location";
import { useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AddressField } from "../components/AddressField";
import { AddressSearchSheet } from "../components/AddressSearchSheet";
import { Button } from "../components/Button";
import { ChoiceRow, Stepper, TimeField } from "../components/Controls";
import type { LatLng } from "../components/mapGeometry";
import { Field } from "../components/Field";
import { Paper } from "../components/Paper";
import { RouteMap } from "../components/RouteMap";
import { TopBar } from "../components/TopBar";
import { Text } from "../components/Text";
import { useApp } from "../context/AppContext";
import { durationMinutes, quote, roadKm, suggestedVehicleName, vehicleMeta } from "../data/offers";
import { getCity, nearestCity } from "../data/places";
import { reverseGeocode } from "../lib/address";
import type { PlaceSuggestion } from "../lib/placesSearch";
import { addDays, formatDuration, formatKm, money, todayIso } from "../lib/format";
import { tap } from "../lib/haptics";
import type { RootStackParamList } from "../navigation/types";
import { colors, fonts, radius, space } from "../theme";
import type { RideMode, VehicleType } from "../types";

type Props = NativeStackScreenProps<RootStackParamList, "PostTrip">;

function vehiclesFor(mode: RideMode): VehicleType[] {
  return mode === "shared" ? ["minibus", "suv"] : ["sedan", "suv", "luxury", "minibus"];
}

/** Default leave time about 90 minutes from now. The day is chosen from that clock, not by the driver. */
function defaultDepartMinutes(now = new Date()) {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const suggested = Math.ceil((nowMinutes + 90) / 15) * 15;
  if (suggested <= 23 * 60 + 45) return suggested;
  return 8 * 60;
}

export function PostTripScreen({ navigation, route }: Props) {
  const { profile, addPost } = useApp();
  const home = getCity(profile.homeCityId) ?? getCity("jhb")!;
  const presetFromCity =
    route.params?.fromId && getCity(route.params.fromId) ? getCity(route.params.fromId)! : home;
  const presetToCity = route.params?.toId ? getCity(route.params.toId) : undefined;

  const [fromAddress, setFromAddress] = useState(
    presetFromCity ? `${presetFromCity.name}, ${presetFromCity.province}` : "",
  );
  const [toAddress, setToAddress] = useState(
    presetToCity ? `${presetToCity.name}, ${presetToCity.province}` : "",
  );
  const [fromId, setFromId] = useState(presetFromCity.id);
  const [toId, setToId] = useState<string | null>(presetToCity?.id ?? null);
  const [fromCoord, setFromCoord] = useState<LatLng>({
    latitude: presetFromCity.lat,
    longitude: presetFromCity.lng,
  });
  const [toCoord, setToCoord] = useState<LatLng | null>(
    presetToCity ? { latitude: presetToCity.lat, longitude: presetToCity.lng } : null,
  );
  const [departMinutes, setDepartMinutes] = useState(() => defaultDepartMinutes());
  const date = useMemo(() => {
    const now = new Date();
    const today = todayIso(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    return departMinutes > nowMinutes ? today : addDays(today, 1);
  }, [departMinutes]);
  const [mode, setMode] = useState<RideMode>("shared");
  const [vehicleType, setVehicleType] = useState<VehicleType>("minibus");
  const [seats, setSeats] = useState(vehicleMeta.minibus.capacity);
  const [vehicleName, setVehicleName] = useState(suggestedVehicleName.minibus);
  const [note, setNote] = useState("");
  const [price, setPrice] = useState(0);
  const [priceTouched, setPriceTouched] = useState(false);
  const [editing, setEditing] = useState<"from" | "to">(presetToCity ? "to" : "from");
  const [picking, setPicking] = useState<"from" | "to" | null>(null);
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const from = getCity(fromId);
  const to = toId ? getCity(toId) : undefined;
  const sameProvince = Boolean(from && to && from.province === to.province);
  const km =
    fromCoord && toCoord && from && to && !sameProvince
      ? roadKm(
          { lat: fromCoord.latitude, lng: fromCoord.longitude },
          { lat: toCoord.latitude, lng: toCoord.longitude },
        )
      : 0;
  const suggested = km ? quote(km, mode, vehicleType) : 0;
  const shownPrice = priceTouched ? price : suggested;
  const options = vehiclesFor(mode);

  const caption = useMemo(() => {
    if (editing === "from") return "Search your start address, or drag the pin";
    if (!toAddress.trim()) return "Search your destination address";
    if (sameProvince && from) return `Both places are in ${from.province}`;
    if (fromAddress && toAddress) return `${fromAddress} → ${toAddress}`;
    return "South Africa · choose both addresses";
  }, [editing, from, fromAddress, sameProvince, toAddress]);

  function changeMode(next: RideMode) {
    setMode(next);
    const nextOptions = vehiclesFor(next);
    if (!nextOptions.includes(vehicleType)) changeVehicle(nextOptions[0]);
    else setPriceTouched(false);
  }

  function changeVehicle(next: VehicleType) {
    setVehicleType(next);
    setSeats(vehicleMeta[next].capacity);
    setVehicleName(suggestedVehicleName[next]);
    setPriceTouched(false);
  }

  function nudge(delta: number) {
    const floor = mode === "shared" ? 100 : 300;
    setPrice(Math.max(floor, shownPrice + delta));
    setPriceTouched(true);
  }

  async function applyCoordinate(role: "from" | "to", latitude: number, longitude: number, label?: string) {
    const city = nearestCity(latitude, longitude);
    const point = { latitude, longitude };
    const resolved = label ?? (await reverseGeocode(point).catch(() => null)) ?? `${city.name}, ${city.province}`;
    if (role === "from") {
      if (toId && city.id === toId) {
        Alert.alert("Same area", "From and To must be in different provinces.");
        return;
      }
      setFromId(city.id);
      setFromCoord(point);
      setFromAddress(resolved);
      setPriceTouched(false);
      return;
    }
    if (city.id === fromId) {
      Alert.alert("Same area", "Pick a destination in another province.");
      return;
    }
    setToId(city.id);
    setToCoord(point);
    setToAddress(resolved);
    setPriceTouched(false);
  }

  async function selectPlace(role: "from" | "to", place: PlaceSuggestion) {
    const label = place.secondary ? `${place.label}, ${place.secondary}` : place.label;
    await applyCoordinate(role, place.latitude, place.longitude, label);
    setPicking(null);
    setEditing(role === "from" ? "to" : "from");
  }

  function swap() {
    if (!toId || !toCoord) return;
    const nextFromId = toId;
    const nextToId = fromId;
    const nextFromCoord = toCoord;
    const nextToCoord = fromCoord;
    const nextFromAddress = toAddress;
    const nextToAddress = fromAddress;
    setFromId(nextFromId);
    setToId(nextToId);
    setFromCoord(nextFromCoord);
    setToCoord(nextToCoord);
    setFromAddress(nextFromAddress);
    setToAddress(nextToAddress);
    setPriceTouched(false);
  }

  async function pickMyLocation() {
    setLocating(true);
    setEditing("from");
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Location needed", "Allow location so we can fill your start address.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await applyCoordinate("from", position.coords.latitude, position.coords.longitude);
    } catch {
      Alert.alert("Location failed", "Could not read your position. Type your address instead.");
    } finally {
      setLocating(false);
    }
  }

  async function publish() {
    if (busy || shownPrice <= 0) return;
    const fromText = fromAddress.trim();
    const toText = toAddress.trim();
    if (fromText.length < 3 || toText.length < 3 || !toCoord) {
      setError("Choose both a From and To address.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const originPoint = fromCoord;
      const destinationPoint = toCoord;
      const originCity = nearestCity(originPoint.latitude, originPoint.longitude);
      const destinationCity = nearestCity(destinationPoint.latitude, destinationPoint.longitude);
      if (originCity.province === destinationCity.province) {
        setError(`Both places are in ${originCity.province}. Cross a provincial border.`);
        return;
      }
      setFromId(originCity.id);
      setToId(destinationCity.id);

      const spanKm = roadKm(
        { lat: originPoint.latitude, lng: originPoint.longitude },
        { lat: destinationPoint.latitude, lng: destinationPoint.longitude },
      );
      const minutes = durationMinutes(spanKm);
      const result = await addPost({
        fromId: originCity.id,
        toId: destinationCity.id,
        date,
        departMinutes,
        arriveMinutes: departMinutes + minutes,
        km: spanKm,
        mode,
        vehicleType,
        vehicleName: vehicleName.trim() || suggestedVehicleName[vehicleType],
        seatsTotal: seats,
        price: shownPrice,
        pickup: fromText,
        dropoff: toText,
        note: note.trim(),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      tap("success");
      navigation.goBack();
    } finally {
      setBusy(false);
    }
  }

  const canPublish =
    fromAddress.trim().length >= 3 &&
    toAddress.trim().length >= 3 &&
    Boolean(toCoord) &&
    !sameProvince &&
    shownPrice > 0 &&
    !busy;

  return (
    <Paper
      header={<TopBar title="Post a departure" onBack={() => navigation.goBack()} />}
      footer={
        <Button
          label={
            fromAddress.trim().length < 3 || toAddress.trim().length < 3
              ? "Choose From and To addresses"
              : sameProvince
                ? "Pick another province"
                : busy
                  ? "Publishing…"
                  : "Publish departure"
          }
          disabled={!canPublish}
          onPress={() => void publish()}
        />
      }
    >
      <Text style={styles.lede}>
        Tap From or To to search an address. Suggestions appear as you type.
      </Text>
      <View style={styles.places}>
        <AddressField
          label="From"
          value={fromAddress}
          onPress={() => setPicking("from")}
          placeholder="Where do you leave from?"
          reserveEnd
        />
        <View style={styles.gap} />
        <AddressField
          label="To"
          value={toAddress}
          onPress={() => setPicking("to")}
          placeholder="Where are you heading?"
          reserveEnd
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Swap origin and destination"
          onPress={swap}
          style={[styles.swap, !toAddress.trim() && styles.swapOff]}
        >
          <Ionicons name="swap-vertical" size={18} color={colors.primaryText} />
        </Pressable>
      </View>

      <AddressSearchSheet
        visible={picking !== null}
        title={picking === "to" ? "Drop-off" : "Pickup"}
        initialQuery={picking === "to" ? toAddress : fromAddress}
        near={picking === "to" ? toCoord ?? fromCoord : fromCoord}
        showCurrentLocation={picking === "from"}
        onClose={() => setPicking(null)}
        onSelect={(place) => {
          if (!picking) return;
          void selectPlace(picking, place);
        }}
      />

      <View style={styles.editRow}>
        <Pressable
          onPress={() => setEditing("from")}
          style={[styles.editChip, editing === "from" && styles.editChipOn]}
        >
          <Text style={[styles.editChipText, editing === "from" && styles.editChipTextOn]}>Edit start pin</Text>
        </Pressable>
        <Pressable
          onPress={() => setEditing("to")}
          style={[styles.editChip, editing === "to" && styles.editChipOn]}
        >
          <Text style={[styles.editChipText, editing === "to" && styles.editChipTextOn]}>Edit end pin</Text>
        </Pressable>
        <Pressable onPress={() => void pickMyLocation()} style={[styles.editChip, styles.editChipAccent]}>
          <Text style={[styles.editChipText, styles.editChipTextAccent]}>
            {locating ? "Locating…" : "My location"}
          </Text>
        </Pressable>
      </View>
      <Text style={styles.editHint}>
        {editing === "from"
          ? "Start mode · drag the black dot or tap the map where you leave from"
          : "End mode · drag the destination pin or tap the map"}
      </Text>

      {sameProvince && from ? (
        <Text style={styles.error}>Both places are in {from.province}. Destination must be in another province.</Text>
      ) : null}
      {km > 0 ? (
        <Text style={styles.distance}>
          {formatKm(km)} · {formatDuration(durationMinutes(km))} · suggested {money(suggested)}
          {mode === "shared" ? " per seat" : " for the car"}
        </Text>
      ) : null}

      {from ? (
        <View style={styles.map}>
          <RouteMap
            from={from}
            to={to}
            fromCoordinate={fromCoord}
            toCoordinate={toCoord}
            fromLabel={fromAddress || null}
            toLabel={toAddress || null}
            height={280}
            movable
            editable
            editing={editing}
            showUserLocation
            showEndpointLabels
            caption={caption}
            onPickCoordinate={(point) => void applyCoordinate(editing, point.latitude, point.longitude)}
            onDragEnd={(role, point) => void applyCoordinate(role, point.latitude, point.longitude)}
          />
        </View>
      ) : null}

      <Text style={styles.section}>Leaves</Text>
      <Text style={styles.caption}>
        {date === todayIso() ? "Today" : "Tomorrow"}. The day follows the leave time.
      </Text>

      <Text style={styles.section}>Leaves at</Text>
      <TimeField label="Departure time" value={departMinutes} onChange={setDepartMinutes} dateIso={date} />

      <Text style={styles.section}>Ride</Text>
      <ChoiceRow
        value={mode}
        onChange={changeMode}
        options={[
          { id: "shared", label: "Shared seats" },
          { id: "private", label: "Whole car" },
        ]}
      />
      <View style={styles.gap} />
      <ChoiceRow
        value={vehicleType}
        onChange={changeVehicle}
        options={options.map((type) => ({ id: type, label: vehicleMeta[type].label }))}
      />
      <Text style={styles.caption}>{vehicleMeta[vehicleType].blurb}</Text>

      <Text style={styles.section}>Vehicle</Text>
      <Field label="Vehicle name" value={vehicleName} onChangeText={setVehicleName} placeholder="Vehicle name" />

      <Stepper
        label={mode === "shared" ? "Seats you will sell" : "Seats in the car"}
        value={seats}
        min={1}
        max={vehicleMeta[vehicleType].capacity}
        onChange={setSeats}
      />

      <Text style={styles.section}>Price</Text>
      <View style={styles.priceRow}>
        <Button label="− R20" tone="ghost" onPress={() => nudge(-20)} />
        <Text style={styles.price}>{money(shownPrice)}</Text>
        <Button label="+ R20" tone="ghost" onPress={() => nudge(20)} />
      </View>
      <Text style={styles.caption}>{mode === "shared" ? "Per seat" : "For the whole car"}</Text>

      <Text style={styles.section}>Note for riders</Text>
      <Field
        label="Note"
        value={note}
        onChangeText={setNote}
        placeholder="Stops, bags, anything they should know"
        multiline
        style={styles.note}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Paper>
  );
}

const styles = StyleSheet.create({
  lede: {
    color: colors.mute,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  places: {
    position: "relative",
  },
  gap: {
    height: 8,
  },
  swap: {
    position: "absolute",
    right: 14,
    top: "50%",
    marginTop: -18,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  swapOff: {
    opacity: 0.35,
  },
  editRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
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
  editHint: {
    marginTop: 8,
    color: colors.mute,
    fontSize: 13,
    lineHeight: 18,
  },
  map: {
    marginTop: 14,
    marginBottom: 4,
    marginHorizontal: -space[5],
  },
  error: {
    color: colors.clay,
    marginTop: 10,
  },
  distance: {
    marginTop: 10,
    color: colors.inkSoft,
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
  },
  section: {
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    marginTop: 20,
    marginBottom: 10,
  },
  caption: {
    color: colors.mute,
    fontSize: 13,
    marginTop: 8,
  },
  note: {
    minHeight: 80,
    textAlignVertical: "top" as const,
    borderRadius: radius.md,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  price: {
    flex: 1,
    textAlign: "center",
    fontFamily: fonts.bodySemi,
    fontSize: 22,
  },
});
