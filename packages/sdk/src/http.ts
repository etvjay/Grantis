export interface GrantisClientOptions {
  baseUrl: string;
  operatorToken?: string;
  sessionToken?: string;
  fetchImpl?: typeof fetch;
}

export class GrantisApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    public readonly body: unknown,
    message?: string,
  ) {
    super(message ?? `Grantis API error (${status}): ${code}`);
    this.name = "GrantisApiError";
  }
}

export class GrantisAccessUnavailableError extends GrantisApiError {
  constructor(body: unknown, message?: string) {
    super(503, "access_unavailable", body, message ?? "Live pass access unavailable (HTTP 503 — fail closed)");
    this.name = "GrantisAccessUnavailableError";
  }
}

export interface HttpClient {
  request<T>(
    method: "GET" | "POST",
    path: string,
    options?: {
      body?: unknown;
      auth?: "operator" | "session" | "none";
      headers?: Record<string, string>;
    },
  ): Promise<T>;
}

export function createHttpClient(opts: GrantisClientOptions): HttpClient {
  const baseUrl = opts.baseUrl.replace(/\/+$/, "");
  const fetchFn = opts.fetchImpl ?? globalThis.fetch;

  return {
    async request<T>(
      method: "GET" | "POST",
      path: string,
      options?: {
        body?: unknown;
        auth?: "operator" | "session" | "none";
        headers?: Record<string, string>;
      },
    ): Promise<T> {
      const headers: Record<string, string> = {
        accept: "application/json",
        ...options?.headers,
      };
      if (options?.body !== undefined) {
        headers["content-type"] = "application/json";
      }
      if (options?.auth === "operator" && opts.operatorToken) {
        headers.authorization = `Bearer ${opts.operatorToken}`;
      } else if (options?.auth === "session" && opts.sessionToken) {
        headers.authorization = `Bearer ${opts.sessionToken}`;
      }

      const res = await fetchFn(`${baseUrl}${path}`, {
        method,
        headers,
        body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
      });

      const text = await res.text();
      let parsed: unknown = null;
      if (text) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = { raw: text };
        }
      }

      if (!res.ok) {
        const errCode =
          parsed && typeof parsed === "object" && "error" in parsed && typeof (parsed as { error: unknown }).error === "string"
            ? (parsed as { error: string }).error
            : `http_${res.status}`;
        if (res.status === 503 && errCode === "access_unavailable") {
          throw new GrantisAccessUnavailableError(parsed);
        }
        throw new GrantisApiError(res.status, errCode, parsed);
      }

      return parsed as T;
    },
  };
}
