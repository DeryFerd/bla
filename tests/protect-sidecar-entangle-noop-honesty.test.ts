import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { protectTarget } from "../src/engine/protector.js";

/**
 * `sidecar_entangle: true` on the single-file `protect` / `defend` path used to
 * be a silent no-op: the engine only binds `sidecarEntanglePaths` (which no CLI
 * or MCP surface supplies), `applySidecarEntangleToJs` returns `applied:false`
 * and the report carried no signal at all. A requested control that did not run
 * must say so, the way a browser-bundle skip already does.
 */
describe("sidecar-entangle no-op honesty on single-file protect", () => {
  const dirs: string[] = [];
  const makeDir = (): string => {
    const dir = mkdtempSync(join(tmpdir(), "bla-sidecar-noop-"));
    dirs.push(dir);
    return dir;
  };
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it("warns when sidecarEntangle is requested without any sidecar paths", () => {
    const dir = makeDir();
    writeFileSync(join(dir, "app.cjs"), "module.exports = function hi() { return 42; };\n");
    writeFileSync(join(dir, "sib.cjs"), "module.exports = 'sib';\n");

    const result = protectTarget({
      inputPath: join(dir, "app.cjs"),
      outputPath: join(dir, "out.cjs"),
      intensity: "balanced",
      seed: "sidecar-noop-1",
      sidecarEntangle: true,
    });

    expect(result.sidecarEntangle).toBeUndefined();
    expect(
      (result.protectionWarnings ?? []).some((w) => /sidecar-entangle/i.test(w)),
    ).toBe(true);
  });

  it("does not warn when the binding actually applied", () => {
    const dir = makeDir();
    writeFileSync(join(dir, "app.cjs"), "module.exports = function hi() { return 42; };\n");
    writeFileSync(join(dir, "sib.cjs"), "module.exports = 'sib';\n");

    const result = protectTarget({
      inputPath: join(dir, "app.cjs"),
      outputPath: join(dir, "out.cjs"),
      intensity: "balanced",
      seed: "sidecar-noop-2",
      sidecarEntangle: true,
      sidecarEntanglePaths: ["sib.cjs"],
    });

    expect(result.sidecarEntangle).toBe(true);
    expect((result.protectionWarnings ?? []).some((w) => /sidecar-entangle/i.test(w))).toBe(false);
  });
});
