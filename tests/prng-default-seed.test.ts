import { describe, expect, it } from "vitest";
import { SeededPrng } from "../src/core/prng.js";

describe("PRNG default seed", () => {
  it("two seedless builds produce different decoy streams", () => {
    const a = new SeededPrng();
    const b = new SeededPrng();
    const aHex = a.hex(32);
    const bHex = b.hex(32);
    expect(aHex).not.toBe(bHex);
  });

  it("an explicit seed still produces deterministic output", () => {
    const a = new SeededPrng("fixed-seed-42");
    const b = new SeededPrng("fixed-seed-42");
    expect(a.hex(32)).toBe(b.hex(32));
    expect(a.hex(32)).not.toBe(new SeededPrng().hex(32));
  });

  it("has no global default-seed fingerprint across builds", () => {
    const buildA = new SeededPrng("project-a");
    const buildB = new SeededPrng("project-b");
    expect(buildA.hex(32)).not.toBe(buildB.hex(32));
  });
});
