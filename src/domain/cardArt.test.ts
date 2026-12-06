import { describe, expect, it } from "vitest";
import { artPrompt, imageFromCompletion, parseLoveAnswer } from "./cardArt";
import { VFC_KITS } from "./jersey";

describe("card art prompts", () => {
  it("names the real kit and asks to keep the face", () => {
    const p = artPrompt({ kind: "player", label: "Messi · Argentina", primary: "#75aadb", secondary: "#ffffff", pattern: "stripes", number: 10 });
    expect(p).toContain("current home jersey of the Argentina national football team");
    expect(p).toContain("the shirt Messi wears");
    expect(artPrompt({ kind: "player", label: "Haaland · Manchester City", primary: "#6cabdd", secondary: "#ffffff", pattern: "solid", number: 9 })).toContain(
      "home jersey of Manchester City, with the club crest",
    );
    expect(p).toContain("number 10");
    expect(p).toContain("vertical stripes");
    expect(p).toMatch(/Keep the face exactly/);
    expect(p).toMatch(/Leave out sponsor names/);
    expect(p.split("\n").length).toBeGreaterThan(5);
    expect(artPrompt({ kind: "nation", label: "Việt Nam", primary: "#da251d", secondary: "#ffcd00", pattern: "solid", number: null })).toContain("Việt Nam national football team");
    expect(artPrompt({ ...VFC_KITS.red })).toContain("amateur club VFC");
  });
  it("passes the member's wish to the image model, but never over the face", () => {
    const j = { ...VFC_KITS.white };
    expect(artPrompt(j)).not.toContain("wish");
    const p = artPrompt(j, "  phong cách anime, nền sân Mỹ Đình ban đêm  ");
    expect(p).toContain("«phong cách anime, nền sân Mỹ Đình ban đêm»");
    expect(p).toMatch(/the wish wins/);
    expect(p).toMatch(/face must stay recognisably this person/);
    expect(artPrompt(j, "x".repeat(500))).toContain(`«${"x".repeat(200)}»`);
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
