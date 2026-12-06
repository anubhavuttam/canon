import { and, eq, inArray, isNull } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import {
  normalizeEntry,
  type DatePrecision,
  type EntryStatus,
  type MediaType,
  type ProgressUnit,
  type RelationKind,
} from "@canon/core";
import {
  applySchema,
  authAccounts,
  createOrder,
  enqueue,
  follows,
  franchiseFollows,
  franchises,
  franchiseWorks,
  listItems,
  lists,
  logComments,
  logEvents,
  logLikes,
  openDatabase,
  processOutbox,
  saveOrderRevision,
  userEntries,
  userFavourites,
  users,
  viewingOrders,
  workRelations,
  works,
  workTitles,
  type AdaptationMap,
  type FranchiseHighlight,
  type Tx,
} from "../index";

// Sample catalogue: three franchises across games, series, films, comics, anime and manga.
// Works, release dates (US release where it differs) and lengths are real; game hours are rough
// main-story estimates. Editorial text is written for Canon. Every person, log, rating, review,
// like, comment and list below is SAMPLE DATA for local development.
//
// Safe to run more than once: works and franchises are upserted by slug; people and their activity
// are only added the first time. Run `pnpm db:reset` first for a clean slate.

type SeedWork = {
  key: string;
  slug: string;
  type: MediaType;
  title: string;
  releaseDate: string;
  precision?: DatePrecision;
  progressUnit: ProgressUnit;
  totalUnits: number | null;
  synopsis?: string;
  altTitles?: { title: string; language: string }[];
};

type SeedFranchise = {
  prefix: string;
  slug: string;
  name: string;
  description: string;
  tagline: string;
  createdBy: string;
  highlights: FranchiseHighlight[];
  contentNotes: string[];
  adaptationMap: AdaptationMap | null;
  works: SeedWork[];
  relations: [from: string, kind: RelationKind, to: string][];
  chronological: {
    status: "draft" | "published";
    source: string;
    steps: { key: string; note?: string; noteSpoiler?: boolean }[];
  };
};

const TLOU: SeedFranchise = {
  prefix: "tlou",
  slug: "the-last-of-us",
  name: "The Last of Us",
  description:
    "Twenty years after a fungal outbreak collapses society, a smuggler named Joel is hired to get a teenage girl, Ellie, across a ruined United States. Every version follows the same story, but they don't all cover the same parts of it, and the show reorders some events.",
  tagline: "A post-apocalyptic story told across games, TV and comics",
  createdBy: "Created by Neil Druckmann · Naughty Dog, HBO, Dark Horse",
  highlights: [
    { icon: "two-ways", title: "Two ways in", text: "Play the 2013 game (or its Part I remake), or start with Season 1 of the show." },
    { icon: "half", title: "The show is halfway through", text: "Season 2 covers Ellie's half of Part II. A third season has been announced." },
    { icon: "prequel", title: "A prequel most people miss", text: "American Dreams, a 4-issue comic, shows how Ellie met Riley before the first game." },
  ],
  contentNotes: ["Graphic violence and gore", "Loss of loved ones", "Part II is notably more intense"],
  adaptationMap: {
    intro: "How much of the game story the show has covered so far. Approximate: the show reorders some events.",
    rows: [
      {
        label: "Game story",
        segments: [
          { label: "Part I", size: 40, tone: "source-1" },
          { label: "Left Behind", size: 8, tone: "source-2" },
          { label: "Part II: Ellie", size: 20, tone: "source-3" },
          { label: "Part II: Abby", size: 20, tone: "source-4" },
          { label: "Santa Barbara", size: 12, tone: "source-5" },
        ],
      },
      {
        label: "TV series",
        segments: [
          { label: "Season 1 (Left Behind in ep. 7)", size: 48, tone: "adapt-1" },
          { label: "Season 2", size: 20, tone: "adapt-2" },
          { label: "Not adapted yet (Season 3 announced)", size: 32, tone: "pending" },
        ],
      },
    ],
    callout: { lead: "Finished Season 2?", text: "The rest of the story is in the second half of Part II." },
  },
  works: [
    { key: "game2013", slug: "the-last-of-us-2013", type: "game", title: "The Last of Us", releaseDate: "2013-06-14", progressUnit: "hour", totalUnits: 15, synopsis: "A smuggler, Joel, escorts a teenager, Ellie, across a ruined America twenty years after a fungal outbreak." },
    { key: "comic", slug: "the-last-of-us-american-dreams", type: "comic", title: "The Last of Us: American Dreams", releaseDate: "2013-04-03", progressUnit: "issue", totalUnits: 4, synopsis: "Ellie's first months at a military boarding school in Boston, a year before she meets Joel." },
    { key: "leftBehind", slug: "the-last-of-us-left-behind", type: "game", title: "The Last of Us: Left Behind", releaseDate: "2014-02-14", progressUnit: "hour", totalUnits: 3, synopsis: "Ellie and her best friend Riley spend one last night together in an abandoned Boston mall." },
    { key: "part2", slug: "the-last-of-us-part-ii", type: "game", title: "The Last of Us Part II", releaseDate: "2020-06-19", progressUnit: "hour", totalUnits: 25, synopsis: "Five years after their journey, Ellie sets out for Seattle after a violent loss in Jackson." },
    { key: "part1", slug: "the-last-of-us-part-i", type: "game", title: "The Last of Us Part I", releaseDate: "2022-09-02", progressUnit: "hour", totalUnits: 15, synopsis: "A ground-up remake of the 2013 game, including Left Behind." },
    { key: "s1", slug: "the-last-of-us-season-1", type: "show", title: "The Last of Us: Season 1", releaseDate: "2023-01-15", progressUnit: "episode", totalUnits: 9, synopsis: "HBO's adaptation of the first game: Joel and Ellie cross the country." },
    { key: "s2", slug: "the-last-of-us-season-2", type: "show", title: "The Last of Us: Season 2", releaseDate: "2025-04-13", progressUnit: "episode", totalUnits: 7, synopsis: "Life in Jackson, five years later, begins adapting Part II." },
  ],
  relations: [
    ["comic", "prequel", "game2013"],
    ["leftBehind", "side_story", "game2013"],
    ["part2", "sequel", "game2013"],
    ["part1", "remake", "game2013"],
    ["s1", "adaptation", "game2013"],
    ["s1", "adaptation", "leftBehind"],
    ["s2", "adaptation", "part2"],
    ["s2", "sequel", "s1"],
  ],
  // Left as a draft: shows the editor approval flow (it goes live only once an editor publishes it).
  chronological: {
    status: "draft",
    source: "Canon editors",
    steps: [
      { key: "comic" },
      { key: "game2013" },
      { key: "leftBehind", note: "Its flashbacks come before the game; the present day happens during the game's winter chapter." },
      { key: "part1", note: "Remake of the 2013 game: the same story." },
      { key: "s1", note: "Adapts the first game and Left Behind." },
      { key: "part2" },
      { key: "s2" },
    ],
  },
};

