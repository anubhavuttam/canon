import type {
  FeedItem,
  FranchiseDetail,
  FranchiseSummary,
  UserEntryDto,
  WorkDetail,
  WorkSummary,
} from "./api-types";
import type { UpsertEntryInput } from "./schemas";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface ApiClientOptions {
  /** Dev-only auth: sent as x-user-id until real auth (Better Auth) is wired in. */
  userId?: string;
  fetch?: typeof fetch;
}

/** Typed client used by both the web and mobile apps. */
export function createApiClient(baseUrl: string, options: ApiClientOptions = {}) {
  const doFetch = options.fetch ?? fetch;

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = { accept: "application/json" };
    if (init.body) headers["content-type"] = "application/json";
    if (options.userId) headers["x-user-id"] = options.userId;
    const res = await doFetch(`${baseUrl}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } });
    if (!res.ok) throw new ApiError(res.status, `${init.method ?? "GET"} ${path} failed: ${res.status}`);
    return (await res.json()) as T;
  }

  async function orNull<T>(p: Promise<T>): Promise<T | null> {
    try {
      return await p;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  return {
    listFranchises: () => request<FranchiseSummary[]>("/franchises"),
    getFranchise: (slug: string) => orNull(request<FranchiseDetail>(`/franchises/${encodeURIComponent(slug)}`)),
    getWork: (slug: string) => orNull(request<WorkDetail>(`/works/${encodeURIComponent(slug)}`)),
    searchWorks: (q: string) => request<WorkSummary[]>(`/works/search?q=${encodeURIComponent(q)}`),
    myEntries: () => request<UserEntryDto[]>("/me/entries"),
    upsertEntry: (workId: string, input: UpsertEntryInput) =>
      request<UserEntryDto>(`/me/entries/${encodeURIComponent(workId)}`, { method: "PUT", body: JSON.stringify(input) }),
    feed: () => request<FeedItem[]>("/feed"),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
