import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import * as Location from "expo-location";
import { publishDepartureLocation, type ApiFailure } from "../lib/api";

type ShareState = {
  departureId: string | null;
  sharing: boolean;
  lastError: string | null;
};

export function useShareLocation() {
  const [state, setState] = useState<ShareState>({ departureId: null, sharing: false, lastError: null });
  const subRef = useRef<Location.LocationSubscription | null>(null);
  const targetRef = useRef<string | null>(null);

  const stop = useCallback(() => {
    subRef.current?.remove();
    subRef.current = null;
    targetRef.current = null;
    setState({ departureId: null, sharing: false, lastError: null });
  }, []);

  const publish = useCallback(async (departureId: string, coords: Location.LocationObjectCoords) => {
    try {
      await publishDepartureLocation(departureId, {
        latitude: coords.latitude,
        longitude: coords.longitude,
        heading: coords.heading != null && coords.heading >= 0 ? coords.heading : null,
        speedKph: coords.speed != null && coords.speed >= 0 ? coords.speed * 3.6 : null,
      });
      setState((prev) => ({ ...prev, lastError: null }));
    } catch (error) {
      const failure = error as ApiFailure;
      setState((prev) => ({
        ...prev,
        lastError: failure?.message ?? "Could not publish location.",
      }));
    }
  }, []);

  const start = useCallback(
    async (departureId: string) => {
      if (targetRef.current === departureId && subRef.current) return;

      stop();

      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        Alert.alert("Location needed", "Allow location so passengers can follow this departure live.");
        return;
      }

      targetRef.current = departureId;
      setState({ departureId, sharing: true, lastError: null });

      try {
        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        await publish(departureId, current.coords);

        subRef.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 5_000,
            distanceInterval: 25,
          },
          (update) => {
            if (targetRef.current !== departureId) return;
            void publish(departureId, update.coords);
          },
        );
      } catch (error) {
        const failure = error as ApiFailure;
        stop();
        Alert.alert("GPS unavailable", failure?.message ?? "Could not start live location sharing.");
      }
    },
    [publish, stop],
  );

  useEffect(() => () => stop(), [stop]);

  return {
    sharingId: state.departureId,
    sharing: state.sharing,
    lastError: state.lastError,
    start,
    stop,
  };
}