const STAR_WARS: SeedFranchise = {
  prefix: "sw",
  slug: "star-wars",
  name: "Star Wars",
  description:
    "A long time ago in a galaxy far, far away: the rise and fall of Anakin Skywalker, the rebellion against the Empire, and the generations that follow.",
  tagline: "A space saga told across films, series, games and comics",
  createdBy: "Created by George Lucas · Lucasfilm, Marvel, Respawn",
  highlights: [
    { icon: "two-ways", title: "Two classic ways in", text: "Release order starts with A New Hope (1977); chronological order starts with The Phantom Menace (1999)." },
    { icon: "info", title: "Stories between the films", text: "Fallen Order, Andor and Rogue One fill the gaps between the trilogies." },
    { icon: "prequel", title: "Outside the timeline", text: "Visions is a set of standalone anime shorts: watch it any time." },
  ],
  contentNotes: ["Sci-fi violence", "Andor is slower and darker than the films"],
  adaptationMap: null,
  works: [
    { key: "anh", slug: "star-wars-a-new-hope", type: "movie", title: "Star Wars: A New Hope", releaseDate: "1977-05-25", progressUnit: "none", totalUnits: null, synopsis: "Farm boy Luke Skywalker joins a rebel princess, a smuggler and an old Jedi to destroy the Death Star." },
    { key: "esb", slug: "star-wars-the-empire-strikes-back", type: "movie", title: "The Empire Strikes Back", releaseDate: "1980-05-21", progressUnit: "none", totalUnits: null, synopsis: "The Empire hunts the rebels while Luke trains with Yoda, and Vader reveals the truth." },
    { key: "rotj", slug: "star-wars-return-of-the-jedi", type: "movie", title: "Return of the Jedi", releaseDate: "1983-05-25", progressUnit: "none", totalUnits: null, synopsis: "The rebels strike the second Death Star as Luke confronts his father and the Emperor." },
    { key: "tpm", slug: "star-wars-the-phantom-menace", type: "movie", title: "The Phantom Menace", releaseDate: "1999-05-19", progressUnit: "none", totalUnits: null, synopsis: "Two Jedi find a gifted slave boy, Anakin Skywalker, on Tatooine." },
    { key: "aotc", slug: "star-wars-attack-of-the-clones", type: "movie", title: "Attack of the Clones", releaseDate: "2002-05-16", progressUnit: "none", totalUnits: null, synopsis: "Ten years later, Anakin guards Padmé as the Republic slides toward war." },
    { key: "rots", slug: "star-wars-revenge-of-the-sith", type: "movie", title: "Revenge of the Sith", releaseDate: "2005-05-19", progressUnit: "none", totalUnits: null, synopsis: "The Clone Wars end, and Anakin falls to the dark side." },
    { key: "vader", slug: "star-wars-darth-vader-2015", type: "comic", title: "Star Wars: Darth Vader (2015)", releaseDate: "2015-02-11", progressUnit: "issue", totalUnits: 25, synopsis: "After the Death Star's destruction, Vader hunts the pilot who fired the shot." },
    { key: "tfa", slug: "star-wars-the-force-awakens", type: "movie", title: "The Force Awakens", releaseDate: "2015-12-18", progressUnit: "none", totalUnits: null, synopsis: "Thirty years after the Empire's fall, a scavenger and a stormtrooper are drawn into a new war." },
    { key: "rogue", slug: "rogue-one-a-star-wars-story", type: "movie", title: "Rogue One: A Star Wars Story", releaseDate: "2016-12-16", progressUnit: "none", totalUnits: null, synopsis: "A band of rebels sets out to steal the Death Star plans." },
    { key: "tlj", slug: "star-wars-the-last-jedi", type: "movie", title: "The Last Jedi", releaseDate: "2017-12-15", progressUnit: "none", totalUnits: null, synopsis: "Rey seeks out Luke Skywalker while the Resistance flees the First Order." },
    { key: "solo", slug: "solo-a-star-wars-story", type: "movie", title: "Solo: A Star Wars Story", releaseDate: "2018-05-25", progressUnit: "none", totalUnits: null, synopsis: "A young Han Solo meets Chewbacca and Lando on his first big job." },
    { key: "mando1", slug: "the-mandalorian-season-1", type: "show", title: "The Mandalorian: Season 1", releaseDate: "2019-11-12", progressUnit: "episode", totalUnits: 8, synopsis: "A bounty hunter takes a job that changes everything." },
    { key: "fallen", slug: "star-wars-jedi-fallen-order", type: "game", title: "Star Wars Jedi: Fallen Order", releaseDate: "2019-11-15", progressUnit: "hour", totalUnits: 20, synopsis: "Five years after Order 66, a Jedi survivor named Cal Kestis is hunted by the Inquisitors." },
    { key: "tros", slug: "star-wars-the-rise-of-skywalker", type: "movie", title: "The Rise of Skywalker", releaseDate: "2019-12-20", progressUnit: "none", totalUnits: null, synopsis: "The Resistance makes its final stand against the First Order." },
    { key: "visions", slug: "star-wars-visions-volume-1", type: "anime", title: "Star Wars: Visions – Volume 1", releaseDate: "2021-09-22", progressUnit: "episode", totalUnits: 9, synopsis: "Nine short films from Japanese anime studios, each a standalone take on Star Wars.", altTitles: [{ title: "スター・ウォーズ：ビジョンズ", language: "ja" }] },
    { key: "andor1", slug: "andor-season-1", type: "show", title: "Andor: Season 1", releaseDate: "2022-09-21", progressUnit: "episode", totalUnits: 12, synopsis: "A thief named Cassian Andor is drawn into the early rebellion against the Empire." },
  ],
  relations: [
    ["esb", "sequel", "anh"],
    ["rotj", "sequel", "esb"],
    ["tpm", "prequel", "anh"],
    ["aotc", "sequel", "tpm"],
    ["rots", "sequel", "aotc"],
    ["tfa", "sequel", "rotj"],
    ["tlj", "sequel", "tfa"],
    ["tros", "sequel", "tlj"],
    ["rogue", "prequel", "anh"],
    ["andor1", "prequel", "rogue"],
    ["solo", "spin_off", "anh"],
    ["vader", "side_story", "anh"],
    ["fallen", "side_story", "rots"],
    ["mando1", "spin_off", "rotj"],
  ],
  chronological: {
    status: "published",
    source: "Canon editors",
    steps: [
      { key: "tpm" },
      { key: "aotc" },
      { key: "rots" },
      { key: "fallen", note: "Five years after Order 66." },
      { key: "solo" },
      { key: "andor1", note: "Five years before Rogue One." },
      { key: "rogue", note: "Ends minutes before A New Hope begins." },
      { key: "anh" },
      { key: "vader", note: "Between A New Hope and The Empire Strikes Back." },
      { key: "esb" },
      { key: "rotj" },
      { key: "mando1", note: "Five years after Return of the Jedi." },
      { key: "tfa" },
      { key: "tlj" },
      { key: "tros" },
      // Visions is left out: its stories are standalone and outside the main timeline.
    ],
  },
};

