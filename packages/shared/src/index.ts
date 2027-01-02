export type AppRole = "customer" | "provider" | "worker";

export const SERVDEAL_BRAND = Object.freeze({
  name: "ServDeal",
  tagline: "Fixing Problems, Delivering Trust",
  colors: {
    orange: "#ff7a00",
    navy: "#0b1f4d",
    white: "#ffffff",
    ink: "#111827",
    muted: "#64748b",
    surface: "#f8fafc",
    border: "#e2e8f0",
    danger: "#dc2626",
    success: "#15803d",
  },
});

export const ROLE_NAVIGATION: Record<AppRole, readonly string[]> = {
  customer: ["Home", "Bookings", "Track", "Wallet", "Profile"],
  provider: ["Overview", "Bookings", "Services", "Team", "Earnings", "Profile"],
  worker: ["My Jobs", "Shift", "Earnings", "Documents", "Profile"],
};

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

/** Implement with iOS Keychain / Android Keystore-backed secure storage.
 * Never implement this interface with AsyncStorage or plain preferences.
 */
export interface SecureSessionStore {
  getTokens(): Promise<SessionTokens | null>;
  setTokens(tokens: SessionTokens): Promise<void>;
  clear(): Promise<void>;
}

export interface RefreshResult extends SessionTokens {}

/** Durable queue adapter. Persist only replay-safe command metadata and payloads;
 * never queue payment authorization or OTP secrets for blind background replay.
 */
export interface OfflineCommand {
  id: string;
  kind: "booking-draft" | "location-sample" | "proof-upload" | "profile-update";
  createdAt: string;
  payload: unknown;
  idempotencyKey?: string;
}

export interface OfflineQueue {
  enqueue(command: OfflineCommand): Promise<void>;
  peek(limit: number): Promise<OfflineCommand[]>;
  remove(id: string): Promise<void>;
}
