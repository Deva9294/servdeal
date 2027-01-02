import { ApiErrorSchema, type ApiError } from "@servdeal/contracts";
import type { RefreshResult, SecureSessionStore } from "@servdeal/shared";

export interface ApiClientOptions {
  baseUrl: string;
  session: SecureSessionStore;
  /** Calls the backend refresh endpoint. Kept injectable until the compatible
   * rotating-refresh endpoint is shipped; do not fake this in app code.
   */
  refreshSession?: (refreshToken: string) => Promise<RefreshResult>;
  timeoutMs?: number;
  maxRetries?: number;
  fetchImpl?: typeof fetch;
}

export interface RequestOptions extends Omit<RequestInit, "headers"> {
  headers?: HeadersInit;
  auth?: boolean;
  idempotencyKey?: string;
  retry?: boolean;
  timeoutMs?: number;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;
  readonly requestId?: string;
  constructor(status: number, payload: ApiError | undefined, fallback: string) {
    super(payload?.message ?? fallback);
    this.name = "ApiClientError";
    this.status = status;
    this.code = payload?.code;
    this.details = payload?.details;
    this.requestId = payload?.requestId;
  }
}

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const retryableStatus = new Set([408, 425, 429, 500, 502, 503, 504]);
const safeMethod = (method: string) => ["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());

export class ServDealApiClient {
  private refreshPromise: Promise<void> | null = null;
  private readonly fetcher: typeof fetch;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;

  constructor(private readonly options: ApiClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "") + "/";
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.maxRetries = options.maxRetries ?? 2;
    this.fetcher = options.fetchImpl ?? fetch;
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const method = (options.method ?? "GET").toUpperCase();
    const canRetry = options.retry !== false && (safeMethod(method) || Boolean(options.idempotencyKey));
    const headers = new Headers(options.headers);
    headers.set("Accept", "application/json");
    if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

    const perform = async (attempt: number, refreshed: boolean): Promise<T> => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? this.timeoutMs);
      const externalSignal = options.signal;
      const abort = () => controller.abort();
      externalSignal?.addEventListener("abort", abort, { once: true });
      try {
        if (options.auth !== false) {
          const tokens = await this.options.session.getTokens();
          if (tokens?.accessToken) headers.set("Authorization", `Bearer ${tokens.accessToken}`);
        }
        const response = await this.fetcher(new URL(path.replace(/^\/+/, ""), this.baseUrl), {
          ...options,
          method,
          headers,
          signal: controller.signal,
        });
        if (response.status === 401 && options.auth !== false && !refreshed && this.options.refreshSession) {
          await this.refreshTokens();
          return perform(attempt, true);
        }
        if (!response.ok) {
          const raw = await response.json().catch(() => undefined);
          const parsed = ApiErrorSchema.safeParse(raw);
          const error = new ApiClientError(response.status, parsed.success ? parsed.data : undefined, response.statusText);
          if (canRetry && attempt < this.maxRetries && retryableStatus.has(response.status)) {
            await sleep(Math.min(500 * (2 ** attempt), 4_000));
            return perform(attempt + 1, refreshed);
          }
          throw error;
        }
        if (response.status === 204) return undefined as T;
        return await response.json() as T;
      } catch (error) {
        if (error instanceof ApiClientError) throw error;
        if (canRetry && attempt < this.maxRetries && !externalSignal?.aborted) {
          await sleep(Math.min(500 * (2 ** attempt), 4_000));
          return perform(attempt + 1, refreshed);
        }
        throw error;
      } finally {
        clearTimeout(timeout);
        externalSignal?.removeEventListener("abort", abort);
      }
    };
    return perform(0, false);
  }

  private async refreshTokens(): Promise<void> {
    if (!this.options.refreshSession) throw new Error("Refresh session handler is not configured");
    if (!this.refreshPromise) {
      this.refreshPromise = (async () => {
        const current = await this.options.session.getTokens();
        if (!current?.refreshToken) {
          await this.options.session.clear();
          throw new Error("Session expired");
        }
        try {
          const next = await this.options.refreshSession!(current.refreshToken);
          await this.options.session.setTokens(next);
        } catch (error) {
          await this.options.session.clear();
          throw error;
        }
      })().finally(() => { this.refreshPromise = null; });
    }
    await this.refreshPromise;
  }

  async getAllPages<T>(path: string, pageSize = 50): Promise<T[]> {
    const items: T[] = [];
    let page = 1;
    for (;;) {
      const separator = path.includes("?") ? "&" : "?";
      const response = await this.request<{ data: T[]; pagination?: { hasNextPage?: boolean; totalPages?: number } }>(
        `${path}${separator}page=${page}&limit=${pageSize}`,
      );
      items.push(...(response.data ?? []));
      const hasNext = response.pagination?.hasNextPage ?? (
        response.pagination?.totalPages !== undefined && page < response.pagination.totalPages
      );
      if (!hasNext) return items;
      page += 1;
    }
  }
}
