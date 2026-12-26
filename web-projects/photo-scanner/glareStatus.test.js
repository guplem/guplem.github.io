import { expect, test } from "bun:test";
import { changedShare, glareMessage } from "./glareStatus.js";

test("each reason to stay off has its own explanation", () => {
  const lines = ["skipped", "none", "maybe", "document", "wide", "manual"].map((reason) => glareMessage(false, { reason, share: 0.03 }, null));
  expect(new Set(lines).size).toBe(6);
  for (const line of lines) expect(line).toStartWith("Off, because");
  expect(lines[2]).toContain("about 3%");
});
test("on says how much it changes, and warns when it changes nothing", () => {
  expect(glareMessage(true, { reason: "found" }, 0.042)).toBe("On, because glare was found. It changes about 4% of the picture.");
  expect(glareMessage(true, { reason: "manual" }, 0)).toContain("Raise Sensitivity");
  expect(glareMessage(true, { reason: "manual" }, null)).toBe("On.");
});
test("changedShare counts the pixels past the tolerance", () => {
  expect(changedShare([0, 0, 0, 255, 9, 9, 9, 255], [0, 3, 0, 255, 9, 30, 9, 255])).toBe(0.5);
});