const AOT: SeedFranchise = {
  prefix: "aot",
  slug: "attack-on-titan",
  name: "Attack on Titan",
  description:
    "Humanity lives behind enormous walls to hide from man-eating Titans, until the day a colossal Titan breaks through. The manga tells the whole story; the anime adapts all of it.",
  tagline: "A dark fantasy told in manga and anime",
  createdBy: "Created by Hajime Isayama · Kodansha, Wit Studio, MAPPA",
  highlights: [
    { icon: "two-ways", title: "Two ways in", text: "Read the manga from chapter 1, or start with Season 1 of the anime: it adapts the whole story." },
    { icon: "half", title: "The anime finished the story", text: "The Final Chapters (2023) cover the manga's last chapters." },
    { icon: "prequel", title: "A prequel most people miss", text: "No Regrets, a 2-episode OVA, tells Levi's story before he joined the Survey Corps." },
  ],
  contentNotes: ["Graphic violence and gore", "War and genocide themes"],
  adaptationMap: {
    intro: "Which manga chapters each anime season adapts. Approximate.",
    rows: [
      {
        label: "Manga",
        segments: [
          { label: "Ch. 1–34", size: 34, tone: "source-1" },
          { label: "35–50", size: 16, tone: "source-2" },
          { label: "51–90", size: 40, tone: "source-3" },
          { label: "91–139", size: 49, tone: "source-4" },
        ],
      },
      {
        label: "Anime",
        segments: [
          { label: "Season 1", size: 34, tone: "adapt-1" },
          { label: "Season 2", size: 16, tone: "adapt-2" },
          { label: "Season 3", size: 40, tone: "adapt-3" },
          { label: "Final Season + Final Chapters", size: 49, tone: "adapt-4" },
        ],
      },
    ],
    callout: { lead: "Finished Season 3?", text: "The manga picks up at chapter 91, the same place as The Final Season." },
  },
  works: [
    { key: "manga", slug: "attack-on-titan-manga", type: "manga", title: "Attack on Titan", releaseDate: "2009-09-09", progressUnit: "chapter", totalUnits: 139, synopsis: "Eren Yeager swears to wipe out the Titans after one breaches the wall and destroys his home.", altTitles: [{ title: "進撃の巨人", language: "ja" }, { title: "Shingeki no Kyojin", language: "ja-Latn" }] },
    { key: "s1", slug: "attack-on-titan-season-1", type: "anime", title: "Attack on Titan: Season 1", releaseDate: "2013-04-07", progressUnit: "episode", totalUnits: 25, synopsis: "Eren, Mikasa and Armin join the military to fight back against the Titans.", altTitles: [{ title: "進撃の巨人", language: "ja" }] },
    { key: "noRegrets", slug: "attack-on-titan-no-regrets", type: "anime", title: "Attack on Titan: No Regrets", releaseDate: "2014-12-09", progressUnit: "episode", totalUnits: 2, synopsis: "Before he was humanity's strongest soldier, Levi lived as a thief in the Underground." },
    { key: "s2", slug: "attack-on-titan-season-2", type: "anime", title: "Attack on Titan: Season 2", releaseDate: "2017-04-01", progressUnit: "episode", totalUnits: 12, synopsis: "Titans appear inside Wall Rose, and the soldiers learn some of them are human." },
    { key: "s3", slug: "attack-on-titan-season-3", type: "anime", title: "Attack on Titan: Season 3", releaseDate: "2018-07-23", progressUnit: "episode", totalUnits: 22, synopsis: "A coup inside the walls, then the battle to retake Shiganshina and the secret in Eren's basement." },
    { key: "final", slug: "attack-on-titan-the-final-season", type: "anime", title: "Attack on Titan: The Final Season", releaseDate: "2020-12-07", progressUnit: "episode", totalUnits: 28, synopsis: "Four years later, the story crosses the sea to Marley." },
    { key: "finalChapters", slug: "attack-on-titan-the-final-chapters", type: "anime", title: "Attack on Titan: The Final Chapters", releaseDate: "2023-03-04", progressUnit: "episode", totalUnits: 2, synopsis: "The last battle, and the end of the story." },
  ],
  relations: [
    ["s1", "adaptation", "manga"],
    ["s2", "adaptation", "manga"],
    ["s3", "adaptation", "manga"],
    ["final", "adaptation", "manga"],
    ["finalChapters", "adaptation", "manga"],
    ["s2", "sequel", "s1"],
    ["s3", "sequel", "s2"],
    ["final", "sequel", "s3"],
    ["finalChapters", "sequel", "final"],
    ["noRegrets", "prequel", "s1"],
  ],
  chronological: {
    status: "published",
    source: "Canon editors",
    steps: [
      { key: "noRegrets", note: "Levi's story, years before the main one." },
      { key: "manga", note: "The original: tells the whole story. The anime seasons below adapt it." },
      { key: "s1" },
      { key: "s2" },
      { key: "s3" },
      { key: "final" },
      { key: "finalChapters" },
    ],
  },
};

