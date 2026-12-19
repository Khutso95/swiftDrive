import { API_BASE_URL } from "./config";
import type { RideMode, VehicleType } from "../types";

export type ApiFailure = { code: string; message: string };

export type DepartureDto = {
  id: string;
  driverId: string;
  driverName: string;
  driverRating: number;
  driverTrips: number;
  driverPhone: string;
  fromId: string;
  fromName: string;
  fromProvince: string;
  toId: string;
  toName: string;
  toProvince: string;
  date: string;
  departMinutes: number;
  arriveMinutes: number;
  km: number;
  mode: RideMode;
  vehicleType: VehicleType;
  vehicleName: string;
  plate: string;
  price: number;
  seatsTotal: number;
  seatsLeft: number;
  pickup: string;
  dropoff: string;
  pickupOptions: string[];
  dropoffOptions: string[];
  note: string;
  stops: string;
  status: "scheduled" | "cancelled";
};

export type RequestDto = {
  id: string;
  departureId: string;
  passengerName: string;
  phone: string;
  seats: number;
  status: "pending" | "accepted" | "declined";
  bookingId?: string | null;
  pickup?: string | null;
  dropoff?: string | null;
  pickupLat?: number | null;
  pickupLng?: number | null;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  fromName: string;
  toName: string;
  date: string;
  departMinutes: number;
  fare?: number;
};

export type BookingDto = {
  id: string;
  departureId: string;
  passengerName: string;
  phone: string;
  seats: number;
  pickup: string;
  dropoff: string;
  pickupLat?: number | null;
  pickupLng?: number | null;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  status: "confirmed" | "cancelled";
};

export type CorridorDto = {
  fromId: string;
  fromName: string;
  fromProvince: string;
  toId: string;
  toName: string;
  toProvince: string;
  km: number;
  blurb: string;
};

const FETCH_TIMEOUT_MS = 12_000;

function isFailure(value: unknown): value is ApiFailure {
  return Boolean(value && typeof value === "object" && "code" in value && "message" in value);
}

async function parse<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    if (isFailure(body)) throw body;
    throw { code: "http", message: `Swift system error (${res.status}).` } satisfies ApiFailure;
  }
  return body as T;
}

async function withTimeout<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await work(controller.signal);
  } catch (error) {
    if (isFailure(error)) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw {
        code: "timeout",
        message: `Swift system timed out. Check ${API_BASE_URL}.`,
      } satisfies ApiFailure;
    }
    const message = error instanceof Error ? error.message : String(error ?? "");
    if (
      error instanceof TypeError ||
      /fetch failed|network request failed|failed to connect|ECONNREFUSED|ENOTFOUND/i.test(message)
    ) {
      throw {
        code: "network",
        message: `Could not reach Swift system at ${API_BASE_URL}. Same Wi‑Fi as this PC?`,
      } satisfies ApiFailure;
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function apiGet<T>(path: string, query?: Record<string, string | number | undefined>): Promise<T> {
  const url = new URL(`${API_BASE_URL}${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value != null && value !== "") url.searchParams.set(key, String(value));
    }
  }
  return withTimeout(async (signal) => {
    const res = await fetch(url.toString(), { headers: { Accept: "application/json" }, signal });
    return parse<T>(res);
  });
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return withTimeout(async (signal) => {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    return parse<T>(res);
  });
}

export function listDriverDepartures(driverId: string) {
  return apiGet<DepartureDto[]>(`/api/drivers/${encodeURIComponent(driverId)}/departures`);
}

export function driverEarnings(driverId: string) {
  return apiGet<number>(`/api/drivers/${encodeURIComponent(driverId)}/earnings`);
}

export function pendingDriverRequests(driverId: string) {
  return apiGet<RequestDto[]>(`/api/drivers/${encodeURIComponent(driverId)}/requests`);
}

export function departureRequests(departureId: string) {
  return apiGet<RequestDto[]>(`/api/departures/${encodeURIComponent(departureId)}/requests`);
}

export function departureBookings(departureId: string) {
  return apiGet<BookingDto[]>(`/api/departures/${encodeURIComponent(departureId)}/bookings`);
}

export function postDeparture(input: {
  driverId: string;
  driverName?: string;
  driverPhone?: string;
  fromId: string;
  toId: string;
  date: string;
  departMinutes: number;
  mode: RideMode;
  vehicleType: VehicleType;
  vehicleName?: string;
  seatsTotal: number;
  price?: number;
  pickup?: string;
  dropoff?: string;
  note?: string;
}) {
  return apiPost<DepartureDto>("/api/departures", input);
}

export function cancelDeparture(id: string) {
  return apiPost<DepartureDto>(`/api/departures/${encodeURIComponent(id)}/cancel`);
}

export type OpenLaneDto = {
  id: string;
  fromId: string;
  fromName: string;
  fromProvince: string;
  toId: string;
  toName: string;
  toProvince: string;
  date: string;
  mode: RideMode;
  seats: number;
  passengerName: string;
  phone: string;
  pickup: string;
  dropoff: string;
  pickupLat?: number | null;
  pickupLng?: number | null;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  total: number;
  km: number;
};

export function listOpenRequests(driverId: string) {
  return apiGet<OpenLaneDto[]>(`/api/drivers/${encodeURIComponent(driverId)}/open-requests`);
}

export function claimOpenRequest(
  id: string,
  input: { driverId: string; departMinutes: number; driverName?: string; driverPhone?: string },
) {
  return apiPost(`/api/open-requests/${encodeURIComponent(id)}/claim`, input);
}

export function passOpenRequest(id: string, driverId: string) {
  return apiPost(`/api/open-requests/${encodeURIComponent(id)}/pass`, { driverId });
}

export function acceptRequest(id: string) {
  return apiPost(`/api/requests/${encodeURIComponent(id)}/accept`);
}

export function declineRequest(id: string) {
  return apiPost<RequestDto>(`/api/requests/${encodeURIComponent(id)}/decline`);
}

export function listCorridors() {
  return apiGet<CorridorDto[]>("/api/corridors");
}

export type LocationDto = {
  departureId: string;
  latitude: number;
  longitude: number;
  updatedAt: string;
  progress: number;
  live: boolean;
  heading?: number | null;
  speedKph?: number | null;
};

export function publishDepartureLocation(
  departureId: string,
  input: { latitude: number; longitude: number; heading?: number | null; speedKph?: number | null },
) {
  return apiPost<LocationDto>(`/api/departures/${encodeURIComponent(departureId)}/location`, input);
}
