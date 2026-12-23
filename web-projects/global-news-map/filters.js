// Which categories a day holds, and which stories a chosen one keeps.
//
// The keys are the ones `classifyCategory` answers (ADR 0005). A story under a
// heading the page does not recognise has no key, so it gets no filter of its
// own and shows only while no filter is on.

import { classifyCategory } from "./categories.js";

/**
 * Count a day's stories by category.
 *
 * @param {Array<{category: string}>} stories
 * @returns {Array<{key: string, count: number}>} in the order the day first
 *   shows each category, so the filters read in the same order as the list
 */
export function tallyCategories(stories) {
  const counts = new Map();
  for (const story of stories ?? []) {
    const key = classifyCategory(story.category);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].map(([key, count]) => ({ key, count }));
}

/** Whether a story stays on screen. No chosen category keeps every story. */
export function matchesCategory(story, key) {
  return !key || classifyCategory(story.category) === key;
}
