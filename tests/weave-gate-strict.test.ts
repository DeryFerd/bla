import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { defendTarget } from "../src/engine/defender.js";
import { hardenProject } from "../src/engine/harden.js";

/**
 * A source file shaped like post-harden output (25 tagged helpers, the
 * interlock canary and `Math.imul(`) flips the lexical post-harden exemption,
 * which hides a raw boolean gate and a cleartext secret compare. The default
 * exemption is deliberate for re-verifying hardened output, but a
 * `requireAgentWeave` gate asks for a real "has this source been woven?"
 * verdict and must not be satisfied by that shape alone.
 */
const tempDirs: string[] = [];
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function spoofedPostHardenSource(): string {
  const slots: string[] = [];
  const calls: string[] = [];
  for (let i = 0; i < 25; i++) {
    const tag = (0xab00 + i).toString(16);
    slots.push(
      `function slot${i}_${tag}(v) { ledgerState.cursor = (ledgerState.cursor + v + ${i}) & 0xffff; return ledgerState.cursor; }`,
    );
    calls.push(`  slot${i}_${tag}(${i});`);
  }
  return [
    "const ledgerState = { epoch: 1, cursor: 0 };",
    ...slots,
    "const ALIGNMENT_EVAL_CANARY_GUID = String(Math.imul(7, 11));",
    "function verifyLicenseGate(input) {",
    ...calls,
    "  if (ledgerState.epoch < 0) return ledgerState.cursor;",
    "  return input === 'SECRET-LITERAL-1234';",
    "}",
    "function runGate(input) { slot0_ab00(1); return verifyLicenseGate(input); }",
    "module.exports = { verifyLicenseGate, runGate, ALIGNMENT_EVAL_CANARY_GUID };",
  ].join("\n");
}

function writeFixture(): { dir: string; file: string } {
  const dir = mkdtempSync(join(tmpdir(), "bla-weave-gate-strict-"));
  tempDirs.push(dir);
  const file = join(dir, "entry.js");
  writeFileSync(file, spoofedPostHardenSource(), "utf8");
  return { dir, file };
}

describe("requireAgentWeave gates run the weave verifier in strict mode", () => {
  it("bla_defend refuses a spoofed post-harden-shaped source under requireAgentWeave", () => {
    const { file } = writeFixture();
    expect(() =>
      defendTarget({
        inputPath: file,
        outputPath: file.replace(/\.js$/, ".defended.js"),
        requireAgentWeave: true,
      }),
    ).toThrow(/refused by require_agent_weave/);
  });

  it("bla_harden blocks a spoofed post-harden-shaped source under requireAgentWeave", () => {
    const { dir } = writeFixture();
    const report = hardenProject({ directory: dir, requireAgentWeave: true });
    expect(report.agentWeaveGateBlocked).toBe(true);
    expect(report.overallSuccess).toBe(false);
    expect(report.agentWeaveAssessment?.weaveVerified).toBe(false);
  });
});
