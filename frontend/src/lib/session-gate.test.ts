import { afterEach, describe, expect, test } from "bun:test";

import { isAppLoginEnabled, sessionGateDecision } from "./session-gate";

describe("sessionGateDecision", () => {
  test("unauthenticated production session redirects to login", () => {
    expect(
      sessionGateDecision({ required: true, username: null }, true),
    ).toBe("login");
  });

  test("local mode allows without username", () => {
    expect(
      sessionGateDecision({ required: false, username: null }, true),
    ).toBe("allow");
  });

  test("signed-in user is allowed", () => {
    expect(
      sessionGateDecision({ required: true, username: "ondra" }, true),
    ).toBe("allow");
  });

  test("failed session fetch redirects to login", () => {
    expect(sessionGateDecision(null, false)).toBe("login");
  });
});

describe("isAppLoginEnabled", () => {
  const previous = process.env.HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN;

  afterEach(() => {
    if (previous === undefined) {
      delete process.env.HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN;
    } else {
      process.env.HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN = previous;
    }
  });

  test("enabled by default", () => {
    delete process.env.HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN;
    expect(isAppLoginEnabled()).toBe(true);
  });

  test("disabled when HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN is true", () => {
    process.env.HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN = "true";
    expect(isAppLoginEnabled()).toBe(false);
  });
});