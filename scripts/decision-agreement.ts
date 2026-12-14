/**
 * Decision-agreement scorer for hand-logged expert states (LegenVD landfall
 * eval). Packs each logged state as a ForgeDecision, runs the forge-pointer
 * model, and reports how often the model's greedy pick matches the human
 * action recorded in the block.
 *
 * Modes:
 *   npx tsx scripts/decision-agreement.ts --fixtures <json> --model <onnx>
 *       [--schema 3] [--out <json>]      score the fixture states
 *   ... --dry-run                        print options/labels, no model needed
 *   ... --self-test                      pack the parity fixture and compare
 *                                        each tensor to its recorded inputs
 */
import * as fs from "fs";
import * as ortNode from "onnxruntime-node";
import {
  createForgePointerModel,
  type ForgePointerOutput,
} from "@/ai/manamind/forge-pointer-model";
import {
  packDecision,
  type BridgeCard,
  type ForgeDecision,
} from "@/ai/manamind/forge-pointer-features";

interface OptionLike {
  card?: BridgeCard;
  land?: boolean;
  spell?: boolean;
  text?: string;
}
interface FixtureCase {
  id: string;
  ts?: string;
  decision: ForgeDecision;
  label: { option_index: number | null; action: string };
  mana_sources?: number;
  notes?: string[];
}
interface FixtureFile {
  source: string;
  schema_version?: number;
  cases: FixtureCase[];
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const hasFlag = (name: string) => process.argv.includes(`--${name}`);

const fixturesPath =
  arg("fixtures") ?? "scripts/data/decision-eval/legenvd_states.json";

function describeOption(o: OptionLike): string {
  const card = o.card;
  if (!card) return "unknown option";
  const kind = o.land ? "land play" : "cast";
  return `${kind} ${card.name}`;
}

function softmax(xs: number[]): number[] {
  const m = Math.max(...xs);
  const ex = xs.map((v) => Math.exp(v - m));
  const s = ex.reduce((a, b) => a + b, 0);
  return ex.map((v) => v / s);
}

async function selfTest(): Promise<void> {
  const fx = JSON.parse(
    fs.readFileSync(
      arg("parity") ??
        "src/ai/manamind/__tests__/fixtures/forge_pointer_v3_pack.json",
      "utf8",
    ),
  );
  const schema = fx.schema_version ?? 3;
  let checked = 0;
  let bad = 0;
  for (const c of fx.cases) {
    const packed = packDecision(c.decision as ForgeDecision, schema);
    for (const name of fx.input_names) {
      const want = c.inputs[name];
      const got = packed[name];
      checked++;
      if (
        !got ||
        JSON.stringify(got.dims) !== JSON.stringify(want.dims) ||
        got.data.length !== want.data.length
      ) {
        bad++;
        console.log(
          `MISMATCH ${c.name} ${name}: dims ${JSON.stringify(got?.dims)} vs ${JSON.stringify(want.dims)}`,
        );
        continue;
      }
      const vals = Array.from(got.data, Number);
      const off = vals.findIndex((v, i) => Math.abs(v - want.data[i]) > 1e-6);
      if (off >= 0) {
        bad++;
        console.log(
          `MISMATCH ${c.name} ${name}: first off at ${off} (got ${vals[off]}, want ${want.data[off]})`,
        );
      }
    }
  }
  console.log(`self-test: ${checked} tensors checked, ${bad} mismatched`);
  if (bad > 0) process.exit(1);
}

function dryRun(fx: FixtureFile): void {
  for (const c of fx.cases) {
    const opts = (c.decision.options ?? []) as OptionLike[];
    console.log(`# ${c.id} (t=${c.ts ?? "?"}, mana ${c.mana_sources ?? "?"})`);
    opts.forEach((o, i) => console.log(`   [${i}] ${describeOption(o)}`));
    const pass = c.label.option_index == null;
    console.log(
      `   label: ${pass ? "pass" : `[${c.label.option_index}] ${describeOption(opts[c.label.option_index])}`} | logged: ${c.label.action}`,
    );
    for (const n of c.notes ?? []) console.log(`   note: ${n}`);
  }
}

async function score(
  fx: FixtureFile,
  modelPath: string,
  schema: number,
  outPath?: string,
): Promise<void> {
  const model = await createForgePointerModel(
    ortNode,
    new Uint8Array(fs.readFileSync(modelPath)),
    { schemaVersion: schema },
  );
  const rows: Array<Record<string, unknown>> = [];
  let matched = 0;
  for (const c of fx.cases) {
    const opts = (c.decision.options ?? []) as OptionLike[];
    const out: ForgePointerOutput = await model.evaluate(c.decision);
    const logits = out.priority;
    let best = 0;
    for (let i = 1; i < logits.length; i++)
      if (logits[i] > logits[best]) best = i;
    const probs = softmax(logits);
    const pickIsPass = best >= opts.length;
    const labelPass = c.label.option_index == null;
    const match =
      pickIsPass === labelPass && (labelPass || true)
        ? pickIsPass || best === c.label.option_index
        : false;
    if (match) matched++;
    const labelProb = labelPass
      ? probs[probs.length - 1]
      : probs[c.label.option_index];
    rows.push({
      id: c.id,
      ts: c.ts,
      options: opts.map(describeOption),
      model_pick: pickIsPass ? "pass" : describeOption(opts[best]),
      label: c.label.action,
      match,
      prob_label: Number(labelProb.toFixed(4)),
      value: Number(out.value.toFixed(4)),
      notes: c.notes ?? [],
    });
    console.log(
      `${c.id}  ${match ? "MATCH" : "MISS "}  model: ${(pickIsPass ? "pass" : describeOption(opts[best])).padEnd(40)} lvd: ${c.label.action.slice(0, 40).padEnd(40)} p(label)=${Number(labelProb.toFixed(3))}`,
    );
  }
  const summary = {
    source: fx.source,
    model: modelPath,
    schema,
    matched,
    total: rows.length,
    rate: Number((matched / rows.length).toFixed(4)),
    cases: rows,
  };
  console.log(
    `\nAGREEMENT: ${matched}/${rows.length} = ${((100 * matched) / rows.length).toFixed(1)}%`,
  );
  if (outPath) {
    fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));
    console.log(`wrote ${outPath}`);
  }
}

async function main(): Promise<void> {
  const schema = Number(arg("schema") ?? 3);
  const fx: FixtureFile = JSON.parse(fs.readFileSync(fixturesPath, "utf8"));
  if (hasFlag("self-test")) {
    await selfTest();
  } else if (hasFlag("dry-run")) {
    dryRun(fx);
  } else {
    const modelPath = arg("model");
    if (!modelPath) {
      console.error("--model <onnx> required (or use --dry-run / --self-test)");
      process.exit(2);
    }
    await score(fx, modelPath, schema, arg("out"));
  }
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
