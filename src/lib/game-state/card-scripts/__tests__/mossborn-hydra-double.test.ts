/**
 * Card scripts — Mossborn Hydra's landfall doubling (LegenVD
 * decision-agreement eval): "double the number of +1/+1 counters on
 * this creature" needs a dynamic `PutCounters` amount, not a constant.
 */
import { GameState, PlayerId, StackObject } from "../../types";
import { createInitialGameState, startGame } from "../../game-state";
import { detectLandfallTriggers } from "../../keyword-actions/landfall";
import { id, card, put } from "./helpers";
import { resolveScriptedAbility } from "../index";

const HYDRA_TEXT =
  "Landfall — Whenever a land you control enters, double the number of +1/+1 counters on this creature.";

function hydraCounters(state: GameState, playerId: PlayerId): number {
  return (
    state.cards
      .get(id("hydra"))!
      .counters.find((c) => c.type === "+1/+1")?.count ?? 0
  );
}

function resolveLandfall(state: GameState, p: PlayerId): GameState {
  const triggers = detectLandfallTriggers(state, id("forest"));
  expect(triggers).toHaveLength(1);
  expect(triggers[0].sourceCardId).toBe(id("hydra"));
  return resolveScriptedAbility(state, {
    id: "ab-hydra",
    type: "ability",
    sourceCardId: id("hydra"),
    controllerId: p,
    text: HYDRA_TEXT,
    targets: [],
    triggered: true,
  } as unknown as StackObject)!;
}

describe("Mossborn Hydra landfall doubling", () => {
  let state: GameState;
  let p1: PlayerId;
  let p2: PlayerId;

  beforeEach(() => {
    state = startGame(
      createInitialGameState(["Player1", "Player2"], 20, false),
    );
    [p1, p2] = Array.from(state.players.keys());
    state = put(
      state,
      p1,
      "hydra",
      card("Mossborn Hydra", "Creature — Elemental Hydra", [0, 0]),
    );
  });

  it("enters with one +1/+1 counter", () => {
    // The ETB trigger is scripted; here we seed the same state the ETB
    // resolution leaves behind: one counter on the body.
    const s = resolveScriptedAbility(
      put(state, p1, "seed-land", card("Forest", "Basic Land — Forest", [0, 0])),
      {
        id: "ab-etb",
        type: "ability",
        sourceCardId: id("hydra"),
        controllerId: p1,
        text: "This creature enters with a +1/+1 counter on it.",
        targets: [],
        triggered: true,
      } as unknown as StackObject,
    )!;
    expect(hydraCounters(s, p1)).toBe(1);
  });

  it("doubles counters on landfall: 1 -> 2 -> 4", () => {
    let s = resolveScriptedAbility(state, {
      id: "ab-etb",
      type: "ability",
      sourceCardId: id("hydra"),
      controllerId: p1,
      text: "This creature enters with a +1/+1 counter on it.",
      targets: [],
      triggered: true,
    } as unknown as StackObject)!;
    expect(hydraCounters(s, p1)).toBe(1);

    s = put(s, p1, "forest", card("Forest", "Basic Land — Forest", [0, 0]));
    s = resolveLandfall(s, p1);
    expect(hydraCounters(s, p1)).toBe(2);

    s = resolveScriptedAbility(s, {
      id: "ab-land2",
      type: "ability",
      sourceCardId: id("hydra"),
      controllerId: p1,
      text: HYDRA_TEXT,
      targets: [],
      triggered: true,
    } as unknown as StackObject)!;
    expect(hydraCounters(s, p1)).toBe(4);
  });

  it("does not respond to an opponent's land", () => {
    const s0 = put(state, p2, "swamp", card("Swamp", "Basic Land — Swamp", [0, 0]));
    expect(detectLandfallTriggers(s0, id("swamp"))).toHaveLength(0);
  });
});
