import { describe, expect, it } from "vitest";
import "../../../../src/panels/lovelace/cards/hui-iframe-card";

const cardSize = (aspect_ratio?: string): number => {
  const card = document.createElement("hui-iframe-card");
  card.setConfig({
    type: "iframe",
    url: "https://example.com",
    aspect_ratio,
  });
  return card.getCardSize();
};

describe("hui-iframe-card getCardSize", () => {
  it.each([
    [undefined, 3],
    ["50%", 3],
    ["75%", 4],
    ["16:9", 3.25],
    ["16x9", 3.25],
    ["4:3", 4],
    ["2", 3],
  ])("sizes an aspect ratio of %s as %s", (aspectRatio, size) => {
    expect(cardSize(aspectRatio)).toBe(size);
  });

  it("falls back to the default size for an invalid aspect ratio", () => {
    expect(cardSize("wide")).toBe(3);
  });
});
