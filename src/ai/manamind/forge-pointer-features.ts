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
/** Per-card width at the current schema: v4 plus the combat-assignment
 * slots (attacking, blocking, blocker count). */
export const CARD_FEATURES = CARD_FEATURES_V4 + 3;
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
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 8;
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
  return feats;
}
