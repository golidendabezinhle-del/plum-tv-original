import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
const pin=z.string().regex(/^\d{6}$/,"PIN must be exactly six digits.");
export const adminPinAccess=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({mode:z.enum(["setup","login"]),email:z.string().email().max(254),pin,recoveryAnswer:z.string().max(120).optional(),setupCode:z.string().min(24).max(128).optional()}).parse(v)).handler(async({data})=>{const auth=await import("./auth.server");return auth.adminAccess(data)});
export const recoverAdminPin=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({email:z.string().email().max(254),recoveryAnswer:z.string().min(2).max(120),newPin:pin}).parse(v)).handler(async({data})=>{const auth=await import("./auth.server");return auth.recoverAdminPin(data)});
export const currentPlumSession=createServerFn({method:"GET"}).handler(async()=>{const auth=await import("./auth.server");return auth.getPlumSession()});
export const logoutPlum=createServerFn({method:"POST"}).handler(async()=>{const auth=await import("./auth.server");return auth.signOutPlumAccount()});
