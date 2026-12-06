import type {
  DatePrecision,
  EntryStatus,
  MediaType,
  OrderKind,
  OrderStatus,
  ProgressUnit,
  RelationKind,
  UserRole,
} from "./media";
import type { WorkState } from "./progress";

// Response shapes returned by backend/api. Web and mobile import these,
// so a change here is checked everywhere at compile time.

export interface WorkSummary {
  id: string;
  slug: string;
  type: MediaType;
  title: string;
  releaseYear: number | null;
  /** First release anywhere, ISO date. Year-only dates are YYYY-01-01 with precision "year". */
  releaseDate: string | null;
  releaseDatePrecision: DatePrecision | null;
  progressUnit: ProgressUnit;
  totalUnits: number | null;
  coverUrl: string | null;
  /** Community average, 0–100. Null until someone rates it. */
  averageRating: number | null;
  ratingCount: number;
}

export interface WorkRelationDto {
  fromWorkId: string;
  toWorkId: string;
  kind: RelationKind;
}

export interface UserEntryDto {
  id: string;
  workId: string;
  status: EntryStatus;
  rating: number | null;
  progress: number;
  platform: string | null;
  /** Games: "100% complete" on top of completed. */
  fullCompletion: boolean;
  updatedAt: string;
}

/** Public face of a user: never includes private settings. */
export interface UserSummary {
  id: string;
  username: string;
  displayName: string | null;
  avatarColor: string;
}

export interface FranchiseSummary {
  id: string;
  slug: string;
  name: string;
  workCount: number;
}

export interface OrderSummary {
  id: string;
  slug: string;
  kind: OrderKind;
  status: OrderStatus;
  title: string;
  /** Where the order came from, shown on the page. */
  source: string;
  sourceUrl: string | null;
  revision: number;
}

export interface OrderStepDto {
  position: number;
  work: WorkSummary & { synopsis: string | null };
  note: string | null;
  noteSpoiler: boolean;
  /** Which source placed this step. */
  placedBy: string;
  /** The signed-in user's state for this work ("not_started" when signed out). */
  state: WorkState;
}

export interface FranchiseOrderDto extends OrderSummary {
  steps: OrderStepDto[];
  progress: { done: number; total: number; nextIndex: number | null };
}

export interface FranchiseDetail {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  /** Every work in the franchise, in release order. */
  works: WorkSummary[];
  /** Only relations between works in this franchise. */
  relations: WorkRelationDto[];
  /** The signed-in user's entries for these works (empty when signed out). */
  myEntries: UserEntryDto[];
  /** Published orders the user can switch between. */
  orders: OrderSummary[];
  /** The order shown: the one asked for, else the user's choice, else chronological, else release. */
  order: FranchiseOrderDto | null;
  /** Null when not following (or signed out). */
  following: { preferredOrder: OrderKind | null } | null;
  /** Hide synopses after the current step (on when signed out). */
  spoilerSafe: boolean;

  // Editorial content
  tagline: string | null;
  createdBy: string | null;
  highlights: { icon: string; title: string; text: string }[];
  contentNotes: string[];
  adaptationMap: {
    intro: string;
    rows: { label: string; segments: { label: string; size: number; tone: string }[] }[];
    callout?: { lead: string; text: string };
  } | null;

  // Computed
  years: { first: number | null; last: number | null };
  media: MediaType[];
  /** Average of every rating of every work here, 0-100. */
  communityAverage: number | null;
  /** The signed-in user's average rating across this franchise, 0-100. */
  myAverageRating: number | null;
  reviews: ReviewDto[];
  reviewCount: number;
  /** Which work people logged first, among people who logged this franchise. */
  fansStarted: { work: WorkSummary; percent: number }[];
  lists: { id: string; title: string; itemCount: number; owner: string }[];
}

export interface ReviewDto {
  id: string;
  user: UserSummary;
  work: Pick<WorkSummary, "id" | "slug" | "title" | "type">;
  text: string;
  rating: number | null;
  containsSpoilers: boolean;
  loggedOn: string;
}

export interface UpNextCard {
  franchise: { id: string; slug: string; name: string };
  order: { kind: OrderKind; title: string };
  done: number;
  total: number;
  /** Null when the user has finished every step. */
  next: { position: number; work: WorkSummary; entry: UserEntryDto | null } | null;
}

export interface MeDto {
  id: string;
  username: string;
  displayName: string | null;
  avatarColor: string;
  bio: string | null;
  role: UserRole;
  spoilerSafe: boolean;
  ratingScale: "stars5" | "ten" | "hundred";
  favourites: WorkSummary[];
  /** False for accounts made with Google only: deleting one needs a recent sign-in instead of a password. */
  hasPassword: boolean;
}

export interface EditorOrderDto extends OrderSummary {
  franchise: { slug: string; name: string };
  steps: { position: number; work: WorkSummary; note: string | null; placedBy: string }[];
  updatedAt: string;
}

export interface OrderRevisionDto {
  revision: number;
  summary: string | null;
  authorUsername: string | null;
  createdAt: string;
  stepCount: number;
  status: OrderStatus;
}

