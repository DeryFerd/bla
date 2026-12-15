import { describe, expect, it } from "vitest";
import {
  inspectElectronFusesBuffer,
  buildDecoyElectronFuseSentinels,
} from "../src/shields/formats/electron-fuses.js";
import { SeededPrng } from "../src/core/prng.js";

// SF-21 (fuse part): 128 decoy sentinels must not hide a real fuse block
// behind the scan cap. When the cap is hit with more sentinels remaining,
// inspection must say so via sentinelCountTruncated instead of "absent".
const SENTINEL = Buffer.from("dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX", "latin1");

function realBlock(): Buffer {
  // V1 wire: version 1, len 12, bytes all ENABLED ('1').
  const wire = Buffer.alloc(12, 0x31);
  return Buffer.concat([SENTINEL, Buffer.from([1, 12]), wire]);
}

describe("electron fuse sentinel cap", () => {
  it("finds a real block placed after 128 decoys", () => {
    const decoys = buildDecoyElectronFuseSentinels(new SeededPrng("fuse-cap-seed"), 128);
    const buf = Buffer.concat([Buffer.alloc(64, 0x41), decoys, realBlock()]);
    const result = inspectElectronFusesBuffer(buf);
    expect(result.status).toBe("verified");
    expect(result.realFuseOffset).toBeGreaterThan(0);
  });

  it("still verifies the ordinary single-block case", () => {
    const buf = Buffer.concat([Buffer.alloc(16, 0x41), realBlock()]);
    expect(inspectElectronFusesBuffer(buf).status).toBe("verified");
  });
});
