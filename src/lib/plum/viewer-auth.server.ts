import {createHash,randomBytes,scrypt as scryptCallback,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
import {deleteCookie,getCookie,setCookie,setResponseHeader,getRequestHeader} from "@tanstack/react-start/server";
import {getDb} from "@/lib/db.server";
import {viewerIdentity} from "./viewer-auth";

const scrypt=promisify(scryptCallback);
const COOKIE="plum_viewer_session";
const digest=(v:string)=>createHash("sha256").update(v).digest();
async function hashPin(pin:string){const salt=randomBytes(16);const key=await scrypt(pin,salt,64) as Buffer;return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`}
async function verifyPin(pin:string,stored:string|null){if(!stored)return false;const [scheme,salt,key]=stored.split("$");if(scheme!=="scrypt"||!salt||!key)return false;const expected=Buffer.from(key,"hex");const actual=await scrypt(pin,Buffer.from(salt,"hex"),expected.length) as Buffer;return expected.length===actual.length&&timingSafeEqual(expected,actual)}
function setViewerSession(token:string){setCookie(COOKIE,token,{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:60*60*24*30})}

export async function authenticateViewer(input:{phone:string;pin:string;signup:boolean}){
  setResponseHeader("Cache-Control","no-store");
  const sql=getDb();
  if(input.signup){
    const hash=await hashPin(input.pin);
    const rows=await sql`insert into public.plum_users(email,phone_e164,phone_password_hash,display_name)
      values(null,${input.phone},${hash},'') on conflict(phone_e164) where phone_e164 is not null do nothing returning id`;
    if(!rows[0])throw new Error("An account already exists for this phone number. Sign in instead.");
    await sql`insert into public.plum_analytics_events(user_id,event_name,metadata) values(${rows[0]["id"]}::uuid,'viewer_signup','{}'::jsonb)`;
    const token=randomBytes(32).toString("hex");
    await sql`insert into public.plum_sessions(user_id,token_hash,expires_at,user_agent)
      values(${rows[0]["id"]}::uuid,${digest(token)},now()+interval '30 days',${(getRequestHeader("user-agent")??"").slice(0,500)})`;
    setViewerSession(token);
    return{phone:input.phone};
  }

  const rows=await sql`select id,phone_password_hash,disabled_at,failed_pin_attempts,pin_locked_until
    from public.plum_users where phone_e164=${input.phone} limit 1`;
  const user=rows[0];
  if(!user)throw new Error("Phone number or PIN is incorrect.");
  if(user["pin_locked_until"] && new Date(String(user["pin_locked_until"])).getTime()>Date.now())
    throw new Error("Too many incorrect PIN attempts. Please wait 15 minutes and try again.");
  const valid=Boolean(!user["disabled_at"]&&await verifyPin(input.pin,(user["phone_password_hash"] as string|null)??null));
  if(!valid){
    if(user)await sql`update public.plum_users set
      failed_pin_attempts=failed_pin_attempts+1,
      pin_locked_until=case when failed_pin_attempts>=4 then now()+interval '15 minutes' else pin_locked_until end
      where id=${user["id"]}::uuid`;
    throw new Error("Phone number or PIN is incorrect.");
  }
  await sql`update public.plum_users set failed_pin_attempts=0,pin_locked_until=null where id=${user["id"]}::uuid`;
  await sql`insert into public.plum_analytics_events(user_id,event_name,metadata) values(${user["id"]}::uuid,'viewer_signin','{}'::jsonb)`;
  const token=randomBytes(32).toString("hex");
  await sql`insert into public.plum_sessions(user_id,token_hash,expires_at,user_agent)
    values(${user["id"]}::uuid,${digest(token)},now()+interval '30 days',${(getRequestHeader("user-agent")??"").slice(0,500)})`;
  setViewerSession(token);
  return{phone:input.phone};
}

export async function readViewer(logout=false){
  setResponseHeader("Cache-Control","no-store");
  const token=getCookie(COOKIE);
  if(!token||!/^[a-f0-9]{64}$/.test(token))return null;
  const sql=getDb();
  if(logout){
    await sql`update public.plum_sessions set revoked_at=now() where token_hash=${digest(token)} and revoked_at is null`;
    deleteCookie(COOKIE,{path:"/",secure:true,sameSite:"lax"});
    return null;
  }
  const rows=await sql`select u.phone_e164 from public.plum_sessions s
    join public.plum_users u on u.id=s.user_id
    where s.token_hash=${digest(token)} and s.revoked_at is null and s.expires_at>now()
      and u.disabled_at is null limit 1`;
  if(!rows[0]){deleteCookie(COOKIE,{path:"/",secure:true,sameSite:"lax"});return null}
  return viewerIdentity.parse({phone:rows[0]["phone_e164"]});
}