const FRANCHISES = [TLOU, STAR_WARS, AOT];

// ---- Sample people (all made up) ----

const PEOPLE = [
  { username: "mara_reads", displayName: "Mara", color: "#0F7B74", bio: "Reads the book first. Always." },
  { username: "tomas.plays", displayName: "Tomás", color: "#4A48C9", bio: "Games first, then whatever they turn into." },
  { username: "ivy_k", displayName: "Ivy", color: "#a5612f", bio: "Anime first, manga when I can't wait." },
  { username: "dev.r", displayName: "Dev", color: "#C1273F", bio: "Lists, lists, lists." },
  { username: "nadia", displayName: "Nadia", color: "#008300", bio: "Slowly working through every Star Wars story." },
  { username: "kenji", displayName: "Kenji", color: "#2a78d6", bio: "Weekly anime, monthly manga." },
  { username: "aiko.reads", displayName: "Aiko", color: "#6250d6", bio: "Manga collector." },
  { username: "leo_games", displayName: "Leo", color: "#1baf7a", bio: "Platinum or it didn't happen." },
  { username: "priya", displayName: "Priya", color: "#e87ba4", bio: "Films on Fridays." },
];
/** Who the demo user follows; the rest show up under "People with your taste". */
const DEMO_FOLLOWS = ["mara_reads", "tomas.plays", "ivy_k", "dev.r", "nadia", "kenji"];
const FOLLOW_DEMO = ["mara_reads", "tomas.plays", "ivy_k"];

