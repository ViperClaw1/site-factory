import { expect, test } from "@playwright/test";
import { legalMetadata } from "../src/metadata";

const LAUNCH = "NEXT_PUBLIC_PUBLIC_LAUNCH";

test.afterEach(() => {
  delete process.env[LAUNCH];
});

test("before the public launch legal pages ask not to be indexed", async () => {
  delete process.env[LAUNCH];
  expect((await legalMetadata("privacy", "en")).robots).toEqual({ index: false, follow: false });
});

test("after the public launch legal pages may be indexed", async () => {
  process.env[LAUNCH] = "true";
  expect((await legalMetadata("privacy", "en")).robots).toBeUndefined();
});
