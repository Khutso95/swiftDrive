export type RideMode = "shared" | "private";
export type VehicleType = "sedan" | "suv" | "minibus" | "luxury";
export type Role = "passenger" | "driver";

export type Offer = {
  id: string;
  fromId: string;
  toId: string;
  date: string;
  mode: RideMode;
  departMinutes: number;
  arriveMinutes: number;
  km: number;
  driverName: string;
  driverRating: number;
  driverTrips: number;
  driverPhone: string;
  vehicleType: VehicleType;
  vehicleName: string;
  plate: string;
  price: number;
  seatsLeft: number;
  capacity: number;
  pickupOptions: string[];
  dropoffOptions: string[];
};

export type Booking = {
  id: string;
  fromId: string;
  toId: string;
  date: string;
  departMinutes: number;
  arriveMinutes: number;
  km: number;
  mode: RideMode;
  vehicleType: VehicleType;
  vehicleName: string;
  plate: string;
  driverName: string;
  driverRating: number;
  driverTrips: number;
  driverPhone: string;
  seats: number;
  pickup: string;
  dropoff: string;
  total: number;
  payment: string;
  status: "confirmed" | "cancelled";
  createdAt: number;
};

export type DriverPost = {
  id: string;
  fromId: string;
  toId: string;
  date: string;
  departMinutes: number;
  arriveMinutes: number;
  km: number;
  mode: RideMode;
  vehicleType: VehicleType;
  vehicleName: string;
  seatsTotal: number;
  price: number;
  pickup: string;
  dropoff: string;
  note: string;
  status: "scheduled" | "cancelled";
  createdAt: number;
};

export type SeatRequest = {
  id: string;
  postId: string;
  passengerName: string;
  phone: string;
  seats: number;
  status: "pending" | "accepted" | "declined";
  /** Booking created when the request is accepted. */
  bookingId?: string | null;
  /** Passenger fetch / drop addresses. */
  pickup?: string | null;
  dropoff?: string | null;
  pickupLat?: number | null;
  pickupLng?: number | null;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  fare?: number;
};

export type Profile = {
  name: string;
  phone: string;
  homeCityId: string;
  /** Persistent local URI for the driver profile picture. */
  photoUri: string | null;
};

export type PersistedState = {
  role: Role | null;
  profile: Profile;
  bookings: Booking[];
  posts: DriverPost[];
  requests: SeatRequest[];
};