type Act = {
  status: EntryStatus;
  progress?: number;
  rating?: number | null;
  review?: string;
  spoilers?: boolean;
  rewatch?: boolean;
  platform?: string;
  full?: boolean;
};
/** [username, "franchise.work", "YYYY-MM-DD HH", what happened] in time order. */
const ACTIVITY: [string, string, string, Act][] = [
  ["mara_reads", "tlou.s1", "2023-03-10 20", { status: "completed", rating: 90 }],
  ["mara_reads", "tlou.game2013", "2024-05-02 21", { status: "completed", rating: 100, platform: "PS4" }],
  ["mara_reads", "aot.s1", "2024-01-10 19", { status: "completed", rating: 80 }],
  ["mara_reads", "aot.manga", "2025-02-01 22", { status: "completed", rating: 90 }],
  ["mara_reads", "sw.andor1", "2026-10-20 21", { status: "completed", rating: 100, review: "The best Star Wars has been in years. The prison episodes alone are worth it." }],
  ["mara_reads", "tlou.s1", "2026-11-30 10", { status: "completed", rating: 90, rewatch: true, review: "Second time through and episode 3 still wrecks me. It does something the game never tried, and it works." }],

  ["tomas.plays", "tlou.game2013", "2025-08-01 22", { status: "completed", rating: 90, platform: "PS4" }],
  ["tomas.plays", "tlou.leftBehind", "2025-08-03 21", { status: "completed", rating: 90, platform: "PS4" }],
  ["tomas.plays", "sw.fallen", "2026-06-12 23", { status: "completed", rating: 80, platform: "PS5" }],
  ["tomas.plays", "tlou.part2", "2026-11-20 22", { status: "in_progress", progress: 18, platform: "PS5" }],
  ["tomas.plays", "tlou.part2", "2026-11-30 07", { status: "completed", rating: 80, platform: "PS5", review: "Hard to play, harder to stop thinking about. Play Left Behind first, it changes how the ending lands." }],

  ["ivy_k", "aot.s1", "2026-09-01 20", { status: "completed", rating: 90 }],
  ["ivy_k", "aot.s2", "2026-09-15 20", { status: "completed", rating: 80 }],
  ["ivy_k", "aot.s3", "2026-11-29 18", { status: "completed", rating: 100 }],
  ["ivy_k", "aot.manga", "2026-11-30 05", { status: "in_progress", progress: 91 }],
  ["ivy_k", "tlou.s2", "2026-06-01 21", { status: "completed", rating: 70, review: "Good, but stopping halfway through Part II makes it feel unfinished. Glad Canon shows exactly where it stops." }],

  ["dev.r", "tlou.comic", "2026-11-25 19", { status: "completed", rating: 80, review: "Short and worth it if you liked Riley in Left Behind. Read it between the two games." }],

  ["kenji", "solo.spirited", "2026-10-11 20", { status: "completed", rating: 100, review: "Every frame is a painting, and the quiet train ride is the best scene in it." }],
  ["nadia", "solo.hades", "2026-11-02 23", { status: "in_progress", progress: 9, platform: "Switch" }],
  ["nadia", "solo.hades", "2026-11-26 22", { status: "completed", rating: 90, platform: "Switch" }],
  ["dev.r", "tlou.game2013", "2024-02-11 20", { status: "completed", rating: 100 }],

  ["nadia", "sw.anh", "2026-03-01 20", { status: "completed", rating: 80 }],
  ["nadia", "sw.esb", "2026-03-08 20", { status: "completed", rating: 100 }],
  ["nadia", "sw.vader", "2026-11-29 12", { status: "in_progress", progress: 6 }],

  ["kenji", "sw.visions", "2026-10-01 21", { status: "completed", rating: 70 }],
  ["kenji", "aot.final", "2026-11-26 22", { status: "in_progress", progress: 4 }],
  ["kenji", "aot.final", "2026-11-28 23", { status: "in_progress", progress: 8, rating: 90 }],

  ["aiko.reads", "aot.manga", "2025-04-20 20", { status: "completed", rating: 90 }],
  ["aiko.reads", "aot.s1", "2025-06-02 20", { status: "completed", rating: 90 }],
  ["aiko.reads", "aot.s2", "2025-06-20 20", { status: "completed", rating: 80 }],
  ["aiko.reads", "tlou.comic", "2025-07-01 20", { status: "completed", rating: 80 }],

  ["leo_games", "tlou.game2013", "2024-01-05 20", { status: "completed", rating: 100, full: true, platform: "PS4" }],
  ["leo_games", "tlou.leftBehind", "2024-01-09 20", { status: "completed", rating: 90, platform: "PS4" }],
  ["leo_games", "tlou.part2", "2024-03-01 20", { status: "completed", rating: 90, full: true, platform: "PS4" }],
  ["leo_games", "tlou.part1", "2024-09-10 20", { status: "completed", rating: 90, platform: "PS5" }],

  ["priya", "sw.tpm", "2026-02-06 20", { status: "completed", rating: 60 }],
  ["priya", "sw.aotc", "2026-02-13 20", { status: "completed", rating: 50 }],
  ["priya", "sw.rots", "2026-02-20 20", { status: "completed", rating: 80 }],
  ["priya", "sw.anh", "2026-02-27 20", { status: "completed", rating: 90 }],
  ["priya", "sw.esb", "2026-03-06 20", { status: "completed", rating: 100 }],
];

/**
 * Standalone works: in the catalogue but in no franchise, like most of the v1 seed list.
 * Keys start with "solo." in DEMO_ACTIVITY and the lists below.
 */
const STANDALONE: SeedWork[] = [
  { key: "spirited", slug: "spirited-away", type: "movie", title: "Spirited Away", releaseDate: "2001-07-20", progressUnit: "none", totalUnits: null, synopsis: "Ten-year-old Chihiro wanders into a spirit world and works in a bathhouse to save her parents.", altTitles: [{ title: "千と千尋の神隠し", language: "ja" }, { title: "Sen to Chihiro no Kamikakushi", language: "ja-Latn" }] },
  { key: "hades", slug: "hades", type: "game", title: "Hades", releaseDate: "2020-09-17", progressUnit: "hour", totalUnits: 22, synopsis: "Zagreus, son of Hades, fights his way out of the Underworld again and again." },
  { key: "hailMary", slug: "project-hail-mary", type: "book", title: "Project Hail Mary", releaseDate: "2021-05-04", progressUnit: "page", totalUnits: 476, synopsis: "A science teacher wakes up alone on a spaceship with no memory of how he got there." },
];

