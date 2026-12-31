/**
 * anchapin/manamind#86: inputs for manamind's exported `ForgePointerNet`
 * (`forge_pointer.onnx`), built from a Forge-bridge view such as
 * Planar Nexus `playerView`.
 *
 * A line-for-line port of `card_features`, `global_features`, and
 * `name_bucket` in manamind `src/manamind/models/forge_pointer.py`, and of
 * `pack` in `src/manamind/models/forge_pointer_onnx.py`. The parity fixtures
 * (`__tests__/fixtures/forge_pointer_v3_pack.json`, `..._v4_pack.json` and
 * `..._v5_pack.json`)
 * are that `pack` run on manamind's own test decisions (manamind #44 adds
 * the `hist` input; feat1 schema v4 adds keywords, damage and counters per
 * card and the deciding seat's unspent mana pool; schema v5 adds per-card
 * combat assignments).
 */
import type { OpponentHistorySummary } from "@/ai/simulation/player-history";
import type { PlayerView, ViewCard } from "@/ai/simulation/player-view";

/** Current encoder schema (v4 keywords/damage/counters plus v5 combat
 * assignments). */
export const FORGE_POINTER_SCHEMA_VERSION = 5;
export const NAME_BUCKETS = 4096;
export const DECK_BUCKETS = 256;
export const TYPE_WORDS = [
  "land",
  "creature",
  "instant",
  "sorcery",
  "enchantment",
  "artifact",
  "planeswalker",
  "basic",
  "legendary",
  "aura",
] as const;
export const PIPS = ["W", "U", "B", "R", "G", "C", "X"] as const;
export const PHASES = [
  "UNTAP",
  "UPKEEP",
  "DRAW",
  "MAIN1",
  "COMBAT_BEGIN",
  "COMBAT_DECLARE_ATTACKERS",
  "COMBAT_DECLARE_BLOCKERS",
  "COMBAT_FIRST_STRIKE_DAMAGE",
  "COMBAT_DAMAGE",
  "COMBAT_END",
  "MAIN2",
  "END_OF_TURN",
  "CLEANUP",
] as const;
export const DECISION_TYPES = ["priority", "attack", "block"] as const;
/** Combat-relevant keyword flags (feat1 schema v4), read off the bridge's
 * "kw" string. A card keyword matches by whole word, so "Flying" hits
 * `flying`; parameterized entries only hit their exact base word. */
export const KEYWORDS = [
  "flying",
  "deathtouch",
  "defender",
  "haste",
  "hexproof",
  "indestructible",
  "lifelink",
  "menace",
  "reach",
  "trample",
  "vigilance",
  "first strike",
  "double strike",
  "ward",
  "protection",
] as const;
/** Per-card width at schema v3 (before feat1's keyword and counter slots). */
export const CARD_FEATURES_V3 = TYPE_WORDS.length + 5 + PIPS.length + 1;
/** Per-card width at schema v4 (feat1: keyword, damage and counter slots). */
export const CARD_FEATURES_V4 = CARD_FEATURES_V3 + KEYWORDS.length + 3;
/** Per-card width at schema v5 (combat: attacking, blocking, blocker
 * count). */
export const CARD_FEATURES_V5 = CARD_FEATURES_V4 + 3;
/** Per-card width at the current schema: v5 plus the net-body slots
 * (effective power/toughness and the persistent-counter slot). */
export const CARD_FEATURES_V6 = CARD_FEATURES_V5 + 3;
/** Per-card width at schema v5. */
export const CARD_FEATURES = CARD_FEATURES_V5;
/** Global width at schema v3. */
export const GLOBAL_FEATURES_V3 =
  10 + PHASES.length + 1 + DECISION_TYPES.length;
/** Global width at the current schema: v3 plus the 6-slot unspent mana pool. */
export const GLOBAL_FEATURES = GLOBAL_FEATURES_V3 + 6;
/** Turn buckets in the history summary (manamind #44). */
export const HISTORY_TURN_BUCKETS = 4;
/** Width of the packed `hist` input (manamind #44 schema v3). */
export const HISTORY_FEATURES = HISTORY_TURN_BUCKETS * 7 + 1 + 7 + 3;

/** Graph input names, in manamind `INPUT_NAMES` order. */
export const FORGE_POINTER_INPUTS = [
  "hand_x",
  "hand_id",
  "hand_m",
  "bf_x",
  "bf_id",
  "bf_m",
  "obf_x",
  "obf_id",
  "obf_m",
  "gy_id",
  "gy_m",
  "ogy_id",
  "ogy_m",
  "glob",
  "hist",
  "pri_x",
  "pri_id",
  "pri_flags",
  "att_x",
  "att_id",
  "blk_x",
  "blk_id",
  "batt_x",
  "batt_id",
  "own_deck",
  "opp_deck",
] as const;
export type ForgePointerInputName = (typeof FORGE_POINTER_INPUTS)[number];

