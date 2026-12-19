import { addDays, todayIso } from "../lib/format";
import type { DriverPost, Profile, SeatRequest } from "../types";
import { durationMinutes, quote, roadKm } from "./offers";
import { requireCity } from "./places";

export type DriverState = {
  profile: Profile;
  posts: DriverPost[];
  requests: SeatRequest[];
};

function span(fromId: string, toId: string) {
  const km = roadKm(requireCity(fromId), requireCity(toId));
  return { km, minutes: durationMinutes(km) };
}

export function createSeed(): DriverState {
  const today = todayIso();
  const toPolokwane = span("pta", "plk");
  const toDurban = span("jhb", "dbn");
  const polokwaneDepart = 6 * 60;
  const durbanDepart = 5 * 60 + 15;

  const polokwane: DriverPost = {
    id: "POST-SEED-POLOKWANE",
    fromId: "pta",
    toId: "plk",
    date: addDays(today, 2),
    departMinutes: polokwaneDepart,
    arriveMinutes: polokwaneDepart + toPolokwane.minutes,
    km: toPolokwane.km,
    mode: "shared",
    vehicleType: "minibus",
    vehicleName: "Toyota Quantum",
    seatsTotal: 10,
    price: quote(toPolokwane.km, "shared", "minibus"),
    pickup: "Pretoria Station",
    dropoff: "Polokwane Station",
    note: "Leaves on time. One stop in Bela-Bela.",
    status: "scheduled",
    createdAt: Date.now() - 1000 * 60 * 60 * 30,
  };

  const durban: DriverPost = {
    id: "POST-SEED-DURBAN",
    fromId: "jhb",
    toId: "dbn",
    date: addDays(today, 4),
    departMinutes: durbanDepart,
    arriveMinutes: durbanDepart + toDurban.minutes,
    km: toDurban.km,
    mode: "shared",
    vehicleType: "minibus",
    vehicleName: "Toyota Quantum",
    seatsTotal: 10,
    price: quote(toDurban.km, "shared", "minibus"),
    pickup: "Park Station",
    dropoff: "Durban Station",
    note: "One comfort stop. Two bags per person.",
    status: "scheduled",
    createdAt: Date.now() - 1000 * 60 * 60 * 8,
  };

  const requests: SeatRequest[] = [
    {
      id: "REQ-SEED-1",
      postId: polokwane.id,
      passengerName: "Naledi Motaung",
      phone: "071 390 2281",
      seats: 2,
      status: "pending",
    },
    {
      id: "REQ-SEED-2",
      postId: polokwane.id,
      passengerName: "Johan Botha",
      phone: "083 214 6670",
      seats: 1,
      status: "accepted",
    },
    {
      id: "REQ-SEED-3",
      postId: durban.id,
      passengerName: "Amina Jacobs",
      phone: "060 118 4429",
      seats: 1,
      status: "pending",
    },
  ];

  return {
    profile: {
      name: "Thabo Mokoena",
      phone: "072 441 9088",
      homeCityId: "jhb",
      photoUri: null,
    },
    posts: [polokwane, durban],
    requests,
  };
}
