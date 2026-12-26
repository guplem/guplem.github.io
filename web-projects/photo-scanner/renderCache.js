// Keeps the last previews, so the "without glare" view and a visited image show at once.

export const renderKey = (id, options) => JSON.stringify([id, options]);

/** Drops the entry that was used longest ago, and closes its bitmap. */
export function createRenderCache(limit) {
  const entries = new Map();
  return {
    get(key) {
      const bitmap = entries.get(key);
      if (!bitmap) return null;
      entries.delete(key);
      entries.set(key, bitmap);
      return bitmap;
    },
    set(key, bitmap) {
      if (entries.get(key) !== bitmap) entries.get(key)?.close();
      entries.delete(key);
      entries.set(key, bitmap);
      while (entries.size > limit) {
        const [oldest, old] = entries.entries().next().value;
        entries.delete(oldest);
        old.close();
      }
    },
    clear() {
      for (const bitmap of entries.values()) bitmap.close();
      entries.clear();
    },
  };
}
