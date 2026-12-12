import { describe, expect, it } from "vitest";
import { SeededPrng } from "../src/core/prng.js";
import { generateBpeTokenAmplifier } from "../src/shields/exhaustion/bpe-token-amplifier.js";
import { generateFridaCaptureSaturation } from "../src/shields/exhaustion/frida-capture-saturation.js";
import { generateRegexWorkerTarpit } from "../src/shields/exhaustion/regex-worker-tarpit.js";
import { generateCounterReaExhaustionSuite } from "../src/shields/exhaustion/index.js";
import * as parser from "@babel/parser";
import _traverse from "@babel/traverse";

/**
 * The exhaustion generators' output is injected as top-level script statements
 * by `ast-shield`. Sibling generators (`obligation-flooder`,
 * `callgraph-labyrinth`) wrap everything in a never-called function behind an
 * opaque guard, so loading a hardened module allocates nothing for them. The
 * BPE amplifier, Frida saturation, and regex tarpit instead emitted top-level
 * `const`/`Object.freeze`/`new Array().fill()` statements that execute on
 * every module load. This contract requires their output to be inert at load:
 * function declarations only, no executable top-level statements.
 */

type TraverseFn = typeof _traverse extends { default: infer D } ? D : typeof _traverse;
const traverse: TraverseFn =
  typeof _traverse === "function"
    ? (_traverse as unknown as TraverseFn)
    : (_traverse as unknown as { default: TraverseFn }).default;

function topLevelStatementKinds(code: string): string[] {
  const ast = parser.parse(code, { sourceType: "script" });
  return ast.program.body.map((stmt) => stmt.type);
}

describe("exhaustion generators are inert at load (no executable top-level statements)", () => {
  it("BPE amplifier emits only function declarations at top level", () => {
    const res = generateBpeTokenAmplifier(new SeededPrng("inert-bpe"), "bankrupt");
    const kinds = topLevelStatementKinds(res.code);
    expect(kinds.length).toBeGreaterThan(0);
    expect(kinds.every((k) => k === "FunctionDeclaration")).toBe(true);
    // The table payload must still be present for static analysis.
    expect(res.code).toContain("localeCollation");
    expect(res.amplifiedIdentifiersCount).toBe(42);
  });

  it("Frida saturation emits only function declarations at top level", () => {
    const res = generateFridaCaptureSaturation(new SeededPrng("inert-frida"), "bankrupt");
    const kinds = topLevelStatementKinds(res.code);
    expect(kinds.length).toBeGreaterThan(0);
    expect(kinds.every((k) => k === "FunctionDeclaration")).toBe(true);
    expect(res.code).toContain("fridaCaptureSaturator");
    expect(res.code).toContain("enclaveSealed");
  });

  it("regex tarpit emits only function declarations at top level", () => {
    const res = generateRegexWorkerTarpit(new SeededPrng("inert-regex"), "bankrupt");
    const kinds = topLevelStatementKinds(res.code);
    expect(kinds).toEqual(["FunctionDeclaration"]);
    expect(res.code).toContain("regexSearchMagnet");
    expect(res.nearMissCandidatesGenerated).toBe(64);
  });

  it("combined exhaustion code parses and instantiates no top-level const tables", () => {
    const suite = generateCounterReaExhaustionSuite(new SeededPrng("inert-suite"), "bankrupt");
    const kinds = topLevelStatementKinds(suite.combinedJsCode);
    // No top-level VariableDeclaration may remain from these three generators.
    // (Other suite members already emit function declarations only.)
    const varDecls = kinds.filter((k) => k === "VariableDeclaration");
    expect(varDecls).toEqual([]);
  });
});
