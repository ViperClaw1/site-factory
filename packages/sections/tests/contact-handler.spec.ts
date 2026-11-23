import { expect, test } from "@playwright/test";
import { CONTACT_LIMITS } from "../src/contact-validation";
import { createContactHandler, MAX_BODY_BYTES, readBodyWithin, type ContactSubmission } from "../src/server";

const valid = { name: "Ada", email: "ada@example.com", subject: "Order", message: "Where is my parcel?", consent: true };

const post = (body: BodyInit, headers: Record<string, string> = {}) =>
  new Request("http://site.test/api/contact", { method: "POST", body, headers, duplex: "half" } as RequestInit);

// A body that fails the request if anything reads it.
function unreadableBody(): ReadableStream<Uint8Array> {
  return new ReadableStream({
    pull() {
      throw new Error("the body was read");
    },
  });
}

function chunked(totalBytes: number, chunkBytes = 8 * 1024): ReadableStream<Uint8Array> {
  let sent = 0;
  return new ReadableStream({
    pull(controller) {
      if (sent >= totalBytes) return controller.close();
      const size = Math.min(chunkBytes, totalBytes - sent);
      controller.enqueue(new Uint8Array(size).fill(0x20));
      sent += size;
    },
  });
}

const handler = createContactHandler({ rateLimit: false });

test("a declared Content-Length over the limit is refused before the body is read", async () => {
  const response = await handler(post(unreadableBody(), { "content-length": String(MAX_BODY_BYTES + 1) }));
  expect(response.status).toBe(413);
  expect(await response.json()).toEqual({ status: "too_large" });
});

test("a body without Content-Length is refused once it passes the limit", async () => {
  const response = await handler(post(chunked(MAX_BODY_BYTES * 4)));
  expect(response.status).toBe(413);
});

test("the longest valid request fits under the limit", async () => {
  // Every field at its limit, every character escaped as \uXXXX.
  const escaped = (n: number) => "\\u0416".repeat(n);
  const body =
    `{"name":"${escaped(CONTACT_LIMITS.name)}","email":"${escaped(CONTACT_LIMITS.email - 6)}@ex.io",` +
    `"subject":"${escaped(CONTACT_LIMITS.subject)}","message":"${escaped(CONTACT_LIMITS.message)}","consent":true}`;
  expect(new TextEncoder().encode(body).byteLength).toBeLessThan(MAX_BODY_BYTES);
  expect((await handler(post(body))).status).toBe(503);
});

test("a valid request without a store answers 503, with a store 201", async () => {
  expect((await handler(post(JSON.stringify(valid)))).status).toBe(503);

  const saved: ContactSubmission[] = [];
  const withStore = createContactHandler({
    rateLimit: false,
    store: {
      save: async (submission) => {
        saved.push(submission);
      },
    },
  });
  expect((await withStore(post(JSON.stringify(valid)))).status).toBe(201);
  expect(saved).toHaveLength(1);
});

test("malformed JSON is 400, invalid fields 422", async () => {
  expect((await handler(post("{not json"))).status).toBe(400);
  expect((await handler(post("[]"))).status).toBe(400);
  expect((await handler(post(JSON.stringify({ ...valid, email: "nope" })))).status).toBe(422);
});

test("a cross-site browser post is refused before the limit counts it", async () => {
  const limited = createContactHandler({ rateLimit: { perClient: 1, total: 100, windowMs: 60_000 } });
  const headers = { "x-forwarded-for": "1.1.1.1" };
  expect((await limited(post(JSON.stringify(valid), { ...headers, origin: "https://elsewhere.test" }))).status).toBe(403);
  expect((await limited(post(JSON.stringify(valid), headers))).status).toBe(503);
  const refused = await limited(post(JSON.stringify(valid), headers));
  expect(refused.status).toBe(429);
  expect(refused.headers.get("retry-after")).toBe("60");
});

test("readBodyWithin returns the text at the limit and null one byte over it", async () => {
  // Two bytes per character in UTF-8.
  const text = "Ж".repeat(5);
  expect(await readBodyWithin(post(text), 10)).toBe(text);
  expect(await readBodyWithin(post(text), 9)).toBeNull();
  expect(await readBodyWithin(new Request("http://site.test/", { method: "POST" }), 10)).toBe("");
});
