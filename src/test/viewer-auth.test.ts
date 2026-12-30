import {describe,expect,it} from "vitest";
import {normalizeViewerPhone,viewerCredentials,viewerIdentity} from "@/lib/plum/viewer-auth";

describe("PLUM phone and PIN credentials",()=>{
  it("normalizes South African phone formats",()=>{
    expect(normalizeViewerPhone("068 317 7578")).toBe("+27683177578");
    expect(normalizeViewerPhone("+27 68 317 7578")).toBe("+27683177578");
    expect(normalizeViewerPhone("27683177578")).toBe("+27683177578");
  });
  it("rejects incomplete phone numbers",()=>{
    expect(viewerCredentials.safeParse({phone:"068377578",pin:"123456",signup:true}).success).toBe(false);
  });
  it("requires exactly six numeric PIN digits",()=>{
    for(const pin of ["1234","12345","1234567","abcdef","12345a"])expect(viewerCredentials.safeParse({phone:"0683177578",pin,signup:true}).success).toBe(false);
    expect(viewerCredentials.safeParse({phone:"0683177578",pin:"123456",signup:true}).success).toBe(true);
  });
  it("normalizes phone numbers while retaining the PIN",()=>{
    expect(viewerCredentials.parse({phone:"0683177578",pin:"246810",signup:false})).toEqual({phone:"+27683177578",pin:"246810",signup:false});
  });
  it("returns only phone identity and strips credentials",()=>{
    expect(viewerIdentity.parse({phone:"+27683177578",pin:"private",secret_hash:"private"})).toEqual({phone:"+27683177578"});
    expect(viewerIdentity.parse(null)).toBeNull();
  });
});