/** A card dict as the bridge sends it; every field may be missing. */
export type BridgeCard = Partial<ViewCard> & {
  /** First few keywords as the bridge emits them ("kw"), schema v4. */
  kw?: string | string[];
  /** Marked damage, schema v4. */
  dmg?: number;
  /** +1/+1 counter count, schema v4. */
  p1p1?: number;
  /** -1/-1 counter count, schema v4. */
  m1m1?: number;
  /** Whether the card is attacking this combat, schema v5. */
  atk?: boolean;
  /** Whether the card is blocking this combat, schema v5. */
  blk?: boolean;
  /** How many attackers the card is blocking, schema v5. */
  blockcnt?: number;
  /** Quest and other persistent counter count, schema v6; the bridge
   * does not emit it yet. */
  cnt?: number;
};

/** A priority option: the card plus whether it is a land play or a spell. */
export interface PriorityOption {
  card?: BridgeCard;
  land?: boolean;
  spell?: boolean;
  text?: string;
}

/** One decision: a seat's view plus what it is being asked. */
export type ForgeDecision = Partial<
  Omit<PlayerView, "hand" | "battlefield" | "opp_battlefield">
> & {
  hand?: BridgeCard[];
  battlefield?: BridgeCard[];
  opp_battlefield?: BridgeCard[];
  t?: string;
  /** Priority: `PriorityOption[]`; attack: the eligible creatures. */
  options?: Array<PriorityOption | BridgeCard>;
  blockers?: BridgeCard[];
  attackers?: BridgeCard[];
  /** The deciding seat's deck name (manamind #96 deck identity). */
  deck?: string;
  /** The other seat's deck name. */
  opp_deck?: string;
  /** The deciding seat's unspent mana pool, [W, U, B, R, G, C] (feat1 v4). */
  mana?: number[];
  /**
   * The deciding seat's fixed-shape opponent-history summary (manamind #44,
   * schema v3). Absent on every decision recorded before v3; the packed
   * `hist` input is all zeros then, so old data trains unchanged.
   */
  opp_history?: OpponentHistorySummary;
};

/** One graph input: float32 or int64 values with their shape. */
export type PackedInput =
  | { type: "float32"; data: Float32Array; dims: number[] }
  | { type: "int64"; data: BigInt64Array; dims: number[] };

export type PackedInputs = Record<ForgePointerInputName, PackedInput>;

let crcTable: Uint32Array | null = null;

function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c;
    }
  }
  let crc = 0xffffffff;
  for (const b of bytes) crc = crcTable[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const utf8 = new TextEncoder();

/** `zlib.crc32(name.lower().encode("utf-8")) % NAME_BUCKETS`. */
export function nameBucket(name: string): number {
  return crc32(utf8.encode(name.toLowerCase())) % NAME_BUCKETS;
}

/**
 * Deck-identity bucket (manamind #96): 0 when the name is missing, else
 * `1 + crc32(lower-cased name) % 255`, mirroring manamind `deck_bucket`.
 * The 0 row is the unknown deck, so a real name can never alias it.
 */
export function deckBucket(name: string): number {
  const lower = String(name ?? "").toLowerCase();
  return lower ? 1 + (crc32(utf8.encode(lower)) % 255) : 0;
}

const COST_SYMBOL = /\{([^}]*)\}/g;

/** Numeric features for one card dict (manamind `card_features`).
 *
 * Schema v3 is the pre-feat1 layout; v4 appends the 15 keyword flags and
 * the damage / +1/+1 / -1/-1 counter slots; v5 appends the combat-assignment
 * slots (attacking, blocking, blocker count, saturating at 5). Cards
 * recorded before a schema lack that schema's keys, so they encode as zeros
 * and train unchanged.
 */
