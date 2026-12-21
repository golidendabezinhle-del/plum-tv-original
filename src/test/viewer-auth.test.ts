import { describe, expect, it } from "vitest";
import { normalizeViewerPhone, viewerCredentials, viewerIdentity } from "@/lib/plum/viewer-auth";

describe("viewer phone and PIN credentials", () => {
  it("normalizes South African local and international numbers to the same account", () => {
    expect(normalizeViewerPhone("068 317 7578")).toBe("+27683177578");
    expect(normalizeViewerPhone("+27 68 317 7578")).toBe("+27683177578");
    expect(normalizeViewerPhone("27683177578")).toBe("+27683177578");
  });
  it("rejects incomplete phone numbers", () => {
    expect(viewerCredentials.safeParse({ phone: "068377578", secret: "1234", signup: true }).success).toBe(false);
  });
  it("accepts numeric PINs from four to eight digits", () => {
    for (const secret of ["1234", "123456", "12345678"]) {
      expect(viewerCredentials.safeParse({ phone: "0683177578", secret, signup: true }).success).toBe(true);
    }
  });
  it("rejects short, long, or non-numeric PINs", () => {
    for (const secret of ["123", "123456789", "12ab", "PIN123"]) {
      expect(viewerCredentials.safeParse({ phone: "0683177578", secret, signup: true }).success).toBe(false);
    }
  });
  it("returns only phone identity and strips credential fields", () => {
    expect(viewerIdentity.parse({ phone: "+27683177578", token: "private", pin_hash: "private" }))
      .toEqual({ phone: "+27683177578" });
    expect(viewerIdentity.parse(null)).toBeNull();
  });
});
