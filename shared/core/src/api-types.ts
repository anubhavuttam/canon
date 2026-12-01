import type { EntryStatus, MediaType, ProgressUnit, RelationKind } from "./media";

// Response shapes returned by backend/api. Web and mobile import these,
// so a change here is checked everywhere at compile time.

export interface WorkSummary {
  id: string;
  slug: string;
  type: MediaType;
  title: string;
  releaseYear: number | null;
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
  updatedAt: string;
}

export interface FranchiseSummary {
  id: string;
  slug: string;
  name: string;
  workCount: number;
}

export interface FranchiseDetail {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  /** In release order. */
  works: WorkSummary[];
  /** Only relations between works in this franchise. */
  relations: WorkRelationDto[];
  /** The signed-in user's entries for these works (empty when signed out). */
  myEntries: UserEntryDto[];
}

export interface WorkDetail extends WorkSummary {
  synopsis: string | null;
  altTitles: { title: string; language: string | null }[];
  relations: (WorkRelationDto & { otherWork: WorkSummary })[];
  franchises: { slug: string; name: string }[];
}

export interface FeedItem {
  id: string;
  username: string;
  work: WorkSummary;
  rating: number | null;
  review: string | null;
  containsSpoilers: boolean;
  loggedOn: string;
}
