export type RootStackParamList = {
  Welcome: undefined;
  Login: undefined;
  SignUp: undefined;
  Verify: undefined;
  Main: undefined;
  PostTrip: { fromId?: string; toId?: string } | undefined;
  ActiveTrip: {
    departureId: string;
    bookingId: string;
    fromId: string;
    toId: string;
    passengerName: string;
    phone: string;
    seats: number;
    pickup: string;
    dropoff: string;
    pickupLat?: number | null;
    pickupLng?: number | null;
    dropoffLat?: number | null;
    dropoffLng?: number | null;
    date: string;
    departMinutes: number;
    /** Start in-app navigation to fetch or drop-off on the Swift map. */
    navigateTo?: "fetch" | "drop";
  };
};
