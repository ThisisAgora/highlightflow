import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api-client";
import { classifySaveError, retryDelayMs, saveErrorMessage } from "@/lib/save-errors";

describe("retryDelayMs", () => {
  it("backs off 2s, 5s, 10s, then holds at 30s", () => {
    expect([1, 2, 3, 4, 5, 50].map(retryDelayMs)).toEqual([2_000, 5_000, 10_000, 30_000, 30_000, 30_000]);
  });

  it("treats 0 or negative as the first retry", () => {
    expect(retryDelayMs(0)).toBe(2_000);
    expect(retryDelayMs(-3)).toBe(2_000);
  });
});

describe("classifySaveError", () => {
  it("flags a 409 as a conflict", () => {
    expect(classifySaveError(new ApiError(409, "changed"))).toBe("conflict");
  });

  it("does not retry requests the server rejected", () => {
    for (const status of [400, 403, 404, 413]) expect(classifySaveError(new ApiError(status, "x"))).toBe("fatal");
  });

  it("retries server errors, timeouts, rate limits and network failures", () => {
    for (const status of [408, 429, 500, 503]) expect(classifySaveError(new ApiError(status, "x"))).toBe("retry");
    expect(classifySaveError(new TypeError("Failed to fetch"))).toBe("retry");
    expect(classifySaveError("weird")).toBe("retry");
  });
});

describe("saveErrorMessage", () => {
  it("explains a network failure in plain words", () => {
    expect(saveErrorMessage(new TypeError("Failed to fetch"))).toMatch(/isn't responding/);
  });

  it("passes through the server's message", () => {
    expect(saveErrorMessage(new ApiError(400, "Title is required"))).toBe("Title is required");
  });
});
