import { describe, expect, it } from "vitest";
import { generateInviteCode, hashInviteCode, normalizeInviteCode } from "./invite";

describe("invite codes", () => {
  it("has the format XXXX-XXXX without ambiguous characters", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateInviteCode();
      expect(code).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    }
  });

  it("normalizes user input before hashing", () => {
    expect(normalizeInviteCode(" k7qm 3xrp ")).toBe("K7QM-3XRP");
    expect(hashInviteCode("k7qm3xrp")).toBe(hashInviteCode("K7QM-3XRP"));
  });
});
