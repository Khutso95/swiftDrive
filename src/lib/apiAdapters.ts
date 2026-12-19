import type { DriverPost, SeatRequest } from "../types";
import type { DepartureDto, RequestDto } from "./api";

export function departureToPost(departure: DepartureDto): DriverPost {
  return {
    id: departure.id,
    fromId: departure.fromId,
    toId: departure.toId,
    date: departure.date,
    departMinutes: departure.departMinutes,
    arriveMinutes: departure.arriveMinutes,
    km: departure.km,
    mode: departure.mode,
    vehicleType: departure.vehicleType,
    vehicleName: departure.vehicleName,
    seatsTotal: departure.seatsTotal,
    price: Number(departure.price),
    pickup: departure.pickup,
    dropoff: departure.dropoff,
    note: departure.note,
    status: departure.status === "cancelled" ? "cancelled" : "scheduled",
    createdAt: Date.now(),
  };
}

export function requestFromDto(dto: RequestDto): SeatRequest {
  return {
    id: dto.id,
    postId: dto.departureId,
    passengerName: dto.passengerName,
    phone: dto.phone,
    seats: dto.seats,
    status: dto.status,
    bookingId: dto.bookingId ?? null,
    pickup: dto.pickup ?? null,
    dropoff: dto.dropoff ?? null,
    pickupLat: dto.pickupLat ?? null,
    pickupLng: dto.pickupLng ?? null,
    dropoffLat: dto.dropoffLat ?? null,
    dropoffLng: dto.dropoffLng ?? null,
    fare: dto.fare == null ? undefined : Number(dto.fare),
  };
}