/**
 * The demo user's history. On a database seeded before log dates existed, entries that have no
 * diary yet get one at these dates (their current status is kept); missing entries are created.
 */
const DEMO_ACTIVITY: [string, string, Act][] = [
  ["tlou.game2013", "2025-03-02 21", { status: "completed", progress: 15, rating: 100, platform: "PS4" }],
  ["tlou.leftBehind", "2025-03-09 21", { status: "completed", progress: 3, rating: 90, platform: "PS4" }],
  ["tlou.part2", "2025-06-21 22", { status: "completed", progress: 25, rating: 80, platform: "PS5" }],
  ["tlou.s1", "2026-02-20 21", { status: "completed", progress: 9, rating: 90 }],
  ["tlou.s2", "2026-05-25 21", { status: "in_progress", progress: 4 }],
  ["tlou.comic", "2026-07-01 12", { status: "planned" }],
  ["sw.tpm", "2026-06-05 20", { status: "completed", rating: 60 }],
  ["sw.aotc", "2026-06-12 20", { status: "completed", rating: 50 }],
  ["sw.rots", "2026-06-19 20", { status: "completed", rating: 80 }],
  ["sw.anh", "2026-07-04 20", { status: "completed", rating: 90 }],
  ["sw.esb", "2026-07-11 20", { status: "completed", rating: 100 }],
  ["sw.fallen", "2026-09-20 22", { status: "in_progress", progress: 8, platform: "PS5" }],
  ["sw.andor1", "2026-10-05 21", { status: "in_progress", progress: 4 }],
  ["aot.s1", "2026-01-20 21", { status: "completed", rating: 90 }],
  ["aot.s2", "2026-02-14 21", { status: "completed", rating: 80 }],
  ["aot.s3", "2026-04-02 21", { status: "completed", rating: 100 }],
  ["aot.manga", "2026-05-10 22", { status: "in_progress", progress: 91 }],
  ["aot.manga", "2026-11-28 23", { status: "in_progress", progress: 115, rating: 90 }],
];

const at = (stamp: string) => {
  const [day, hour] = stamp.split(" ");
  return { day: day!, time: new Date(`${day}T${(hour ?? "12").padStart(2, "0")}:00:00Z`) };
};

const database = await openDatabase();
if (database.hosted) {
  // The demo user is an editor whose password is in the README.
  console.error("DATABASE_URL is a hosted database: db:seed only adds sample data to a local one. Nothing was changed.");
  await database.close();
  process.exit(1);
}
await applySchema(database);
const { db } = database;

const workIds = new Map<string, string>();
const workInfo = new Map<string, { progressUnit: ProgressUnit; totalUnits: number | null }>();

/** Inserts or updates one work and its titles by slug, and remembers its ID under `key`. */
async function upsertWork(tx: Tx, w: SeedWork, key: string): Promise<string> {
  const values = {
    slug: w.slug,
    type: w.type,
    title: w.title,
    synopsis: w.synopsis ?? null,
    releaseDate: w.releaseDate,
    releaseDatePrecision: w.precision ?? "day",
    releaseYear: Number(w.releaseDate.slice(0, 4)),
    progressUnit: w.progressUnit,
    totalUnits: w.totalUnits,
  };
  const [row] = await tx
    .insert(works)
    .values(values)
    .onConflictDoUpdate({ target: works.slug, set: { ...values, updatedAt: new Date() } })
    .returning({ id: works.id });
  const workId = row!.id;
  workIds.set(key, workId);
  workInfo.set(workId, { progressUnit: w.progressUnit, totalUnits: w.totalUnits });
  // Search finds works by alternate and native titles too.
  await tx.delete(workTitles).where(eq(workTitles.workId, workId));
  await tx.insert(workTitles).values([
    { workId, title: w.title, language: "en", isPrimary: true },
    ...(w.altTitles ?? []).map((t) => ({ workId, title: t.title, language: t.language })),
  ]);
  return workId;
}

async function seedFranchise(tx: Tx, f: SeedFranchise, demoId: string) {
  const editorial = {
    name: f.name,
    description: f.description,
    tagline: f.tagline,
    createdBy: f.createdBy,
    highlights: f.highlights,
    contentNotes: f.contentNotes,
    adaptationMap: f.adaptationMap,
  };
  const [franchise] = await tx
    .insert(franchises)
    .values({ slug: f.slug, ...editorial })
    .onConflictDoUpdate({ target: franchises.slug, set: editorial })
    .returning({ id: franchises.id });
  const franchiseId = franchise!.id;

  const ids = new Map<string, string>();
  for (const [i, w] of f.works.entries()) {
    const workId = await upsertWork(tx, w, `${f.prefix}.${w.key}`);
    ids.set(w.key, workId);
    await tx.insert(franchiseWorks).values({ franchiseId, workId, position: i }).onConflictDoNothing();
  }

  for (const [from, kind, to] of f.relations) {
    await tx.insert(workRelations).values({ fromWorkId: ids.get(from)!, toWorkId: ids.get(to)!, kind }).onConflictDoNothing();
  }

  // Release order is generated by the worker from release dates.
  await enqueue(tx, { type: "franchise.works_changed", payload: { franchiseId } });

  const [existingChrono] = await tx
    .select({ id: viewingOrders.id })
    .from(viewingOrders)
    .where(and(eq(viewingOrders.franchiseId, franchiseId), eq(viewingOrders.slug, "chronological")))
    .limit(1);
  if (!existingChrono) {
    const orderId = await createOrder(tx, {
      franchiseId,
      kind: "chronological",
      title: "Chronological order",
      source: f.chronological.source,
      steps: f.chronological.steps.map((s) => ({
        workId: ids.get(s.key)!,
        note: s.note ?? null,
        noteSpoiler: s.noteSpoiler ?? false,
        placedBy: "seed",
      })),
    });
    if (f.chronological.status === "published") {
      await saveOrderRevision(tx, orderId, { status: "published" }, demoId, "Approved");
    }
  }
}

