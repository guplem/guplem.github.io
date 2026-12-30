// The store is glue, and one line of its glue lost what people typed: these
// tests run it against a fake GitHub, with no browser and no network.

import { afterEach, describe, expect, test } from "bun:test";
import { openStore } from "./cloudStore.js";
import { saveRepo, saveToken } from "./cloudSettings.js";
import { decodeBase64, encodeBase64 } from "./documentCodec.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function fakeStorage() {
  const held = new Map();
  return {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => held.set(key, String(value)),
    removeItem: (key) => held.delete(key),
  };
}

/** A GitHub that holds one file. `onPut` runs while a save is on its way. */
function fakeGitHub({ onPut = async () => {} } = {}) {
  const cloud = { text: null, sha: 0 };
  const answer = (status, body) => new Response(JSON.stringify(body), { status });
  globalThis.fetch = async (url, { method = "GET", body } = {}) => {
    const path = new URL(url).pathname;
    if (path === "/user") return answer(200, { login: "sam" });
    if (!path.includes("/contents/")) return answer(200, { private: true });
    if (method === "PUT") {
      const text = decodeBase64(JSON.parse(body).content);
      await onPut();
      cloud.text = text;
      cloud.sha += 1;
      return answer(200, {});
    }
    if (!path.endsWith("notes.json") || cloud.text === null) return answer(404, { message: "Not Found" });
    return answer(200, { content: encodeBase64(cloud.text), sha: `s${cloud.sha}` });
  };
  return cloud;
}

async function connectedStore(options = {}) {
  const storage = fakeStorage();
  saveToken(storage, { token: "fake", login: "sam" });
  saveRepo(storage, { owner: "sam", repo: "data" });
  const connected = Promise.withResolvers();
  const store = openStore({
    project: "a-project",
    file: "notes.json",
    recordMaps: ["notes"],
    storage,
    onStatus: (sync) => sync.state === "ok" && connected.resolve(),
    ...options,
  });
  await Promise.race([connected.promise, Bun.sleep(200)]);
  return store;
}

const withNote = (document, body, updatedAt) => ({
  ...document,
  notes: { ...document.notes, a: { body, updatedAt } },
});

describe("a change made while a save is on its way", () => {
  // The save put back the document it had started with, so every word typed
  // during the upload left the screen, the mirror and, on the next save, the
  // cloud.
  test("is kept, on this device and in the next save", async () => {
    let store = null;
    let typed = false;
    const cloud = fakeGitHub({
      onPut: async () => {
        if (typed) return;
        typed = true;
        store.write(withNote(store.document, "first and more", "2026-01-01T00:00:02.000Z"));
      },
    });
    store = await connectedStore();
    store.write(withNote(store.document, "first", "2026-01-01T00:00:01.000Z"));
    await store.saveNow();

    expect(store.document.notes.a.body).toBe("first and more");
    await store.saveNow();
    expect(JSON.parse(cloud.text).notes.a.body).toBe("first and more");
  });

  test("does not hide what another device wrote", async () => {
    const cloud = fakeGitHub();
    const store = await connectedStore();
    store.write(withNote(store.document, "mine", "2026-01-01T00:00:01.000Z"));
    await store.saveNow();
    const theirs = JSON.parse(cloud.text);
    theirs.notes.b = { body: "theirs", updatedAt: "2026-01-01T00:00:03.000Z" };
    cloud.text = JSON.stringify(theirs);
    store.write(withNote(store.document, "mine again", "2026-01-01T00:00:04.000Z"));
    await store.saveNow();
    expect(store.document.notes.a.body).toBe("mine again");
    expect(store.document.notes.b.body).toBe("theirs");
  });
});
