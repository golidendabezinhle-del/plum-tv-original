import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
const pin=z.string().regex(/^\d{6}$/,"PIN must be exactly six digits.");
export const adminPinAccess=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({mode:z.enum(["setup","login"]),email:z.string().email().max(254),pin,recoveryAnswer:z.string().max(120).optional(),setupCode:z.string().min(24).max(128).optional()}).parse(v)).handler(async({data})=>{const auth=await import("./auth.server");return auth.adminAccess(data)});
export const recoverAdminPin=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({email:z.string().email().max(254),recoveryAnswer:z.string().min(2).max(120),newPin:pin}).parse(v)).handler(async({data})=>{const auth=await import("./auth.server");return auth.recoverAdminPin(data)});
export const currentPlumSession=createServerFn({method:"GET"}).handler(async()=>{const auth=await import("./auth.server");return auth.getPlumSession()});
export const logoutPlum=createServerFn({method:"POST"}).handler(async()=>{const auth=await import("./auth.server");return auth.signOutPlumAccount()});

const email=z.string().email().max(254);
export const registerPlum=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({email,password:z.string().min(1).max(1024),displayName:z.string().max(80).optional()}).parse(v)).handler(async()=>{throw new Error("Email/password registration is paused. Use phone and PIN for viewers.")});
export const verifyPlum=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({token:z.string()}).parse(v)).handler(async()=>{throw new Error("Email verification is not used in the current PLUM sign-in.")});
export const loginPlum=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({email,password:z.string().min(1).max(1024)}).parse(v)).handler(async()=>{throw new Error("Use your PLUM administrator email and PIN, or viewer phone and PIN.")});
export const requestPlumReset=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({email}).parse(v)).handler(async()=>{throw new Error("Use the recovery question to reset your PLUM administrator PIN.")});
export const resetPlum=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({token:z.string(),password:z.string().min(1)}).parse(v)).handler(async()=>{throw new Error("Password reset is paused. Use your PLUM recovery question.")});
export const startGooglePlum=createServerFn({method:"POST"}).handler(async()=>{throw new Error("Google sign-in is disabled for PLUM TV.")});
export const finishGooglePlum=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({code:z.string(),state:z.string()}).parse(v)).handler(async()=>{throw new Error("Google sign-in is disabled for PLUM TV.")});

const email=z.string().email().max(254);
export const registerPlum=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({email,password:z.string().min(1).max(1024),displayName:z.string().max(80).optional()}).parse(v)).handler(async()=>{throw new Error("Email/password registration is paused. Use phone and PIN for viewers.")});
export const verifyPlum=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({token:z.string()}).parse(v)).handler(async()=>{throw new Error("Email verification is disabled.")});
export const loginPlum=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({email,password:z.string().min(1).max(1024)}).parse(v)).handler(async()=>{throw new Error("Use administrator email and PIN, or viewer phone and PIN.")});
export const requestPlumReset=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({email}).parse(v)).handler(async()=>{throw new Error("Use the administrator recovery question.")});
export const resetPlum=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({token:z.string(),password:z.string().min(1)}).parse(v)).handler(async()=>{throw new Error("Password reset is paused. Use your recovery question.")});
export const startGooglePlum=createServerFn({method:"POST"}).handler(async()=>{throw new Error("Google sign-in is disabled for PLUM TV.")});
export const finishGooglePlum=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({code:z.string(),state:z.string()}).parse(v)).handler(async()=>{throw new Error("Google sign-in is disabled for PLUM TV.")});
