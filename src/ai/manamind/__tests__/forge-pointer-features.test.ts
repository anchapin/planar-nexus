/**
 * anchapin/manamind#86: the Forge-pointer input builder matches manamind's
 * `forge_pointer_onnx.pack` exactly. The v2 fixture is that `pack` (schema
 * v2) run on manamind's own test decisions, plus an empty decision and one
 * with an unknown phase, a hybrid cost, and a non-ASCII card name; the
 * priority case carries deck identity (deck "red" / opp_deck "green",
 * manamind #96). The v3 fixture (manamind #44) is the schema v3 pack on a
 * priority decision carrying an `OpponentHistorySummary`; decisions without
 * history pack unchanged, so the v2 cases still match input for input. The
 * v4 fixture is the schema v4 pack on the same history decision (feat1:
 * keywords, damage/counters per card, and the deciding seat's mana pool).
 * The v5 fixture is the schema v5 pack on a minimal combat decision whose
 * battlefield and option cards carry atk/blk/blockcnt; at schema 4 the
 * same decision packs without the three slots.
 */
import v2fixture from "./fixtures/forge_pointer_v2_pack.json";
import v3fixture from "./fixtures/forge_pointer_v3_pack.json";
import v4fixture from "./fixtures/forge_pointer_v4_pack.json";
import v5fixture from "./fixtures/forge_pointer_v5_pack.json";
import {
  CARD_FEATURES,
  CARD_FEATURES_V3,
  CARD_FEATURES_V4,
  CARD_FEATURES_V5,
  CARD_FEATURES_V6,
  deckBucket,
  FORGE_POINTER_INPUTS,
  FORGE_POINTER_SCHEMA_VERSION,
  GLOBAL_FEATURES,
  GLOBAL_FEATURES_V3,
  nameBucket,
  HISTORY_FEATURES,
  historyFeatures,
  packDecision,
  type ForgeDecision,
  type ForgePointerInputName,
  type PackedInput,
} from "../forge-pointer-features";
import { playerView } from "@/ai/simulation/player-view";
import {
  TrainingSession,
  trainingDeck,
} from "@/ai/simulation/training-session";

type FixtureCase = {
  name: string;
  decision: ForgeDecision;
  inputs: Record<string, { dims: number[]; data: number[] }>;
};

function expectParity(
  packed: Record<ForgePointerInputName, PackedInput>,
  want: FixtureCase["inputs"],
  names: readonly string[],
) {
  for (const name of names) {
    const got = packed[name as ForgePointerInputName];
    const expected = want[name];
    expect([name, got.dims]).toEqual([name, expected.dims]);
    const values = Array.from(got.data, Number);
    expect(values).toHaveLength(expected.data.length);
    values.forEach((v, i) => expect(v).toBeCloseTo(expected.data[i], 6));
  }
}

