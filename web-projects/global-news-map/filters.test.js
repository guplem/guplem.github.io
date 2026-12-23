import { describe, expect, test } from "bun:test";
import { matchesCategory, tallyCategories } from "./filters.js";

const story = (category) => ({ id: category || "none", category });

describe("tallyCategories", () => {
  test("counts each category, in the order the day first shows it", () => {
    const day = [story("Law and crime"), story("Sports"), story("Law and crime")];
    expect(tallyCategories(day)).toEqual([
      { key: "law", count: 2 },
      { key: "sports", count: 1 },
    ]);
  });

  // Two spellings of one heading are one category, or the row shows it twice.
  test("joins the spellings that mean one category", () => {
    const day = [story("Law and crime"), story("LAW AND CRIME")];
    expect(tallyCategories(day)).toEqual([{ key: "law", count: 2 }]);
  });

  test("leaves out a heading the page does not recognise", () => {
    expect(tallyCategories([story("Zzz unheard of"), story("")])).toEqual([]);
    expect(tallyCategories(undefined)).toEqual([]);
  });
});

describe("matchesCategory", () => {
  test("lets every story through when nothing is chosen", () => {
    expect(matchesCategory(story("Sports"), null)).toBe(true);
    expect(matchesCategory(story(""), null)).toBe(true);
  });

  test("keeps only the chosen category", () => {
    expect(matchesCategory(story("Sports"), "sports")).toBe(true);
    expect(matchesCategory(story("Law and crime"), "sports")).toBe(false);
    expect(matchesCategory(story("Zzz unheard of"), "sports")).toBe(false);
  });
});
