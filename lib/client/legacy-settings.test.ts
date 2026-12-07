import { describe, expect, it, vi } from "vitest";
import { clearLegacyApiSettings } from "./legacy-settings";

describe("legacy API settings cleanup", () => {
  it("removes only the former settings entry", () => {
    const storage = { removeItem: vi.fn() };
    clearLegacyApiSettings(storage);
    expect(storage.removeItem).toHaveBeenCalledExactlyOnceWith("tagger-api-settings-v1");
  });

  it("reports storage failures to the caller", () => {
    const storage = { removeItem: vi.fn(() => { throw new Error("storage unavailable"); }) };
    expect(() => clearLegacyApiSettings(storage)).toThrow("storage unavailable");
  });
});
