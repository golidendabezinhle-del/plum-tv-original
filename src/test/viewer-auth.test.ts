import { describe, expect, it } from "vitest";
import { normalizeViewerPhone, viewerCredentials, viewerIdentity } from "@/lib/plum/viewer-auth";

describe("viewer phone credentials", () => {
  it("normalizes South African local and international numbers to the same account", () => {
    expect(normalizeViewerPhone("068 317 7578")).toBe("+27683177578");
    expect(normalizeViewerPhone("+27 68 317 7578")).toBe("+27683177578");
    expect(normalizeViewerPhone("27683177578")).toBe("+27683177578");
  });
  it("rejects incomplete phone numbers", () => {
    expect(viewerCredentials.safeParse({phone: "068377578", secret: "Movie-secret!", signup: true}).success).toBe(false);
  });
  it("rejects short or numeric-only secrets", () => {
    for (const secret of ["1234", "1234567890", "short"]) expect(viewerCredentials.safeParse({phone: "0683177578", secret, signup: true}).success).toBe(false);
  });
  it("rejects secrets exceeding bcrypt byte limits", () => {
    expect(viewerCredentials.safeParse({phone: "0683177578", secret: "é".repeat(40), signup: true}).success).toBe(false);
  });
  it("accepts a strong secret without altering it", () => {
    expect(viewerCredentials.parse({phone: "0683177578", secret: "Movie-secret!", signup: false})).toEqual({phone: "+27683177578", secret: "Movie-secret!", signup: false});
  });
  it("returns only phone identity and strips credential fields", () => {
    expect(viewerIdentity.parse({phone: "+27683177578", token: "private", secret_hash: "private"})).toEqual({phone: "+27683177578"});
    expect(viewerIdentity.parse(null)).toBeNull();
  });
});