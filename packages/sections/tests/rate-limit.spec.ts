import { expect, test } from "@playwright/test";
import { clientAddress, createRateLimiter } from "../src/rate-limit";

const request = (headers: Record<string, string> = {}) =>
  new Request("http://site.test/api/contact", { method: "POST", headers });
const from = (address: string) => request({ "x-forwarded-for": address });
const T0 = 1_000_000;

test.describe("clientAddress", () => {
  test("takes the last X-Forwarded-For entry, the one the proxy appended", () => {
    expect(clientAddress(from("1.1.1.1, 9.9.9.9"))).toBe("9.9.9.9");
  });

  test("falls back to X-Real-IP", () => {
    expect(clientAddress(request({ "x-real-ip": "2.2.2.2" }))).toBe("2.2.2.2");
  });

  test("without either header every request shares one bucket", () => {
    expect(clientAddress(request())).toBe("unknown");
  });
});

test.describe("createRateLimiter", () => {
  test("per-address and overall ceilings within one window", () => {
    const limiter = createRateLimiter({ perClient: 3, total: 5, windowMs: 60_000 });
    const a = from("1.1.1.1");

    for (let i = 1; i <= 3; i++) expect(limiter.check(a, T0).ok, `request ${i} from a`).toBe(true);

    expect(limiter.check(a, T0 + 1000)).toEqual({ ok: false, retryAfterSeconds: 59 });

    // A forged first entry does not give a fresh bucket: the last entry counts.
    expect(limiter.check(from("7.7.7.7, 1.1.1.1"), T0).ok).toBe(false);

    const b = from("2.2.2.2");
    expect(limiter.check(b, T0).ok).toBe(true);
    expect(limiter.check(b, T0).ok).toBe(true);

    // Five requests passed in total: a third address is refused as well.
    expect(limiter.check(from("3.3.3.3"), T0).ok).toBe(false);

    // A new window starts from zero.
    expect(limiter.check(a, T0 + 60_000).ok).toBe(true);
  });

  test("a refused request does not count towards the ceilings", () => {
    const limiter = createRateLimiter({ perClient: 1, total: 2, windowMs: 60_000 });
    expect(limiter.check(from("1.1.1.1"), T0).ok).toBe(true);
    for (let i = 0; i < 5; i++) expect(limiter.check(from("1.1.1.1"), T0).ok).toBe(false);
    expect(limiter.check(from("2.2.2.2"), T0).ok).toBe(true);
  });

  test("memory stays bounded: the oldest address is dropped first", () => {
    const limiter = createRateLimiter({ perClient: 1, total: 1e9, windowMs: 60_000, maxClients: 3 });
    for (let i = 0; i < 10; i++) limiter.check(from(`10.0.0.${i}`), T0);
    expect(limiter.check(from("10.0.0.0"), T0).ok).toBe(true);
    expect(limiter.check(from("10.0.0.9"), T0).ok).toBe(false);
  });
});
