export interface D1ResultMeta {
  changes?: number;
  duration?: number;
  last_row_id?: number;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean; meta?: D1ResultMeta }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean; meta?: D1ResultMeta }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface KVNamespace {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface R2ObjectBody {
  body: ReadableStream;
  httpEtag: string;
  size: number;
  httpMetadata?: {
    contentType?: string;
    cacheControl?: string;
  };
  writeHttpMetadata(headers: Headers): void;
}

export interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  put(
    key: string,
    value: ArrayBuffer | ReadableStream | string,
    options?: {
      httpMetadata?: {
        contentType?: string;
        cacheControl?: string;
        contentDisposition?: string;
      };
      customMetadata?: Record<string, string>;
    }
  ): Promise<unknown>;
  delete?(key: string): Promise<void>;
}

export interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

export interface WorkerEnv {
  ASSETS: Fetcher;
  VZACCOUNTS?: Fetcher;
  GREEN_DB?: D1Database;
  GREEN_KV?: KVNamespace;
  EVIDENCE_BUCKET?: R2Bucket;
  APP_DOMAIN?: string;
  PORTAL_URL?: string;
  VZ_ACCOUNTS_ISSUER?: string;
  VZ_OIDC_AUDIENCE?: string;
  VITE_VZ_OIDC_CLIENT_ID?: string;
  SESSION_SECRET?: string;
  INTERNAL_RPC_SECRET?: string;
  ACCOUNT_DASHBOARD_URL?: string;
  SUPPORT_URL?: string;
  SPONSOR_DOMAIN?: string;
  ALLOWED_ORIGINS?: string;
  ALLOW_WORKERS_DEV_DIRECT?: string;
  TURNSTILE_SECRET_KEY?: string;
  ADMIN_EMAILS?: string;
  REPORT_WEBHOOK_URL?: string;
}
