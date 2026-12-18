import { describe, expect, it } from "vitest";
import { tryGetDatabaseSyncClassWithReason } from "../src/core/sqlite-runtime.js";

describe("sqlite degraded-visibility", () => {
  it("tryGetDatabaseSyncClassWithReason reports why sqlite is unavailable", () => {
    const result = tryGetDatabaseSyncClassWithReason();
    expect(result.available).toBe(Boolean(result.available));
    if (!result.available) {
      expect(result.reason).toMatch(/node:sqlite|22\.23\.4|24\.0\.0/);
    } else {
      expect(result.available).toBe(true);
    }
  });
});
