import type {
  CommentDto,
  CompareDto,
  DiaryEntryDto,
  DiaryPage,
  EditorOrderDto,
  FeedPage,
  FlaggedWorkDto,
  FranchiseDetail,
  FranchiseSummary,
  FranchiseUpdateDto,
  ListDto,
  ListSummaryDto,
  LoggedWorkDto,
  MeDto,
  OrderRevisionDto,
  PersonDto,
  ProfileDto,
  SearchResults,
  StatsDto,
  UpNextCard,
  UserEntryDto,
  UserSummary,
  WorkDetail,
  WorkSummary,
  YearInReviewDto,
} from "./api-types";
import type { EntryStatus, MediaType, OrderKind, OrderStatus } from "./media";
import type {
  CreateListInput,
  DeleteAccountInput,
  FollowFranchiseInput,
  ReplaceOrderStepsInput,
  SetFranchisePositionsInput,
  SetOrderStatusInput,
  UpdateLogInput,
  UpdateMeInput,
  UpdateWorkDateInput,
  UpsertEntryInput,
} from "./schemas";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface ApiClientOptions {
  /** Dev-only: sent as x-user-id (ignored in production). The website uses its session cookie instead. */
  userId?: string;
  fetch?: typeof fetch;
}

const qs = (params: Record<string, string | number | undefined | null>) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "");
  return entries.length
    ? `?${new URLSearchParams(entries.map(([k, v]): [string, string] => [k, String(v)])).toString()}`
    : "";
};

