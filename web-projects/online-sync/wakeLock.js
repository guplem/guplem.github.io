// Keeps the screen on while people play.
//
// A phone that locks itself stops answering, and after about twenty seconds
// the direct connection is gone. Waiting for your turn looks like idling to
// a phone, so the page asks it to stay awake.

/**
 * @param {{ page?: Document, wakeLock?: WakeLock }} [options]
 * @returns {() => void} Lets the screen sleep again.
 */
export function keepAwake({ page = globalThis.document, wakeLock = globalThis.navigator?.wakeLock } = {}) {
  if (!page || !wakeLock) return () => {};
  let lock = null;
  let asking = false;
  let stopped = false;

  const ask = async () => {
    if (stopped || asking || page.visibilityState !== "visible" || (lock && !lock.released)) return;
    asking = true;
    try {
      lock = await wakeLock.request("screen");
      if (stopped) lock.release().catch(() => {});
    } catch {
      /* a low battery can refuse it; the game works without */
    }
    asking = false;
  };

  // The browser drops the lock whenever the page is hidden.
  page.addEventListener("visibilitychange", ask);
  ask();

  return () => {
    stopped = true;
    page.removeEventListener("visibilitychange", ask);
    if (lock && !lock.released) lock.release().catch(() => {});
  };
}