/** Writes one diary entry the way the API does: entry upsert, log event, rating event. */
async function logActivity(tx: Tx, userId: string, workKey: string, stamp: string, act: Act, opts: { keepEntry?: boolean } = {}) {
  const workId = workIds.get(workKey);
  if (!workId) throw new Error(`Unknown work ${workKey}`);
  const info = workInfo.get(workId)!;
  const { day, time } = at(stamp);
  const [existing] = await tx
    .select()
    .from(userEntries)
    .where(and(eq(userEntries.userId, userId), eq(userEntries.workId, workId)))
    .limit(1);

  let saved = existing;
  if (!opts.keepEntry || !existing) {
    const { status, progress } = normalizeEntry(info, {
      status: act.status,
      progress: info.progressUnit === "none" ? undefined : act.progress,
    });
    const changes = {
      status,
      ...(progress !== undefined && { progress }),
      ...(act.rating !== undefined && { rating: act.rating }),
      ...(act.platform !== undefined && { platform: act.platform }),
      fullCompletion: status === "completed" && (act.full ?? false),
      updatedAt: time,
    };
    [saved] = existing
      ? await tx.update(userEntries).set(changes).where(eq(userEntries.id, existing.id)).returning()
      : await tx.insert(userEntries).values({ userId, workId, ...changes, createdAt: time }).returning();
    const oldRating = existing?.rating ?? null;
    if (act.rating !== undefined && act.rating !== oldRating) {
      await enqueue(tx, { type: "entry.rating_changed", payload: { workId, oldRating, newRating: act.rating } });
    }
  }

  await tx.insert(logEvents).values({
    entryId: saved!.id,
    userId,
    workId,
    loggedOn: day,
    rating: act.rating ?? (opts.keepEntry ? saved!.rating : null),
    review: act.review ?? null,
    containsSpoilers: act.spoilers ?? false,
    isRewatch: act.rewatch ?? false,
    progressDelta: opts.keepEntry ? saved!.progress : saved!.progress - (existing?.progress ?? 0),
    status: saved!.status,
    progress: saved!.progress,
    platform: saved!.platform,
    shared: true,
    createdAt: time,
  });
  return saved!;
}

const DEMO_EMAIL = "demo@example.com";
const DEMO_PASSWORD = "canon-demo";