/** Typed client used by both the web and mobile apps. */
export function createApiClient(baseUrl: string, options: ApiClientOptions = {}) {
  const doFetch = options.fetch ?? fetch;

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = { accept: "application/json" };
    if (init.body) headers["content-type"] = "application/json";
    if (options.userId) headers["x-user-id"] = options.userId;
    const res = await doFetch(`${baseUrl}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } });
    if (!res.ok) {
      let detail = "";
      try {
        const body = (await res.json()) as { error?: string; message?: string };
        detail = body.error ?? body.message ?? "";
      } catch {
        // no JSON body
      }
      throw new ApiError(res.status, detail || `${init.method ?? "GET"} ${path} failed: ${res.status}`);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  async function orNull<T>(p: Promise<T>): Promise<T | null> {
    try {
      return await p;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 401)) return null;
      throw e;
    }
  }

  const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });
  const u = (username: string) => `/users/${encodeURIComponent(username)}`;

  return {
    listFranchises: (medium?: MediaType) => request<FranchiseSummary[]>(`/franchises${qs({ medium })}`),
    getFranchise: (slug: string, opts: { order?: OrderKind; reviews?: "all" } = {}) =>
      orNull(request<FranchiseDetail>(`/franchises/${encodeURIComponent(slug)}${qs(opts)}`)),
    getWork: (slug: string, opts: { reviews?: "all" } = {}) => orNull(request<WorkDetail>(`/works/${encodeURIComponent(slug)}${qs(opts)}`)),
    searchWorks: (q: string) => request<WorkSummary[]>(`/works/search${qs({ q })}`),
    search: (q: string, medium?: MediaType) => request<SearchResults>(`/search${qs({ q, medium })}`),
    people: (q: string, limit?: number) => request<(UserSummary & { followedByMe: boolean })[]>(`/people${qs({ q, limit })}`),

    me: () => orNull(request<MeDto>("/me")),
    updateMe: (input: UpdateMeInput) => request<MeDto>("/me", json("PATCH", input)),
    /** Deletes the account and everything logged with it, and signs out. */
    deleteAccount: (input: DeleteAccountInput) => request<void>("/me", json("DELETE", input)),
    setFavourites: (workIds: string[]) => request<MeDto>("/me/favourites", json("PUT", { workIds })),
    myEntries: () => request<UserEntryDto[]>("/me/entries"),
    upsertEntry: (workId: string, input: UpsertEntryInput) =>
      request<UserEntryDto>(`/me/entries/${encodeURIComponent(workId)}`, json("PUT", input)),
    deleteEntry: (workId: string) =>
      request<void>(`/me/entries/${encodeURIComponent(workId)}`, { method: "DELETE" }),
    /** Fixes one diary entry (date, review, rewatch, private). */
    updateLog: (logId: string, input: UpdateLogInput) =>
      request<DiaryEntryDto>(`/me/logs/${encodeURIComponent(logId)}`, json("PATCH", input)),
    /** Deletes one diary entry. The work stays in your log with its status and rating. */
    deleteLog: (logId: string) => request<void>(`/me/logs/${encodeURIComponent(logId)}`, { method: "DELETE" }),
    followFranchise: (slug: string, input: FollowFranchiseInput = {}) =>
      request<{ preferredOrder: OrderKind | null }>(`/me/franchises/${encodeURIComponent(slug)}/follow`, json("PUT", input)),
    unfollowFranchise: (slug: string) =>
      request<void>(`/me/franchises/${encodeURIComponent(slug)}/follow`, { method: "DELETE" }),
    upNext: () => request<UpNextCard[]>("/me/up-next"),
    suggestions: () => request<PersonDto[]>("/me/suggestions"),
    franchiseUpdates: () => request<FranchiseUpdateDto[]>("/me/franchise-updates"),
    createList: (input: CreateListInput) => request<ListDto>("/me/lists", json("POST", input)),
    /** Replaces a list's title, description and works. */
    updateList: (listId: string, input: CreateListInput) =>
      request<ListDto>(`/me/lists/${encodeURIComponent(listId)}`, json("PUT", input)),
    deleteList: (listId: string) => request<void>(`/me/lists/${encodeURIComponent(listId)}`, { method: "DELETE" }),

    feed: (opts: { scope?: "following" | "mine"; medium?: MediaType; before?: string; limit?: number } = {}) =>
      request<FeedPage>(`/feed${qs(opts)}`),
    like: (logId: string) => request<{ likes: number }>(`/logs/${logId}/like`, { method: "PUT" }),
    unlike: (logId: string) => request<{ likes: number }>(`/logs/${logId}/like`, { method: "DELETE" }),
    comments: (logId: string) => request<CommentDto[]>(`/logs/${logId}/comments`),
    addComment: (logId: string, body: string) => request<CommentDto>(`/logs/${logId}/comments`, json("POST", { body })),

    profile: (username: string) => orNull(request<ProfileDto>(u(username))),
    stats: (username: string, opts: { range?: "year" | "all"; year?: number } = {}) =>
      request<StatsDto>(`${u(username)}/stats${qs(opts)}`),
    yearInReview: (username: string, year: number) => orNull(request<YearInReviewDto>(`${u(username)}/year/${year}`)),
    diary: (username: string, page?: number) => orNull(request<DiaryPage>(`${u(username)}/diary${qs({ page })}`)),
    /** What someone has logged, newest change first. `status: "planned"` is their watchlist. */
    loggedWorks: (username: string, opts: { medium?: MediaType; status?: EntryStatus } = {}) =>
      request<LoggedWorkDto[]>(`${u(username)}/entries${qs(opts)}`),
    lists: (username: string) => request<ListSummaryDto[]>(`${u(username)}/lists`),
    followers: (username: string) => request<(UserSummary & { followedByMe: boolean })[]>(`${u(username)}/followers`),
    following: (username: string) => request<(UserSummary & { followedByMe: boolean })[]>(`${u(username)}/following`),
    followUser: (username: string) => request<{ followers: number }>(`${u(username)}/follow`, { method: "PUT" }),
    unfollowUser: (username: string) => request<{ followers: number }>(`${u(username)}/follow`, { method: "DELETE" }),
    compare: (username: string) => orNull(request<CompareDto>(`${u(username)}/compare`)),

    getList: (id: string) => orNull(request<ListDto>(`/lists/${encodeURIComponent(id)}`)),

    editor: {
      orders: (status?: OrderStatus) => request<EditorOrderDto[]>(`/editor/orders${qs({ status })}`),
      replaceSteps: (orderId: string, input: ReplaceOrderStepsInput) =>
        request<EditorOrderDto>(`/editor/orders/${orderId}/steps`, json("PUT", input)),
      setStatus: (orderId: string, input: SetOrderStatusInput) =>
        request<EditorOrderDto>(`/editor/orders/${orderId}/status`, json("POST", input)),
      revisions: (orderId: string) => request<OrderRevisionDto[]>(`/editor/orders/${orderId}/revisions`),
      rollback: (orderId: string, revision: number) =>
        request<EditorOrderDto>(`/editor/orders/${orderId}/rollback`, json("POST", { revision })),
      flaggedWorks: () => request<FlaggedWorkDto[]>("/editor/flagged-works"),
      updateWorkDate: (workId: string, input: UpdateWorkDateInput) =>
        request<WorkSummary>(`/editor/works/${workId}`, json("PATCH", input)),
      setPositions: (franchiseSlug: string, input: SetFranchisePositionsInput) =>
        request<void>(`/editor/franchises/${encodeURIComponent(franchiseSlug)}/positions`, json("PUT", input)),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
