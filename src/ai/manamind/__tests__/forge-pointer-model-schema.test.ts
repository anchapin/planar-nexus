/**
 * Schema/checkpoint mismatch guard (forge-pointer-model).
 *
 * A checkpoint must be fed the packing width it declares. Before the guard,
 * a schema-5 checkpoint packed at v3 died inside ORT at the first forward
 * pass with "Got invalid dimensions for input: hand_x, index 1 Got: 23
 * Expected: 44" (killed a verify run in 48s on Dec 21, 2026); now the
 * factory reads the graph's own hand_x metadata and names the fix.
 */

import {
  createForgePointerModel,
  type ForgeOrtLike,
} from "../forge-pointer-model";
import {
  FORGE_POINTER_INPUTS,
  type ForgeDecision,
} from "../forge-pointer-features";

/** Fake ort whose graph declares `hand_x` at `handXWidth` (dynamic when a
 * string, absent when undefined). Output tensors are stubs: only the guard
 * path (creation) or a no-option priority decision (evaluate) is exercised.
 */
function fakeOrt(
  handXWidth?: number | string | bigint,
  omitHandX = false,
): ForgeOrtLike {
  const names = omitHandX
    ? FORGE_POINTER_INPUTS.filter((n) => n !== "hand_x")
    : FORGE_POINTER_INPUTS;
  const session = {
    inputNames: names,
    inputMetadata: names.map((name) => ({
      name,
      dims:
        name === "hand_x" && handXWidth !== undefined ? [-1, handXWidth] : [],
    })),
    run: async () => ({
      value: { data: [0], dims: [1] },
      priority: { data: [0.5], dims: [1] },
      attack: { data: [], dims: [0] },
      block: { data: [0], dims: [1, 1] },
    }),
  };
  return {
    InferenceSession: { create: async () => session },
    Tensor: class {},
  } as unknown as ForgeOrtLike;
}

const PASS: ForgeDecision = { t: "priority", options: [] };

describe("createForgePointerModel schema guard", () => {
  it("rejects a 44-wide checkpoint packed at schema 3, naming both widths", async () => {
    await expect(
      createForgePointerModel(fakeOrt(44), new Uint8Array([0]), {
        schemaVersion: 3,
      }),
    ).rejects.toThrow(/expects hand_x width 44/);
    await expect(
      createForgePointerModel(fakeOrt(44), new Uint8Array([0]), {
        schemaVersion: 3,
      }),
    ).rejects.toThrow(/packing schema 3 produces 23/);
  });

  it("rejects a 23-wide checkpoint packed at schema 5", async () => {
    await expect(
      createForgePointerModel(fakeOrt(23), new Uint8Array([0]), {
        schemaVersion: 5,
      }),
    ).rejects.toThrow(/expects hand_x width 23/);
  });

  it("accepts a matching 23-wide checkpoint at schema 3 and evaluates", async () => {
    const model = await createForgePointerModel(
      fakeOrt(23),
      new Uint8Array([0]),
      {
        schemaVersion: 3,
      },
    );
    const out = await model.evaluate(PASS);
    expect(out.value).toBe(0);
    expect(out.priority).toEqual([0.5]);
  });

  it("accepts a matching 41-wide checkpoint at schema 4", async () => {
    await expect(
      createForgePointerModel(fakeOrt(41), new Uint8Array([0]), {
        schemaVersion: 4,
      }),
    ).resolves.toBeTruthy();
  });

  it("accepts a matching 44-wide checkpoint at schema 5", async () => {
    await expect(
      createForgePointerModel(fakeOrt(44), new Uint8Array([0]), {
        schemaVersion: 5,
      }),
    ).resolves.toBeTruthy();
  });

  it("accepts a matching 47-wide checkpoint at schema 6", async () => {
    await expect(
      createForgePointerModel(fakeOrt(47), new Uint8Array([0]), {
        schemaVersion: 6,
      }),
    ).resolves.toBeTruthy();
  });

  it("rejects a 47-wide checkpoint packed at schema 5", async () => {
    await expect(
      createForgePointerModel(fakeOrt(47), new Uint8Array([0]), {
        schemaVersion: 5,
      }),
    ).rejects.toThrow(/expects hand_x width 47/);
  });

  it("skips the guard when the declared dim is dynamic", async () => {
    await expect(
      createForgePointerModel(fakeOrt("n_hand"), new Uint8Array([0]), {
        schemaVersion: 3,
      }),
    ).resolves.toBeTruthy();
  });

  it("skips the guard when the runtime exposes no input metadata", async () => {
    await expect(
      createForgePointerModel(fakeOrt(undefined), new Uint8Array([0]), {
        schemaVersion: 3,
      }),
    ).resolves.toBeTruthy();
  });

  it("skips the guard when the graph declares no hand_x input", async () => {
    await expect(
      createForgePointerModel(fakeOrt(23, true), new Uint8Array([0]), {
        schemaVersion: 3,
      }),
    ).resolves.toBeTruthy();
  });
});
