import { describe, expect, it } from "vitest";
import { jerseyOrKit, luminance, matchCatalog, normalize, readJersey, STARS, TEAMS, VFC_KITS } from "./jersey";

describe("normalize", () => {
  it("drops accents, đ and punctuation", () => {
    expect(normalize("  Đội tuyển Việt Nam!! ")).toBe("doi tuyen viet nam");
    expect(normalize("Müller / Bayern-München")).toBe("muller bayern munchen");
  });
});

describe("matchCatalog", () => {
  it("finds clubs, nations and footballers in Vietnamese, German or English text", () => {
    expect(matchCatalog("Em mê Barca từ nhỏ")?.label).toBe("Barcelona");
    expect(matchCatalog("Fan cuồng đội tuyển Việt Nam")?.label).toBe("Việt Nam");
    expect(matchCatalog("Ich liebe den BVB")?.label).toBe("Borussia Dortmund");
    expect(matchCatalog("thích Quang Hải")).toMatchObject({ kind: "player", label: "Quang Hải · Việt Nam", number: 19 });
    expect(matchCatalog("Messi is the GOAT")).toMatchObject({ kind: "player", number: 10, pattern: "stripes" });
  });
  it("prefers the longest name", () => {
    expect(matchCatalog("Inter Miami")?.label).toBe("Inter Miami");
    expect(matchCatalog("Inter")?.label).toBe("Inter");
    expect(matchCatalog("Cristiano Ronaldo")?.label).toBe("Ronaldo · Portugal");
  });
  it("matches very short aliases only as the whole text", () => {
    expect(matchCatalog("MU")?.label).toBe("Manchester United");
    expect(matchCatalog("my favourite is music")).toBeNull();
    expect(matchCatalog("Ý")?.label).toBe("Italia");
  });
  it("returns null for empty or unknown text", () => {
    expect(matchCatalog("")).toBeNull();
    expect(matchCatalog("đội bóng phường tôi")).toBeNull();
  });
  it("has a team for every footballer and valid colors", () => {
    for (const s of STARS) expect(TEAMS.some((t) => t.name === s.team)).toBe(true);
    for (const t of TEAMS) {
      expect(t.primary).toMatch(/^#[0-9a-f]{6}$/i);
      expect(t.secondary).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe("readJersey", () => {
  it("accepts a well-formed AI answer and fixes small issues", () => {
    expect(readJersey({ kind: "club", label: "Sevilla", primary: "#FFFFFF", secondary: "#d4021d", pattern: "zigzag", number: 7 })).toEqual({
      kind: "club",
      label: "Sevilla",
      primary: "#ffffff",
      secondary: "#d4021d",
      pattern: "solid",
      number: 7,
    });
  });
  it("rejects missing colors, kind none and junk", () => {
    expect(readJersey({ kind: "club", label: "X", primary: "red", secondary: "#000000" })).toBeNull();
    expect(readJersey({ kind: "none" })).toBeNull();
    expect(readJersey("Barcelona")).toBeNull();
    expect(readJersey({ kind: "club", label: "X", primary: "#ffffff", secondary: "#000000", number: 150 })?.number).toBeNull();
  });
});

describe("kits", () => {
  it("falls back to the chosen VFC kit", () => {
    expect(jerseyOrKit(null, "white")).toEqual(VFC_KITS.white);
    expect(jerseyOrKit(null, "red").primary).toBe("#d7141a");
    expect(luminance("#ffffff")).toBeCloseTo(1);
    expect(luminance("#000000")).toBe(0);
  });
});
