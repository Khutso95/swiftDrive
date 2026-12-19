/** Swift.System API base URL. Override with EXPO_PUBLIC_API_URL for other networks. */
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? "http://10.140.186.146:5080").replace(/\/$/, "");

/**
 * Fallback Swift.System driver id when an account has none yet.
 * Prefer the bound `account.driverId` from auth — see AppContext.
 */
export const DEFAULT_DRIVER_ID = (process.env.EXPO_PUBLIC_DRIVER_ID ?? "thabo").trim().toLowerCase() || "thabo";

/** @deprecated Use account-bound driverId from AppContext. Kept for env override / migration. */
export const DRIVER_ID = DEFAULT_DRIVER_ID;

/**
 * Browser Google Maps key — same Uber-styled Google map as on mobile / passenger web.
 * Set EXPO_PUBLIC_GOOGLE_MAPS_API_KEY for real Google tiles; otherwise MapLibre + Uber tint.
 */
export const GOOGLE_MAPS_API_KEY = (process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? "").trim();
