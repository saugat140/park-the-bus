import { beforeEach, describe, expect, it } from "vitest";
import { getOrCreateSessionId } from "./session";

describe("getOrCreateSessionId", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("creates one id and reuses it", () => {
    const first = getOrCreateSessionId();
    const second = getOrCreateSessionId();
    expect(first).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(second).toBe(first);
  });
});