export function cardFeatures(
  card: BridgeCard,
  schemaVersion: number,
): number[] {
  const typeLine = String(card.type ?? "").toLowerCase();
  const feats: number[] = TYPE_WORDS.map((w) => (typeLine.includes(w) ? 1 : 0));
  feats.push(
    Math.min(Number(card.cmc ?? 0), 15) / 10,
    Number(card.power ?? 0) / 10,
    Number(card.toughness ?? 0) / 10,
    card.tapped ? 1 : 0,
    card.sick ? 1 : 0,
  );
  const pips: Record<string, number> = {};
  for (const p of PIPS) pips[p] = 0;
  let generic = 0;
  for (const m of String(card.cost ?? "").matchAll(COST_SYMBOL)) {
    const sym = m[1];
    if (/^\d+$/.test(sym)) {
      generic += Number(sym);
      continue;
    }
    for (const ch of sym.split("/")) if (Object.hasOwn(pips, ch)) pips[ch] += 1;
  }
  for (const p of PIPS) feats.push(pips[p] / 5);
  feats.push(generic / 10);
  if (schemaVersion < 4) return feats;
  const kws = card.kw ?? "";
  const kwset = (Array.isArray(kws) ? kws.map(String) : String(kws).split(","))
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length > 0);
  for (const w of KEYWORDS)
    feats.push(
      kwset.some(
        (k) => k === w || w.startsWith(`${k} `) || w.startsWith(`${k}:`),
      )
        ? 1
        : 0,
    );
  feats.push(
    Math.min(Number(card.dmg ?? 0), 10) / 10,
    Math.min(Number(card.p1p1 ?? 0), 5) / 5,
    Math.min(Number(card.m1m1 ?? 0), 5) / 5,
  );
  if (schemaVersion < 5) return feats;
  feats.push(
    card.atk ? 1 : 0,
    card.blk ? 1 : 0,
    Math.min(Number(card.blockcnt ?? 0), 5) / 5,
  );
  if (schemaVersion < 6) return feats;
  // Schema v6 (net body): effective power/toughness, printed stats plus
  // the raw +-1/+1 counter delta (not the capped v4 slots), and one slot
  // for quest and other persistent counters ("cnt"; the bridge does not
  // emit it yet, so it packs 0 until it does). Decisions recorded before
  // v6 lack the counter keys, so the delta is 0 and the net body reduces
  // to the printed stats.
  const delta = Number(card.p1p1 ?? 0) - Number(card.m1m1 ?? 0);
  feats.push(
    Math.min(Math.max(Number(card.power ?? 0) + delta, 0), 15) / 10,
    Math.min(Math.max(Number(card.toughness ?? 0) + delta, 0), 15) / 10,
    Math.min(Number(card.cnt ?? 0), 5) / 5,
  );
  return feats;
}

/**
 * Flatten a decision's optional opponent-history summary (manamind #44,
 * schema v3), a line-for-line port of manamind `opp_history_features`.
 *
 * Reads the `OpponentHistorySummary` the tracker emits: `HISTORY_TURN_BUCKETS`
 * turn buckets (oldest first), then the totals' observation count, the
 * opponent mana pool and the live combat counts. Counts and mana scale by 10,
 * hand size averages by 7 (the bucket's sum over its samples), samples by 16,
 * observations by 200 and the graveyard by 20. A decision with no
 * `opp_history` (every decision recorded before schema v3) flattens to all
 * zeros, so old data trains unchanged.
 */
export function historyFeatures(d: ForgeDecision): number[] {
  const hist = d.opp_history;
  const feats: number[] = [];
  const buckets = (hist?.buckets ?? []).slice(0, HISTORY_TURN_BUCKETS);
  while (buckets.length < HISTORY_TURN_BUCKETS) buckets.push({} as never);
  for (const bucket of buckets) {
    const samples = Math.max(Number(bucket?.handSizeSamples ?? 0), 1);
    feats.push(
      Number(bucket?.landsPlayed ?? 0) / 10,
      Number(bucket?.creaturesPlayed ?? 0) / 10,
      Number(bucket?.otherPermanentsPlayed ?? 0) / 10,
      Number(bucket?.creaturesToGraveyard ?? 0) / 10,
      Number(bucket?.otherToGraveyard ?? 0) / 10,
      Number(bucket?.handSizeSum ?? 0) / samples / 7,
      Number(bucket?.handSizeSamples ?? 0) / 16,
    );
  }
  feats.push(Number(hist?.totals?.observations ?? 0) / 200);
  feats.push(
    ...(["W", "U", "B", "R", "G", "C", "other"] as const).map(
      (c) => Number(hist?.oppManaPool?.[c] ?? 0) / 10,
    ),
  );
  feats.push(
    Number(hist?.oppAttackersThisCombat ?? 0) / 10,
    Number(hist?.oppBlockersThisCombat ?? 0) / 10,
    Number(hist?.oppGraveyardSize ?? 0) / 20,
  );
  return feats;
}

/** Scalar game features (manamind `global_features`). Schema v4 inserts the
 * deciding seat's unspent mana pool (six ints, capped at 20, scaled by 10)
 * after the ten base scalars; decisions recorded before v4 lack the key, so
 * they encode as zeros. */