await db.transaction(async (tx) => {
  const [demo] = await tx
    .insert(users)
    .values({
      username: "demo",
      displayName: "Demo User",
      role: "editor",
      bio: "Games that become shows, shows that become games. Catching up on Attack on Titan.",
      createdAt: new Date("2022-03-01T12:00:00Z"),
    })
    .onConflictDoUpdate({ target: users.username, set: { role: "editor" } })
    .returning();
  const demoId = demo!.id;
  if (!demo!.bio) {
    await tx
      .update(users)
      .set({ bio: "Games that become shows, shows that become games. Catching up on Attack on Titan.", createdAt: new Date("2022-03-01T12:00:00Z") })
      .where(eq(users.id, demoId));
  }

  // Local sign-in as the demo user (development only): demo@example.com / canon-demo
  if (process.env.NODE_ENV !== "production") {
    await tx
      .update(users)
      .set({ email: DEMO_EMAIL, emailVerified: true, displayUsername: "demo" })
      .where(and(eq(users.id, demoId), isNull(users.email)));
    const [credential] = await tx
      .select({ id: authAccounts.id })
      .from(authAccounts)
      .where(and(eq(authAccounts.userId, demoId), eq(authAccounts.providerId, "credential")))
      .limit(1);
    if (!credential) {
      await tx
        .insert(authAccounts)
        .values({ userId: demoId, accountId: demoId, providerId: "credential", password: await hashPassword(DEMO_PASSWORD) });
    }
  }

  for (const f of FRANCHISES) await seedFranchise(tx, f, demoId);
  for (const w of STANDALONE) await upsertWork(tx, w, `solo.${w.key}`);

  // Demo history: only for works with no diary yet, so re-running never duplicates anything.
  const demoWorkIds = [...new Set(DEMO_ACTIVITY.map(([k]) => workIds.get(k)!))];
  const withDiary = new Set(
    (
      await tx
        .select({ workId: logEvents.workId })
        .from(logEvents)
        .where(and(eq(logEvents.userId, demoId), inArray(logEvents.workId, demoWorkIds)))
    ).map((r) => r.workId),
  );
  for (const [key, stamp, act] of DEMO_ACTIVITY) {
    const workId = workIds.get(key)!;
    if (withDiary.has(workId)) continue;
    const [entry] = await tx
      .select()
      .from(userEntries)
      .where(and(eq(userEntries.userId, demoId), eq(userEntries.workId, workId)))
      .limit(1);
    // An entry from an older seed keeps its status; it just gets its diary line.
    const isFirstForWork = DEMO_ACTIVITY.find(([k]) => k === key)?.[1] === stamp;
    await logActivity(tx, demoId, key, stamp, act, { keepEntry: Boolean(entry) && isFirstForWork });
  }
  for (const f of FRANCHISES) {
    const [fr] = await tx.select({ id: franchises.id }).from(franchises).where(eq(franchises.slug, f.slug)).limit(1);
    await tx.insert(franchiseFollows).values({ userId: demoId, franchiseId: fr!.id }).onConflictDoNothing();
  }
  const favs = await tx.select().from(userFavourites).where(eq(userFavourites.userId, demoId)).limit(1);
  if (!favs.length) {
    await tx.insert(userFavourites).values(
      ["tlou.game2013", "aot.manga", "sw.esb", "tlou.s1"].map((k, position) => ({ userId: demoId, position, workId: workIds.get(k)! })),
    );
  }

  // Sample people and their activity: only the first time.
  const [already] = await tx.select({ id: users.id }).from(users).where(eq(users.username, "mara_reads")).limit(1);
  if (!already) {
    const ids = new Map<string, string>();
    for (const [i, p] of PEOPLE.entries()) {
      const [u] = await tx
        .insert(users)
        .values({
          username: p.username,
          displayName: p.displayName,
          avatarColor: p.color,
          bio: p.bio,
          createdAt: new Date(Date.UTC(2022 + (i % 4), i % 12, 1)),
        })
        .returning({ id: users.id });
      ids.set(p.username, u!.id);
    }
    for (const name of DEMO_FOLLOWS) await tx.insert(follows).values({ followerId: demoId, followeeId: ids.get(name)! });
    for (const name of FOLLOW_DEMO) await tx.insert(follows).values({ followerId: ids.get(name)!, followeeId: demoId });
    await tx.insert(follows).values([
      { followerId: ids.get("tomas.plays")!, followeeId: ids.get("mara_reads")! },
      { followerId: ids.get("ivy_k")!, followeeId: ids.get("kenji")! },
      { followerId: ids.get("kenji")!, followeeId: ids.get("ivy_k")! },
    ]);

    const reviewIds = new Map<string, string>();
    for (const [name, key, stamp, act] of ACTIVITY) {
      await logActivity(tx, ids.get(name)!, key, stamp, act);
      if (act.review) {
        const [ev] = await tx
          .select({ id: logEvents.id })
          .from(logEvents)
          .where(and(eq(logEvents.userId, ids.get(name)!), eq(logEvents.workId, workIds.get(key)!), eq(logEvents.review, act.review)))
          .limit(1);
        reviewIds.set(`${name}:${key}`, ev!.id);
      }
    }

    const maraReview = reviewIds.get("mara_reads:tlou.s1")!;
    const tomasReview = reviewIds.get("tomas.plays:tlou.part2")!;
    for (const name of ["tomas.plays", "ivy_k", "kenji", "nadia"]) {
      await tx.insert(logLikes).values({ logEventId: maraReview, userId: ids.get(name)! });
    }
    for (const name of ["mara_reads", "dev.r"]) await tx.insert(logLikes).values({ logEventId: tomasReview, userId: ids.get(name)! });
    await tx.insert(logComments).values([
      { logEventId: maraReview, userId: ids.get("tomas.plays")!, body: "Episode 3 is perfect television.", createdAt: new Date("2026-11-30T12:00:00Z") },
      { logEventId: maraReview, userId: ids.get("ivy_k")!, body: "Agreed. Bill and Frank deserve their own show.", createdAt: new Date("2026-11-30T13:00:00Z") },
      { logEventId: tomasReview, userId: ids.get("mara_reads")!, body: "Left Behind first is such good advice.", createdAt: new Date("2026-11-30T09:00:00Z") },
    ]);

    const [list] = await tx
      .insert(lists)
      .values({
        userId: ids.get("dev.r")!,
        title: "Games that became great TV",
        description: "Games and the shows based on them.",
        createdAt: new Date("2026-11-30T09:30:00Z"),
      })
      .returning({ id: lists.id });
    await tx.insert(listItems).values(
      ["tlou.game2013", "tlou.s1", "tlou.part2", "tlou.s2"].map((k, position) => ({ listId: list!.id, workId: workIds.get(k)!, position })),
    );

    const [solo] = await tx
      .insert(lists)
      .values({
        userId: ids.get("kenji")!,
        title: "No franchise needed",
        description: "One story each, told once.",
        createdAt: new Date("2026-11-29T18:00:00Z"),
      })
      .returning({ id: lists.id });
    await tx.insert(listItems).values(
      ["solo.spirited", "solo.hades", "solo.hailMary"].map((k, position) => ({ listId: solo!.id, workId: workIds.get(k)!, position })),
    );
  }
});

// Build release orders and rating aggregates now so the first page load shows them.
while ((await processOutbox(db)) > 0) {
  // drain
}
console.log("Seeded: The Last of Us, Star Wars, Attack on Titan, three standalone works, and sample people.");
if (process.env.NODE_ENV !== "production") console.log(`Sign in as the demo user: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
await database.close();
