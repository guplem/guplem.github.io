import { describe, expect, it } from "bun:test";
import { keepAwake } from "./wakeLock.js";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function fakePage() {
  const page = new EventTarget();
  page.visibilityState = "visible";
  let held = 0;
  const wakeLock = {
    async request() {
      held++;
      const lock = new EventTarget();
      lock.released = false;
      lock.release = async () => {
        if (!lock.released) held--;
        lock.released = true;
      };
      wakeLock.last = lock;
      return lock;
    },
  };
  return { page, wakeLock, held: () => held };
}

describe("keepAwake", () => {
  it("asks again when the page comes back, because hiding it drops the lock", async () => {
    const { page, wakeLock, held } = fakePage();
    const stop = keepAwake({ page, wakeLock });
    await settle();
    expect(held()).toBe(1);
    await wakeLock.last.release();
    page.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(held()).toBe(1);
    stop();
    await settle();
    expect(held()).toBe(0);
    page.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(held()).toBe(0);
  });

  it("releases a lock that arrives after stop()", async () => {
    const { page, wakeLock, held } = fakePage();
    keepAwake({ page, wakeLock })();
    await settle();
    expect(held()).toBe(0);
  });

  it("does nothing, quietly, in a browser without it", () => {
    expect(() => keepAwake({ page: undefined, wakeLock: undefined })()).not.toThrow();
  });
});
