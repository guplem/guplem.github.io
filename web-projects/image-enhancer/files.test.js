import { describe, expect, test } from "bun:test";
import { dataUrlToBytes, downloadName, extensionFor } from "./files.js";

describe("dataUrlToBytes", () => {
  test("decodes a base64 data URL into its bytes and type", () => {
    const { bytes, mimeType } = dataUrlToBytes("data:image/png;base64,QUJD");
    expect(mimeType).toBe("image/png");
    expect([...bytes]).toEqual([65, 66, 67]);
  });

  test("anything else gives null", () => {
    expect(dataUrlToBytes("https://cdn.example/x.png")).toBeNull();
    expect(dataUrlToBytes("data:image/png,raw")).toBeNull();
  });
});

describe("extensionFor", () => {
  test("names the usual image types", () => {
    expect(extensionFor("image/png")).toBe("png");
    expect(extensionFor("image/jpeg")).toBe("jpg");
    expect(extensionFor("image/webp")).toBe("webp");
  });
  test("an unknown type is a PNG", () => {
    expect(extensionFor("image/x-thing")).toBe("png");
  });
});

describe("downloadName", () => {
  test("keeps the photo's own name and says what was done", () => {
    expect(downloadName({ sourceName: "Holiday 2024.JPG", preset: "lighting", extension: "png" })).toBe("Holiday-2024-enhanced-lighting.png");
  });

  test("a print download names the paper and the DPI", () => {
    expect(downloadName({ sourceName: "a.jpg", preset: "print", extension: "jpg", paper: "a4", dpi: 300 })).toBe("a-enhanced-print-a4-300dpi.jpg");
  });

  test("a name with nothing usable becomes photo", () => {
    expect(downloadName({ sourceName: "???.png", preset: "enhance", extension: "png" })).toBe("photo-enhanced-enhance.png");
    expect(downloadName({ sourceName: "", preset: "enhance", extension: "png" })).toBe("photo-enhanced-enhance.png");
  });
});
