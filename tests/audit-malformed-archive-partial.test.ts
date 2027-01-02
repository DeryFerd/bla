import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { auditTarget } from "../src/engine/auditor.js";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

describe("auditTarget returns a partial report for malformed archive containers", () => {
  it("reports a malformed ZIP as partial instead of throwing", () => {
    const dir = tempDir("bla-audit-bad-zip-");
    const target = join(dir, "bad.zip");
    // ZIP local-file header magic with no central directory / EOCD.
    writeFileSync(target, Buffer.concat([Buffer.from("PK\x03\x04"), Buffer.alloc(30)]));

    const report = auditTarget(target);

    expect(report.detectedFormat).toBe("archive-zip");
    expect(report.reaSimulation.parseStatus).toBe("partial");
    expect(report.protectionStatus).not.toBe("BLA_PROTECTED");
    expect(report.unreadableFiles?.some((f) => f.includes("bad.zip"))).toBe(true);
  });

  it("reports a malformed ASAR as partial instead of throwing", () => {
    const dir = tempDir("bla-audit-bad-asar-");
    const target = join(dir, "app.asar");
    // ASAR header with a size field that does not match the file.
    const header = Buffer.alloc(16);
    header.writeUInt32LE(4, 0);
    header.writeUInt32LE(0xffffff, 4);
    header.writeUInt32LE(0xffffff, 8);
    header.writeUInt32LE(0, 12);
    writeFileSync(target, header);

    const report = auditTarget(target);

    expect(report.detectedFormat).toBe("electron-asar");
    expect(report.reaSimulation.parseStatus).toBe("partial");
    expect(report.protectionStatus).not.toBe("BLA_PROTECTED");
    expect(report.unreadableFiles?.some((f) => f.includes("app.asar"))).toBe(true);
  });
});