describe("forge pointer features", () => {
  it("uses manamind's schema version and input order", () => {
    expect(v5fixture.schema_version).toBe(FORGE_POINTER_SCHEMA_VERSION);
    expect(v4fixture.input_names).toEqual([...FORGE_POINTER_INPUTS]);
    expect(v3fixture.schema_version).toBe(3);
    expect(v3fixture.input_names).toEqual([...FORGE_POINTER_INPUTS]);
  });

  it("hashes card names into the same buckets", () => {
    for (const [name, bucket] of Object.entries(v3fixture.name_buckets)) {
      expect(nameBucket(name)).toBe(bucket);
    }
  });

  it("hashes deck names into the same buckets", () => {
    for (const [name, bucket] of Object.entries(v3fixture.deck_buckets)) {
      expect(deckBucket(name)).toBe(bucket);
    }
  });

  it.each(v2fixture.cases.map((c) => [c.name, c] as const))(
    "packs the %s decision exactly like manamind",
    (_name, c) => {
      const packed = packDecision(c.decision as ForgeDecision, 3);
      // The v2 fixture predates the hist input (manamind #44): compare
      // every input it carries, all of which pack unchanged at schema v3.
      expectParity(packed, c.inputs, Object.keys(c.inputs));
    },
  );

  it("packs the history decision exactly like manamind", () => {
    const c = v3fixture.cases[0];
    const packed = packDecision(c.decision as unknown as ForgeDecision, 3);
    expectParity(packed, c.inputs, FORGE_POINTER_INPUTS);
  });

  it("packs the history decision at v4 exactly like manamind", () => {
    const c = v4fixture.cases[0];
    const packed = packDecision(c.decision as unknown as ForgeDecision, 4);
    expectParity(packed, c.inputs, FORGE_POINTER_INPUTS);
  });

  it.each(v5fixture.cases.map((c) => [c.name, c] as const))(
    "packs the v5 %s case exactly like manamind",
    (_name, c) => {
      const packed = packDecision(c.decision as unknown as ForgeDecision, 5);
      expectParity(packed, c.inputs, FORGE_POINTER_INPUTS);
    },
  );

  it("encodes v5 combat assignments on the combat case's cards", () => {
    const combat = v5fixture.cases.find((c) => c.name === "combat");
    expect(combat).toBeDefined();
    const packed = packDecision(
      combat!.decision as unknown as ForgeDecision,
      5,
    );
    // Card 0 is an attacker, card 1 blocks two attackers (2/5 scaled), and
    // the priority option card blocks one (1/5 scaled); schema v4 packs the
    // same decision with the three slots absent.
    const bf = Array.from(packed.bf_x.data, Number);
    expect(bf.slice(41, 44)).toEqual([1, 0, 0]);
    expect(bf.slice(85, 88)[0]).toBe(0);
    expect(bf.slice(85, 88)[1]).toBe(1);
    expect(bf.slice(85, 88)[2]).toBeCloseTo(0.4, 6);
    const pri = Array.from(packed.pri_x.data, Number);
    expect(pri.slice(41, 44)[0]).toBe(0);
    expect(pri.slice(41, 44)[1]).toBe(1);
    expect(pri.slice(41, 44)[2]).toBeCloseTo(0.2, 6);
    const legacy = packDecision(
      combat!.decision as unknown as ForgeDecision,
      4,
    );
    expect(legacy.bf_x.dims).toEqual([2, CARD_FEATURES_V4]);
  });

  it("encodes v6 net-body slots after combat", () => {
    // Mossborn Hydra: 0/0 printed body with three +1/+1 counters encodes
    // the 3/3 effective body the v3 layout could not see.
    const hydra = {
      t: "priority",
      options: [
        {
          card: {
            name: "Mossborn Hydra",
            type: "Creature",
            power: 0,
            toughness: 0,
            p1p1: 3,
          },
        },
      ],
    } as unknown as ForgeDecision;
    const packed = packDecision(hydra, 6);
    const pri = Array.from(packed.pri_x.data, Number);
    // Net power/toughness sit at offsets 44-46 after combat, then the
    // persistent-counter slot (cnt; the bridge does not emit it yet).
    expect(packed.pri_x.dims).toEqual([1, CARD_FEATURES_V6]);
    expect(pri[44]).toBeCloseTo(0.3, 6);
    expect(pri[45]).toBeCloseTo(0.3, 6);
    expect(pri[46]).toBe(0);
    // The raw counter delta drives the net body, not the capped v4
    // slots; -1/-1 counters clamp the net body at zero.
    const boosted = packDecision(
      {
        t: "priority",
        options: [
          {
            card: {
              name: "Big",
              type: "Creature",
              power: 2,
              toughness: 2,
              p1p1: 9,
            },
          },
        ],
      } as unknown as ForgeDecision,
      6,
    );
    const boostedSlots = Array.from(boosted.pri_x.data, Number).slice(44, 47);
    expect(boostedSlots[0]).toBeCloseTo(1.1, 6);
    expect(boostedSlots[1]).toBeCloseTo(1.1, 6);
    expect(boostedSlots[2]).toBe(0);
    const shrunk = packDecision(
      {
        t: "priority",
        options: [
          {
            card: {
              name: "Sad",
              type: "Creature",
              power: 1,
              toughness: 3,
              m1m1: 5,
            },
          },
        ],
      } as unknown as ForgeDecision,
      6,
    );
    const shrunkSlots = Array.from(shrunk.pri_x.data, Number).slice(44, 47);
    expect(shrunkSlots).toEqual([0, 0, 0]);
    // Schema 5 packs the same decisions without the net-body slots.
    const v5 = packDecision(hydra, 5);
    expect(v5.pri_x.dims).toEqual([1, CARD_FEATURES_V5]);
  });

  it("flattens a missing history to zeros at the v3 width", () => {
    const packed = packDecision({ t: "priority", options: [] });
    expect(packed.hist.dims).toEqual([HISTORY_FEATURES]);
    expect(Array.from(packed.hist.data, Number)).toEqual(
      new Array(HISTORY_FEATURES).fill(0),
    );
  });

  it("packs history the way the fixture's summary reads", () => {
    const summary = v3fixture.cases[0].decision.opp_history;
    expect(summary).toBeDefined();
    const feats = historyFeatures({ opp_history: summary });
    expect(feats).toHaveLength(HISTORY_FEATURES);
    // Bucket 0: 2 lands /10, 1 creature /10, 1 to graveyard /10, hand 9
    // over 2 samples /7, 2 samples /16.
    expect(feats.slice(0, 7)).toEqual([0.2, 0.1, 0, 0, 0.1, 9 / 2 / 7, 2 / 16]);
    // Totals' observations /200, then the mana pool /10.
    expect(feats[28]).toBeCloseTo(47 / 200, 6);
    expect(feats.slice(29, 36)).toEqual([0, 0.2, 0.1, 0, 0.3, 0, 0.1]);
    // Live combat counts and graveyard size.
    expect(feats.slice(36)).toEqual([0.2, 0.1, 9 / 20]);
  });

  it("packs a live Planar Nexus view with the right widths", () => {
    const session = new TrainingSession();
    const [me] = session.reset(
      2,
      trainingDeck("aggro"),
      trainingDeck("control"),
    );
    const view = {
      ...playerView(session.state, me),
      t: "priority",
      options: [],
    } as ForgeDecision;
    const packed = packDecision(view, 5);
    expect(packed.hand_x.dims).toEqual([7, CARD_FEATURES]);
    expect(packed.glob.dims).toEqual([GLOBAL_FEATURES]);
    const packedV3 = packDecision(view, 3);
    expect(packedV3.hand_x.dims).toEqual([7, CARD_FEATURES_V3]);
    expect(packedV3.glob.dims).toEqual([GLOBAL_FEATURES_V3]);
    expect(packed.hist.dims).toEqual([HISTORY_FEATURES]);
    expect(packed.pri_flags.dims).toEqual([1, 2]);
  });
});
