import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Prefer SecureStore; on web (and when the keystore rejects the write) use AsyncStorage
 * so sign-up / session still work in the browser.
 */
export async function getSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    try {
      return await AsyncStorage.getItem(`fallback:${key}`);
    } catch {
      return null;
    }
  }
  try {
    const fromSecure = await SecureStore.getItemAsync(key);
    if (fromSecure != null) return fromSecure;
  } catch {
    // Fall through to AsyncStorage.
  }
  try {
    return await AsyncStorage.getItem(`fallback:${key}`);
  } catch {
    return null;
  }
}

export async function setSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.setItem(`fallback:${key}`, value);
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
    try {
      await AsyncStorage.removeItem(`fallback:${key}`);
    } catch {
      // Ignore cleanup failures.
    }
    return;
  } catch {
    // Fall through.
  }
  await AsyncStorage.setItem(`fallback:${key}`, value);
}

export async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === "web") {
    try {
      await AsyncStorage.removeItem(`fallback:${key}`);
    } catch {
      // Ignore missing keys.
    }
    return;
  }
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore missing keys.
  }
  try {
    await AsyncStorage.removeItem(`fallback:${key}`);
  } catch {
    // Ignore missing keys.
  }
}
