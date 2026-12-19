import { useEffect, useMemo, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { Button } from "../components/Button";
import { DriverAvatar } from "../components/DriverAvatar";
import { Field } from "../components/Field";
import { Paper } from "../components/Paper";
import { PlaceSheet } from "../components/PlaceSheet";
import { Eyebrow, Text } from "../components/Text";
import { useApp } from "../context/AppContext";
import { getCity } from "../data/places";
import { money } from "../lib/format";
import { tap } from "../lib/haptics";
import { captureProfilePhoto, pickProfilePhotoFromLibrary } from "../lib/profilePhoto";
import { openPending } from "../lib/seats";
import { displayMaskedId } from "../lib/verification";
import { colors, fonts, radius, space } from "../theme";

export function ProfileScreen() {
  const {
    profile,
    posts,
    requests,
    session,
    identity,
    verified,
    earnings,
    driverId,
    updateProfile,
    setProfilePhoto,
    signOut,
    revokeVerification,
    resetDemo,
    systemOnline,
  } = useApp();
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [picking, setPicking] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const home = getCity(profile.homeCityId);

  useEffect(() => {
    setName(profile.name);
    setPhone(profile.phone);
  }, [profile.name, profile.phone]);

  const stats = useMemo(() => {
    const listed = posts.filter((post) => post.status === "scheduled").length;
    const waiting = openPending(posts, requests).length;
    const accepted = requests.filter((request) => request.status === "accepted").length;
    return { listed, waiting, accepted, fares: earnings };
  }, [posts, requests, earnings]);

  const dirty = name.trim() !== profile.name || phone.trim() !== profile.phone;

  function save() {
    updateProfile({
      name: name.trim() || profile.name,
      phone: phone.trim() || profile.phone,
    });
    tap("success");
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1600);
  }

  function changePhoto() {
    Alert.alert("Profile picture", "Shown on Drive, Requests, and your profile tab.", [
      {
        text: "Take photo",
        onPress: () => {
          void (async () => {
            setPhotoBusy(true);
            try {
              const uri = await captureProfilePhoto();
              if (uri) {
                setProfilePhoto(uri);
                tap("success");
              }
            } catch (error) {
              Alert.alert("Photo failed", error instanceof Error ? error.message : "Could not update photo.");
            } finally {
              setPhotoBusy(false);
            }
          })();
        },
      },
      {
        text: "Choose from library",
        onPress: () => {
          void (async () => {
            setPhotoBusy(true);
            try {
              const uri = await pickProfilePhotoFromLibrary();
              if (uri) {
                setProfilePhoto(uri);
                tap("success");
              }
            } catch (error) {
              Alert.alert("Photo failed", error instanceof Error ? error.message : "Could not update photo.");
            } finally {
              setPhotoBusy(false);
            }
          })();
        },
      },
      ...(profile.photoUri
        ? [
            {
              text: "Remove photo",
              style: "destructive" as const,
              onPress: () => setProfilePhoto(null),
            },
          ]
        : []),
      { text: "Cancel", style: "cancel" },
    ]);
  }

  return (
    <Paper>
      <Eyebrow>Account</Eyebrow>
      <View style={styles.hero}>
        <View>
          <DriverAvatar name={profile.name} photoUri={profile.photoUri} size={84} onPress={changePhoto} />
          <Text style={styles.photoHint}>{photoBusy ? "Saving…" : profile.photoUri ? "Tap to change" : "Tap to add photo"}</Text>
        </View>
        <View style={styles.heroCopy}>
          <Text style={styles.title}>{profile.name}</Text>
          <Text style={styles.lede}>{session?.email ?? "Driver on this phone"}</Text>
          <View style={[styles.badge, verified ? styles.badgeOk : styles.badgeWarn]}>
            <Text style={[styles.badgeText, verified ? styles.badgeOkText : styles.badgeWarnText]}>
              {verified ? "ID + face verified" : "Verification needed"}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.stats}>
        <Stat value={String(stats.listed)} label="Listed" />
        <Stat value={String(stats.waiting)} label="Waiting" />
        <Stat value={String(stats.accepted)} label="Held" />
      </View>

      <View style={styles.earnCard}>
        <Text style={styles.earnLabel}>Confirmed fares</Text>
        <Text style={styles.earnValue}>{money(stats.fares)}</Text>
      </View>

      <Text style={styles.section}>Profile</Text>
      <Field label="Full name" value={name} onChangeText={setName} autoCapitalize="words" placeholder="Your name" />
      <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Phone" />

      <Text style={styles.label}>Home city</Text>
      <Button
        label={home ? `${home.name}, ${home.province}` : "Choose a city"}
        tone="ghost"
        onPress={() => setPicking(true)}
      />
      <Text style={styles.hint}>New departures start from this city by default.</Text>

      <View style={styles.saveRow}>
        <Button label={savedFlash ? "Saved" : "Save profile"} disabled={!dirty && !savedFlash} onPress={save} />
      </View>

      <Text style={styles.section}>Identity</Text>
      <View style={styles.idCard}>
        <Row label="Email" value={session?.email ?? "—"} />
        <Row label="System driver id" value={driverId} />
        <Row label="Legal name" value={identity?.fullName ?? profile.name} />
        <Row label="SA ID" value={identity ? displayMaskedId(identity.idNumber) : "Not on file"} />
        <Row
          label="Verified"
          value={
            identity
              ? new Date(identity.verifiedAt).toLocaleDateString(undefined, {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "Pending"
          }
        />
      </View>

      <View style={styles.stack}>
        <Button label="Log out" tone="ghost" onPress={() => void signOut()} />
        <Button
          label="Remove ID and face verification"
          tone="danger"
          onPress={() =>
            Alert.alert("Remove verification?", "You stay signed in, but must scan ID and face again before driving.", [
              { text: "Keep verified", style: "cancel" },
              {
                text: "Remove",
                style: "destructive",
                onPress: () => {
                  void revokeVerification();
                },
              },
            ])
          }
        />
        <Button
          label="Restore sample departures"
          tone="ghost"
          onPress={() =>
            Alert.alert("Restore the sample?", "Departures and rider requests on this phone go back to the demo set.", [
              { text: "Keep mine", style: "cancel" },
              { text: "Restore", style: "destructive", onPress: resetDemo },
            ])
          }
        />
      </View>

      <Text style={styles.about}>
        Departures and requests sync to the Swift system as driver id {driverId}
        {systemOnline ? "" : " (currently offline)"}. ID and face proof stay in the device keystore. This demo does not
        send identity images to a government bureau or take payment.
      </Text>

      <PlaceSheet
        visible={picking}
        title="Home city"
        selectedId={profile.homeCityId}
        onClose={() => setPicking(false)}
        onSelect={(id) => {
          updateProfile({ homeCityId: id });
          setPicking(false);
          tap("light");
        }}
      />
    </Paper>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
    marginTop: 8,
    marginBottom: 16,
  },
  photoHint: {
    marginTop: 8,
    textAlign: "center",
    color: colors.mute,
    fontSize: 12,
    fontFamily: fonts.bodyMedium,
  },
  heroCopy: {
    flex: 1,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 34,
  },
  lede: {
    color: colors.mute,
    marginTop: 4,
    fontSize: 14,
  },
  badge: {
    alignSelf: "flex-start",
    marginTop: 10,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeOk: {
    backgroundColor: colors.pineSoft,
  },
  badgeWarn: {
    backgroundColor: colors.amberSoft,
  },
  badgeText: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
  },
  badgeOkText: {
    color: colors.pine,
  },
  badgeWarnText: {
    color: colors.ink,
  },
  stats: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  stat: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  statValue: {
    fontFamily: fonts.bodySemi,
    fontSize: 22,
  },
  statLabel: {
    marginTop: 2,
    color: colors.mute,
    fontSize: 12,
    fontFamily: fonts.bodyMedium,
  },
  earnCard: {
    backgroundColor: colors.night,
    borderRadius: radius.lg,
    padding: 14,
    marginBottom: 8,
  },
  earnLabel: {
    color: colors.paperMute,
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  earnValue: {
    marginTop: 6,
    color: colors.ink,
    fontFamily: fonts.bodySemi,
    fontSize: 28,
  },
  section: {
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    marginTop: 22,
    marginBottom: 12,
  },
  label: {
    fontFamily: fonts.bodySemi,
    fontSize: 14,
    color: colors.ink,
    marginBottom: space[2],
  },
  hint: {
    color: colors.mute,
    fontSize: 13,
    marginTop: 8,
    marginBottom: 4,
  },
  saveRow: {
    marginTop: 8,
  },
  idCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 14,
  },
  row: {
    marginBottom: 12,
  },
  rowLabel: {
    color: colors.mute,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    fontFamily: fonts.bodySemi,
  },
  rowValue: {
    marginTop: 2,
    fontSize: 16,
  },
  stack: {
    marginTop: 22,
    gap: 10,
  },
  about: {
    color: colors.mute,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 18,
  },
});