export interface FlaggedWorkDto {
  work: WorkSummary;
  franchises: { slug: string; name: string }[];
  reason: "no_date" | "partial_date";
}

export interface WorkDetail extends WorkSummary {
  synopsis: string | null;
  /** The signed-in user's entry, null when not logged or signed out. */
  myEntry: UserEntryDto | null;
  altTitles: { title: string; language: string | null }[];
  relations: (WorkRelationDto & { otherWork: WorkSummary })[];
  franchises: { slug: string; name: string }[];
  /** Shared reviews, newest first: the latest 4, or up to 100 with reviews=all. */
  reviews: ReviewDto[];
  reviewCount: number;
  /** The 5 newest lists this work is on. */
  lists: { id: string; title: string; itemCount: number; owner: string }[];
}

export interface FeedItem {
  /** Log event id, or list id for kind "list". */
  id: string;
  kind: "log" | "jump" | "list";
  user: UserSummary;
  createdAt: string;
  medium: MediaType;
  /** "<user> <action> <target>": "reviewed", "finished", "logged 4 episodes of"... */
  action: string;
  target: string;
  targetHref: string;
  work: WorkSummary | null;
  /** "Episodes 5-8 · Anime", "26 h · PS5 · Finished story". */
  detail: string | null;
  rating: number | null;
  review: string | null;
  containsSpoilers: boolean;
  /** Finished one version, then started another (anime to manga). */
  jump: {
    from: { work: WorkSummary; note: string };
    to: { work: WorkSummary; note: string };
    franchiseSlug: string;
  } | null;
  list: { id: string; title: string; description: string | null; itemCount: number; works: WorkSummary[] } | null;
  likes: number;
  likedByMe: boolean;
  comments: number;
}

export interface FeedPage {
  items: FeedItem[];
  /** Pass as `before` for the next page; null at the end. */
  nextCursor: string | null;
}

export interface CommentDto {
  id: string;
  user: UserSummary;
  body: string;
  createdAt: string;
}

export interface ProfileDto {
  user: UserSummary & { bio: string | null; memberSince: string };
  counts: { logged: number; reviews: number; followers: number; following: number };
  isMe: boolean;
  followedByMe: boolean;
  favourites: WorkSummary[];
  franchises: { slug: string; name: string; done: number; total: number; media: MediaType[] }[];
}

export interface DiaryEntryDto {
  id: string;
  loggedOn: string;
  work: WorkSummary;
  /** "Episode 5 · Series", "Chapters 112-115 · Manga", "Rewatch · Film". */
  what: string;
  rating: number | null;
  isRewatch: boolean;
  review: string | null;
  containsSpoilers: boolean;
  /** false = private: only its author ever sees it. */
  shared: boolean;
}

/** GET /users/:username/diary */
export interface DiaryPage {
  entries: DiaryEntryDto[];
  /** The next (older) page, or null on the last one. */
  nextPage: number | null;
}

export interface StatsDto {
  range: "year" | "all";
  year: number;
  worksLogged: number;
  /** First log date in range. */
  since: string | null;
  totalHours: number;
  mediums: { type: MediaType; count: number; unitLabel: string; hours: number }[];
  /** Logs per month (year) or per year (all time). */
  activity: { label: string; name: string; count: number; future: boolean }[];
  /** Index 0 = 1 star ... 4 = 5 stars. */
  ratingDistribution: number[];
  averageRating: number | null;
  diary: DiaryEntryDto[];
}

export interface YearInReviewDto {
  user: UserSummary;
  year: number;
  totalHours: number;
  worksLogged: number;
  mediums: { type: MediaType; hours: number }[];
  topFranchise: {
    slug: string;
    name: string;
    cover: WorkSummary | null;
    summary: string;
    chips: { type: MediaType; label: string }[];
  } | null;
  mostRead: { title: string; detail: string } | null;
  longestPlay: { title: string; detail: string } | null;
  topRated: { title: string; detail: string } | null;
  taste: { name: string; text: string };
}

export interface CompareDto {
  them: UserSummary;
  inCommon: number;
  /** 0-100: how close your ratings are on works you both rated. Null if none. */
  agreement: number | null;
  both: { work: WorkSummary; mine: number | null; theirs: number | null }[];
  onlyThem: WorkSummary[];
}

export interface PersonDto extends UserSummary {
  followedByMe: boolean;
  /** "14 works in common", "Rates like you do". */
  why: string;
}

export interface FranchiseUpdateDto {
  franchise: { slug: string; name: string };
  medium: MediaType;
  title: string;
  detail: string;
}

export interface SearchResults {
  franchises: (FranchiseSummary & { media: MediaType[] })[];
  works: WorkSummary[];
  people: UserSummary[];
}

export interface ListDto {
  id: string;
  title: string;
  description: string | null;
  owner: UserSummary;
  createdAt: string;
  works: WorkSummary[];
}

/** A list on someone's profile: the first few works stand in for the whole. */
export interface ListSummaryDto {
  id: string;
  title: string;
  description: string | null;
  createdAt: string;
  itemCount: number;
  /** The first 4 works, in list order. */
  works: WorkSummary[];
}

export interface LoggedWorkDto {
  work: WorkSummary;
  entry: UserEntryDto;
}