export function globalFeatures(
  d: ForgeDecision,
  schemaVersion: number,
): number[] {
  const life = d.life ?? [20, 20];
  const lib = d.library ?? [0, 0];
  const feats = [
    life[0] / 20,
    life[1] / 20,
    Math.min(d.turn ?? 0, 40) / 20,
    d.active ? 1 : 0,
    (d.hand ?? []).length / 7,
    (d.opp_hand_size ?? 0) / 7,
    lib[0] / 60,
    lib[1] / 60,
    (d.graveyard ?? []).length / 20,
    (d.opp_graveyard ?? []).length / 20,
  ];
  if (schemaVersion >= 4) {
    const mana = [...(d.mana ?? [])].slice(0, 6);
    while (mana.length < 6) mana.push(0);
    for (const v of mana) feats.push(Math.min(Number(v), 20) / 10);
  }
  const phase = String(d.phase ?? "");
  const known = (PHASES as readonly string[]).includes(phase);
  for (const p of PHASES) feats.push(phase === p ? 1 : 0);
  feats.push(known ? 0 : 1);
  for (const t of DECISION_TYPES) feats.push(d.t === t ? 1 : 0);
  return feats;
}

function f32(values: number[], dims: number[]): PackedInput {
  return { type: "float32", data: Float32Array.from(values), dims };
}

function i64(values: number[], dims: number[]): PackedInput {
  return {
    type: "int64",
    data: BigInt64Array.from(values.map((v) => BigInt(v))),
    dims,
  };
}

/** Features, name buckets, and mask; one zero row when empty. */
function cards(
  list: BridgeCard[],
  schemaVersion: number,
): [PackedInput, PackedInput, PackedInput] {
  const width =
    schemaVersion >= 6
      ? CARD_FEATURES_V6
      : schemaVersion >= 5
        ? CARD_FEATURES_V5
        : schemaVersion >= 4
          ? CARD_FEATURES_V4
          : CARD_FEATURES_V3;
  if (list.length === 0) {
    return [
      f32(new Array(width).fill(0), [1, width]),
      i64([0], [1]),
      f32([0], [1]),
    ];
  }
  return [
    f32(
      list.flatMap((c) => cardFeatures(c, schemaVersion)),
      [list.length, width],
    ),
    i64(
      list.map((c) => nameBucket(String(c.name ?? ""))),
      [list.length],
    ),
    f32(new Array(list.length).fill(1), [list.length]),
  ];
}

function names(list: string[]): [PackedInput, PackedInput] {
  if (list.length === 0) return [i64([0], [1]), f32([0], [1])];
  return [
    i64(
      list.map((n) => nameBucket(String(n))),
      [list.length],
    ),
    f32(new Array(list.length).fill(1), [list.length]),
  ];
}

/** Graph inputs for one decision (manamind `forge_pointer_onnx.pack`).
 *
 * The schema version defaults to 3 so every existing caller keeps packing
 * the deployed champion's layout; pass 4 for feat1 checkpoints, 5 for the
 * combat-assignment checkpoints.
 */
export function packDecision(
  d: ForgeDecision,
  schemaVersion = 3,
): PackedInputs {
  const out = {} as PackedInputs;
  const zones: Array<["hand" | "bf" | "obf", BridgeCard[] | undefined]> = [
    ["hand", d.hand],
    ["bf", d.battlefield],
    ["obf", d.opp_battlefield],
  ];
  for (const [zone, list] of zones) {
    [out[`${zone}_x`], out[`${zone}_id`], out[`${zone}_m`]] = cards(
      list ?? [],
      schemaVersion,
    );
  }
  [out.gy_id, out.gy_m] = names(d.graveyard ?? []);
  [out.ogy_id, out.ogy_m] = names(d.opp_graveyard ?? []);
  const glob = globalFeatures(d, schemaVersion);
  out.glob = f32(glob, [glob.length]);
  const hist = historyFeatures(d);
  out.hist = f32(hist, [HISTORY_FEATURES]);

  const options =
    d.t === "priority" ? ((d.options ?? []) as PriorityOption[]) : [];
  [out.pri_x, out.pri_id] = cards(
    options.map((o) => o.card ?? {}),
    schemaVersion,
  );
  const flags = options.flatMap((o) => [o.land ? 1 : 0, o.spell ? 1 : 0]);
  out.pri_flags = f32(flags.length ? flags : [0, 0], [
    Math.max(options.length, 1),
    2,
  ]);
  const attackers = d.t === "attack" ? ((d.options ?? []) as BridgeCard[]) : [];
  [out.att_x, out.att_id] = cards(attackers, schemaVersion);
  const block = d.t === "block";
  [out.blk_x, out.blk_id] = cards(
    block ? (d.blockers ?? []) : [],
    schemaVersion,
  );
  [out.batt_x, out.batt_id] = cards(
    block ? (d.attackers ?? []) : [],
    schemaVersion,
  );
  out.own_deck = i64([deckBucket(String(d.deck ?? ""))], [1]);
  out.opp_deck = i64([deckBucket(String(d.opp_deck ?? ""))], [1]);
  return out;
}
