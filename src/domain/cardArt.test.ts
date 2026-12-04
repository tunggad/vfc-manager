import { describe, expect, it } from "vitest";
import { artPrompt, imageFromCompletion, parseLoveAnswer } from "./cardArt";
import { VFC_KITS } from "./jersey";

describe("card art prompts", () => {
  it("describes the jersey without asking for logos", () => {
    const p = artPrompt({ kind: "player", label: "Messi · Argentina", primary: "#75aadb", secondary: "#ffffff", pattern: "stripes", number: 10 });
    expect(p).toContain("#75aadb");
    expect(p).toContain("vertical stripes");
    expect(p).toContain("number 10");
    expect(p).toMatch(/no crests, logos/);
    expect(artPrompt({ ...VFC_KITS.red })).toContain("VFC");
  });
  it("parses a text model's JSON answer, also inside fences", () => {
    expect(parseLoveAnswer('```json\n{"kind":"club","label":"Sevilla","primary":"#ffffff","secondary":"#d4021d","pattern":"solid","number":null}\n```')).toMatchObject({
      label: "Sevilla",
    });
    expect(parseLoveAnswer('{"kind":"none"}')).toBeNull();
    expect(parseLoveAnswer("sorry")).toBeNull();
    expect(parseLoveAnswer("{broken")).toBeNull();
  });
  it("reads the image of a completion", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString("base64");
    const res = imageFromCompletion({ choices: [{ message: { content: "", images: [{ type: "image_url", image_url: { url: `data:image/png;base64,${png}` } }] } }] });
    expect(res?.mime).toBe("image/png");
    expect(res?.data[1]).toBe(0x50);
    expect(imageFromCompletion({ choices: [{ message: { content: "no image" } }] })).toBeNull();
    expect(imageFromCompletion(null)).toBeNull();
  });
});
