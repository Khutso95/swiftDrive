import * as Crypto from "expo-crypto";
import { DEFAULT_DRIVER_ID } from "./config";
import { deleteSecureItem, getSecureItem, setSecureItem } from "./secureStorage";

const ACCOUNTS_KEY = "swift.driver.accounts.v1";
const SESSION_KEY = "swift.driver.session.v1";

export type StoredAccount = {
  email: string;
  name: string;
  phone: string;
  passwordHash: string;
  createdAt: number;
  /** Swift.System driver id this account posts and lists under. */
  driverId: string;
};

export type AuthSession = {
  email: string;
  signedInAt: number;
};

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/** Stable slug for Swift.System — lowercase letters, digits, hyphens. */
export function driverIdFromEmail(email: string): string {
  const local = normalizeEmail(email).split("@")[0] ?? "";
  const slug = local
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return slug || DEFAULT_DRIVER_ID;
}

function withDriverId(account: StoredAccount): StoredAccount {
  if (account.driverId && typeof account.driverId === "string") {
    return { ...account, driverId: account.driverId.trim().toLowerCase() || DEFAULT_DRIVER_ID };
  }
  return { ...account, driverId: driverIdFromEmail(account.email) };
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));
}

export function isValidPassword(password: string) {
  return password.length >= 6;
}

async function hashPassword(email: string, password: string) {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${normalizeEmail(email)}::${password}::swift-driver`,
  );
}

async function readAccounts(): Promise<StoredAccount[]> {
  try {
    const raw = await getSecureItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredAccount[];
    if (!Array.isArray(parsed)) return [];
    const migrated = parsed.map((account) => withDriverId(account));
    // Persist migrated driverIds so post/list always use the same bound id.
    if (migrated.some((account, index) => account.driverId !== (parsed[index] as StoredAccount | undefined)?.driverId)) {
      await writeAccounts(migrated).catch(() => undefined);
    }
    return migrated;
  } catch {
    return [];
  }
}

async function writeAccounts(accounts: StoredAccount[]) {
  await setSecureItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export async function loadSession(): Promise<AuthSession | null> {
  try {
    const raw = await getSecureItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.email || typeof parsed.email !== "string") return null;
    return { email: normalizeEmail(parsed.email), signedInAt: parsed.signedInAt };
  } catch {
    return null;
  }
}

export async function clearSession() {
  await deleteSecureItem(SESSION_KEY);
}

async function writeSession(email: string) {
  const session: AuthSession = { email: normalizeEmail(email), signedInAt: Date.now() };
  await setSecureItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export async function findAccount(email: string) {
  const accounts = await readAccounts();
  return accounts.find((account) => account.email === normalizeEmail(email)) ?? null;
}

export async function updateAccountDriverId(email: string, driverId: string) {
  const nextId = driverId.trim().toLowerCase();
  if (!nextId) return null;
  const accounts = await readAccounts();
  const index = accounts.findIndex((account) => account.email === normalizeEmail(email));
  if (index < 0) return null;
  const updated = { ...accounts[index], driverId: nextId };
  accounts[index] = updated;
  await writeAccounts(accounts);
  return updated;
}

export async function signUpAccount(input: {
  name: string;
  phone: string;
  email: string;
  password: string;
  driverId?: string;
}): Promise<{ ok: true; session: AuthSession; account: StoredAccount } | { ok: false; message: string }> {
  const email = normalizeEmail(input.email);
  const name = input.name.trim();
  const phone = input.phone.trim();
  if (name.length < 2) return { ok: false, message: "Enter your full name." };
  if (phone.length < 9) return { ok: false, message: "Enter a valid phone number." };
  if (!isValidEmail(email)) return { ok: false, message: "Enter a valid email address." };
  if (!isValidPassword(input.password)) return { ok: false, message: "Password must be at least 6 characters." };

  try {
    const accounts = await readAccounts();
    if (accounts.some((account) => account.email === email)) {
      return { ok: false, message: "An account with that email already exists. Log in instead." };
    }

    const account: StoredAccount = {
      email,
      name,
      phone,
      passwordHash: await hashPassword(email, input.password),
      createdAt: Date.now(),
      driverId: (input.driverId?.trim().toLowerCase() || driverIdFromEmail(email)),
    };
    await writeAccounts([...accounts, account]);
    const session = await writeSession(email);
    return { ok: true, session, account };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown storage error";
    return { ok: false, message: `Could not save the account on this phone. ${detail}` };
  }
}

export async function signInAccount(input: {
  email: string;
  password: string;
}): Promise<{ ok: true; session: AuthSession; account: StoredAccount } | { ok: false; message: string }> {
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) return { ok: false, message: "Enter a valid email address." };
  if (!input.password) return { ok: false, message: "Enter your password." };

  try {
    const account = await findAccount(email);
    if (!account) return { ok: false, message: "No account found for that email. Sign up first." };

    const passwordHash = await hashPassword(email, input.password);
    if (passwordHash !== account.passwordHash) {
      return { ok: false, message: "Email or password is incorrect." };
    }

    // Persist migrated driverId for older accounts.
    await writeAccounts(
      (await readAccounts()).map((row) => (row.email === account.email ? account : row)),
    );

    const session = await writeSession(email);
    return { ok: true, session, account };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown storage error";
    return { ok: false, message: `Could not sign in on this phone. ${detail}` };
  }
}
