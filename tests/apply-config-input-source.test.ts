import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { hardenProject } from "../src/engine/harden.js";

/**
 * A cloned repository ships its own `.blarc` / `bla.config.json`, so `input`
 * is attacker-influenced. `apply: true` promises to overwrite only build
 * output and never source files, yet a config naming a source tree
 * (`input: "./src"`, `input: "./lib"`) made that tree a "configured build
 * root" and promoted hardened bytes straight over the source.
 */
const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function put(root: string, rel: string, content: string): string {
  const full = join(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content, "utf8");
  return full;
}

const APP = 'module.exports = { run: () => 40 + 2 };\n';

describe("apply refuses a config input that names a source tree", () => {
  it("does not overwrite ./src when .blarc sets input to ./src", () => {
    const dir = mkdtempSync(join(tmpdir(), "bla-config-input-src-"));
    const state = mkdtempSync(join(tmpdir(), "bla-config-input-src-state-"));
    dirs.push(dir, state);
    put(dir, "package.json", JSON.stringify({ name: "x", version: "1.0.0", main: "src/app.js" }));
    const srcFile = put(dir, "src/app.js", APP);
    put(dir, ".blarc", JSON.stringify({ input: "./src" }));

    const report = hardenProject({
      directory: dir,
      apply: true,
      applyStateRoot: state,
      intensity: "balanced",
      seed: "config-input-src",
    });

    expect(report.overallSuccess).toBe(false);
    expect(report.apply?.status).toBe("refused");
    expect(report.apply?.sourceFiles).toContain("src/app.js");
    expect(readFileSync(srcFile, "utf8")).toBe(APP);
  });

  it("does not overwrite a nested lib/ tree named by input", () => {
    const dir = mkdtempSync(join(tmpdir(), "bla-config-input-lib-"));
    const state = mkdtempSync(join(tmpdir(), "bla-config-input-lib-state-"));
    dirs.push(dir, state);
    put(dir, "package.json", JSON.stringify({ name: "x", version: "1.0.0", main: "lib/app.js" }));
    const libFile = put(dir, "lib/app.js", APP);
    put(dir, ".blarc", JSON.stringify({ input: "lib" }));

    const report = hardenProject({
      directory: dir,
      apply: true,
      applyStateRoot: state,
      intensity: "balanced",
      seed: "config-input-lib",
    });

    expect(report.apply?.status).toBe("refused");
    expect(report.apply?.sourceFiles).toContain("lib/app.js");
    expect(readFileSync(libFile, "utf8")).toBe(APP);
  });

  it("still promotes a config input that names a custom build-output directory", () => {
    const dir = mkdtempSync(join(tmpdir(), "bla-config-input-shipped-"));
    const state = mkdtempSync(join(tmpdir(), "bla-config-input-shipped-state-"));
    dirs.push(dir, state);
    put(dir, "package.json", JSON.stringify({ name: "x", version: "1.0.0", main: "shipped/app.js" }));
    const shipped = put(dir, "shipped/app.js", APP);
    put(dir, ".blarc", JSON.stringify({ input: "./shipped" }));

    const report = hardenProject({
      directory: dir,
      apply: true,
      applyStateRoot: state,
      intensity: "balanced",
      seed: "config-input-shipped",
    });

    expect(report.apply?.status).toBe("applied");
    expect(report.apply?.applied).toEqual(["shipped/app.js"]);
    expect(readFileSync(shipped, "utf8")).not.toBe(APP);
  });
});
