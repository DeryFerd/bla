import { describe, expect, it } from "vitest";
import { lintWasmXorMaskSidecarBuffer } from "../src/engine/wasm-xor-mask-sidecar-lint.js";
import { lintWasmSealXorKnownPlaintextBuffer } from "../src/engine/wasm-seal-xor-known-plaintext-lint.js";

// SF-18 (remaining): a truncated scan never reads as clean — buffer-path
// truncation and discovery gaps refuse bankrupt on both wasm lints.
const WASM_HEAD = Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

describe("wasm lint truncation fail-closed", () => {
  it("xor-mask buffer truncation refuses", () => {
    const report = lintWasmXorMaskSidecarBuffer(Buffer.concat([WASM_HEAD, Buffer.alloc(8)]), {
      path: "tail.wasm",
      truncated: true,
    });
    expect(report.truncated).toBe(true);
    expect(report.shouldRefuseBankrupt).toBe(true);
  });

  it("seal-xor buffer truncation refuses", () => {
    const report = lintWasmSealXorKnownPlaintextBuffer(Buffer.concat([WASM_HEAD, Buffer.alloc(8)]), {
      path: "tail.wasm",
      sealRaw: JSON.stringify({ schema: "bla-test-seal/v1", revision: "ab".repeat(32) }),
      truncated: true,
    });
    expect(report.truncated).toBe(true);
    expect(report.shouldRefuseBankrupt).toBe(true);
  });
});
