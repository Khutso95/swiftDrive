import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createSeed, type DriverState } from "../data/seed";
import { getCity } from "../data/places";
import {
  acceptRequest as acceptRequestApi,
  claimOpenRequest,
  listOpenRequests,
  passOpenRequest,
  cancelDeparture,
  declineRequest as declineRequestApi,
  departureRequests,
  driverEarnings,
  listDriverDepartures,
  pendingDriverRequests,
  type OpenLaneDto,
  postDeparture,
  type ApiFailure,
} from "../lib/api";
import { departureToPost, requestFromDto } from "../lib/apiAdapters";
import {
  clearSession,
  findAccount,
  loadSession,
  signInAccount,
  signUpAccount,
  type AuthSession,
  type StoredAccount,
} from "../lib/auth";
import { DEFAULT_DRIVER_ID } from "../lib/config";
import { persistProfilePhoto } from "../lib/profilePhoto";
import { clearIdentity, loadIdentity, saveIdentity, type IdentityProof } from "../lib/verification";
import type { DriverPost, Profile, SeatRequest } from "../types";

const STORAGE_KEY = "swift.driver.v3";

type AppContextValue = {
  ready: boolean;
  session: AuthSession | null;
  verified: boolean;
  identity: IdentityProof | null;
  profile: Profile;
  posts: DriverPost[];
  requests: SeatRequest[];
  earnings: number;
  systemOnline: boolean;
  driverId: string;
  updateProfile: (patch: Partial<Profile>) => void;
  setProfilePhoto: (photoUri: string | null) => void;
  signUp: (input: {
    name: string;
    phone: string;
    email: string;
    password: string;
  }) => Promise<{ ok: true; needsVerification: boolean } | { ok: false; message: string }>;
  signIn: (input: {
    email: string;
    password: string;
  }) => Promise<{ ok: true; needsVerification: boolean } | { ok: false; message: string }>;
  signOut: () => Promise<void>;
  completeVerification: (
    proof: Omit<IdentityProof, "email" | "verified"> & { fullName: string; faceUri?: string | null },
  ) => Promise<void>;
  revokeVerification: () => Promise<void>;
  refreshSystem: () => Promise<DriverPost[] | null>;
  addPost: (
    input: Omit<DriverPost, "id" | "status" | "createdAt">,
  ) => Promise<{ ok: true; post: DriverPost } | { ok: false; message: string }>;
  acceptRequest: (id: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  openLanes: OpenLaneDto[];
  claimOpenLane: (id: string, departMinutes: number) => Promise<{ ok: true } | { ok: false; message: string }>;
  passOpenLane: (id: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  declineRequest: (id: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  cancelPost: (id: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  resetDemo: () => void;
};

const AppContext = createContext<AppContextValue | null>(null);

function sanitize(value: unknown): DriverState | null {
  if (!value || typeof value !== "object") return null;
  const parsed = value as DriverState & { entered?: boolean };
  if (!parsed.profile || typeof parsed.profile.name !== "string") return null;
  if (!Array.isArray(parsed.posts) || !Array.isArray(parsed.requests)) return null;
  if (!getCity(parsed.profile.homeCityId)) parsed.profile.homeCityId = "jhb";
  if (typeof parsed.profile.photoUri !== "string") parsed.profile.photoUri = null;
  return {
    profile: parsed.profile,
    posts: parsed.posts,
    requests: parsed.requests,
  };
}

function applyAccount(account: StoredAccount, proof: IdentityProof | null, prevHome?: string): Profile {
  return {
    name: proof?.fullName || account.name,
    phone: account.phone,
    homeCityId: prevHome && getCity(prevHome) ? prevHome : "jhb",
    photoUri: null,
  };
}

function sortPosts(posts: DriverPost[]) {
  return [...posts].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.departMinutes - b.departMinutes;
  });
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DriverState>(() => {
    const seed = createSeed();
    return { ...seed, posts: [], requests: [] };
  });
  const [session, setSession] = useState<AuthSession | null>(null);
  const [identity, setIdentity] = useState<IdentityProof | null>(null);
  const [account, setAccount] = useState<StoredAccount | null>(null);
  const [ready, setReady] = useState(false);
  const [earnings, setEarnings] = useState(0);
  const [systemOnline, setSystemOnline] = useState(false);
  const [openLanes, setOpenLanes] = useState<OpenLaneDto[]>([]);

  const accountRef = useRef<StoredAccount | null>(null);
  const refreshSeq = useRef(0);
  accountRef.current = account;

  const driverId = account?.driverId || DEFAULT_DRIVER_ID;

  const resolveDriverId = useCallback(async () => {
    const current = accountRef.current;
    if (current?.driverId) return current.driverId;
    const active = await loadSession();
    if (!active) return DEFAULT_DRIVER_ID;
    const stored = await findAccount(active.email);
    if (stored) {
      accountRef.current = stored;
      setAccount(stored);
      return stored.driverId || DEFAULT_DRIVER_ID;
    }
    return DEFAULT_DRIVER_ID;
  }, []);

  const refreshSystem = useCallback(async () => {
    const seq = ++refreshSeq.current;
    const id = await resolveDriverId();
    try {
      const [departures, pending, earned, lanes] = await Promise.all([
        listDriverDepartures(id),
        pendingDriverRequests(id),
        driverEarnings(id),
        listOpenRequests(id).catch(() => [] as OpenLaneDto[]),
      ]);
      if (seq !== refreshSeq.current) return null;

      const scheduled = departures.filter((item) => item.status === "scheduled");
      const requestLists = await Promise.all(
        scheduled
          .slice(0, 20)
          .map((item) => departureRequests(item.id).catch(() => [] as Awaited<ReturnType<typeof departureRequests>>)),
      );
      if (seq !== refreshSeq.current) return null;

      const merged = new Map<string, SeatRequest>();
      for (const row of pending) merged.set(row.id, requestFromDto(row));
      for (const list of requestLists) {
        for (const row of list) merged.set(row.id, requestFromDto(row));
      }
      const posts = sortPosts(departures.map(departureToPost));
      setSystemOnline(true);
      setEarnings(Number(earned) || 0);
      setOpenLanes(lanes);
      setState((prev) => ({
        ...prev,
        posts,
        requests: [...merged.values()],
      }));
      return posts;
    } catch {
      if (seq === refreshSeq.current) setSystemOnline(false);
      return null;
    }
  }, [resolveDriverId]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [raw, active] = await Promise.all([AsyncStorage.getItem(STORAGE_KEY), loadSession()]);
        if (!alive) return;
        if (raw) {
          try {
            const next = sanitize(JSON.parse(raw));
            if (next) setState({ ...next, posts: [], requests: [] });
          } catch {
            // Keep the fresh demo if storage is unreadable.
          }
        }
        if (active) {
          const [proof, stored] = await Promise.all([loadIdentity(active.email), findAccount(active.email)]);
          if (!alive) return;
          setSession(active);
          setIdentity(proof);
          setAccount(stored);
          accountRef.current = stored;
          setState((prev) => ({
            ...prev,
            profile: {
              ...prev.profile,
              name: proof?.fullName || stored?.name || prev.profile.name,
              phone: stored?.phone || prev.profile.phone,
            },
          }));
        } else {
          setSession(null);
          setIdentity(null);
          setAccount(null);
          accountRef.current = null;
        }
      } catch {
        // Boot with demo state.
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ profile: state.profile, posts: [], requests: [] }),
    ).catch(() => undefined);
  }, [ready, state.profile]);

  useEffect(() => {
    if (!ready || !identity?.verified || !account?.driverId) return;
    void refreshSystem();
  }, [ready, identity?.verified, account?.driverId, refreshSystem]);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      session,
      verified: Boolean(identity?.verified),
      identity,
      profile: state.profile,
      posts: state.posts,
      requests: state.requests,
      earnings,
      systemOnline,
      driverId,
      updateProfile: (patch) => setState((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } })),
      setProfilePhoto: (photoUri) =>
        setState((prev) => ({
          ...prev,
          profile: { ...prev.profile, photoUri },
        })),
      signUp: async (input) => {
        const result = await signUpAccount(input);
        if (!result.ok) return result;
        const proof = await loadIdentity(result.account.email);
        setSession(result.session);
        setIdentity(proof);
        setAccount(result.account);
        accountRef.current = result.account;
        setState((prev) => ({
          ...prev,
          profile: { ...prev.profile, ...applyAccount(result.account, proof, prev.profile.homeCityId) },
          posts: [],
          requests: [],
        }));
        return { ok: true, needsVerification: !proof?.verified };
      },
      signIn: async (input) => {
        const result = await signInAccount(input);
        if (!result.ok) return result;
        const proof = await loadIdentity(result.account.email);
        setSession(result.session);
        setIdentity(proof);
        setAccount(result.account);
        accountRef.current = result.account;
        setState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            name: proof?.fullName || result.account.name,
            phone: result.account.phone || prev.profile.phone,
          },
          posts: [],
          requests: [],
        }));
        return { ok: true, needsVerification: !proof?.verified };
      },
      signOut: async () => {
        await clearSession();
        setSession(null);
        setIdentity(null);
        setAccount(null);
        accountRef.current = null;
        setEarnings(0);
        setState((prev) => ({ ...prev, posts: [], requests: [] }));
      },
      completeVerification: async (proofInput) => {
        if (!session) throw new Error("Sign in before verifying identity.");
        const proof: IdentityProof = {
          verified: true,
          email: session.email,
          fullName: proofInput.fullName,
          idNumber: proofInput.idNumber,
          idCapturedAt: proofInput.idCapturedAt,
          faceCapturedAt: proofInput.faceCapturedAt,
          verifiedAt: proofInput.verifiedAt,
        };
        let photoUri: string | null = null;
        if (proofInput.faceUri) {
          try {
            photoUri = await persistProfilePhoto(proofInput.faceUri);
          } catch {
            photoUri = proofInput.faceUri;
          }
        }
        await saveIdentity(proof);
        setIdentity(proof);
        setState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            name: proof.fullName.trim() || prev.profile.name,
            photoUri: photoUri ?? prev.profile.photoUri,
          },
        }));
      },
      revokeVerification: async () => {
        if (session) await clearIdentity(session.email);
        setIdentity(null);
      },
      refreshSystem,
      addPost: async (input) => {
        try {
          const id = await resolveDriverId();
          const dto = await postDeparture({
            driverId: id,
            driverName: state.profile.name,
            driverPhone: state.profile.phone,
            fromId: input.fromId,
            toId: input.toId,
            date: input.date,
            departMinutes: input.departMinutes,
            mode: input.mode,
            vehicleType: input.vehicleType,
            vehicleName: input.vehicleName,
            seatsTotal: input.seatsTotal,
            price: input.price,
            pickup: input.pickup,
            dropoff: input.dropoff,
            note: input.note,
          });
          const post = departureToPost(dto);
          setSystemOnline(true);
          // Keep the new post visible even if an older in-flight refresh returns later.
          setState((prev) => ({
            ...prev,
            posts: sortPosts([post, ...prev.posts.filter((item) => item.id !== post.id)]),
          }));
          const refreshed = await refreshSystem();
          if (refreshed && !refreshed.some((item) => item.id === post.id)) {
            setState((prev) => ({
              ...prev,
              posts: sortPosts([post, ...prev.posts.filter((item) => item.id !== post.id)]),
            }));
          }
          return { ok: true, post };
        } catch (error) {
          const failure = error as ApiFailure;
          return { ok: false, message: failure?.message ?? "Could not post to the Swift system." };
        }
      },
      openLanes,
      claimOpenLane: async (id, departMinutes) => {
        try {
          const driverId = await resolveDriverId();
          await claimOpenRequest(id, {
            driverId,
            departMinutes,
            driverName: state.profile.name,
            driverPhone: state.profile.phone,
          });
          setSystemOnline(true);
          await refreshSystem();
          return { ok: true };
        } catch (error) {
          const failure = error as ApiFailure;
          return { ok: false, message: failure?.message ?? "Could not accept this passenger." };
        }
      },
      passOpenLane: async (id) => {
        try {
          const driverId = await resolveDriverId();
          await passOpenRequest(id, driverId);
          setSystemOnline(true);
          await refreshSystem();
          return { ok: true };
        } catch (error) {
          const failure = error as ApiFailure;
          return { ok: false, message: failure?.message ?? "Could not pass this request." };
        }
      },
      acceptRequest: async (id) => {
        try {
          await acceptRequestApi(id);
          setSystemOnline(true);
          await refreshSystem();
          return { ok: true };
        } catch (error) {
          const failure = error as ApiFailure;
          return { ok: false, message: failure?.message ?? "Could not accept on the Swift system." };
        }
      },
      declineRequest: async (id) => {
        try {
          await declineRequestApi(id);
          setSystemOnline(true);
          await refreshSystem();
          return { ok: true };
        } catch (error) {
          const failure = error as ApiFailure;
          return { ok: false, message: failure?.message ?? "Could not decline on the Swift system." };
        }
      },
      cancelPost: async (id) => {
        try {
          await cancelDeparture(id);
          setSystemOnline(true);
          await refreshSystem();
          return { ok: true };
        } catch (error) {
          const failure = error as ApiFailure;
          return { ok: false, message: failure?.message ?? "Could not cancel on the Swift system." };
        }
      },
      resetDemo: () => {
        void refreshSystem();
      },
    }),
    [ready, state, session, identity, earnings, systemOnline, openLanes, refreshSystem, driverId, resolveDriverId],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}
