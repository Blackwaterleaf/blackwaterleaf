import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { storageGetSignedUrl, storagePut } from "./storage";

describe("local IONOS storage", () => {
  let root = "";
  const previousRoot = process.env.BWL_STORAGE_ROOT;

  afterEach(async () => {
    if (previousRoot === undefined) delete process.env.BWL_STORAGE_ROOT;
    else process.env.BWL_STORAGE_ROOT = previousRoot;
    if (root) await rm(root, { recursive: true, force: true });
  });

  it("writes media locally and returns a local proxy URL", async () => {
    root = await mkdtemp(path.join(os.tmpdir(), "bwl-storage-"));
    process.env.BWL_STORAGE_ROOT = root;
    const stored = await storagePut("users/1/posts/2/image.jpg", Buffer.from("image"), "image/jpeg");
    expect(stored.url).toBe(`/manus-storage/${stored.key}`);
    expect(await readFile(path.join(root, stored.key))).toEqual(Buffer.from("image"));
    await expect(storageGetSignedUrl(stored.key)).resolves.toBe(stored.url);
  });

  it("rejects traversal outside the local storage root", async () => {
    root = await mkdtemp(path.join(os.tmpdir(), "bwl-storage-"));
    process.env.BWL_STORAGE_ROOT = root;
    await expect(storagePut("../../escape.txt", "blocked", "text/plain")).rejects.toThrow("Invalid storage key");
  });
});
