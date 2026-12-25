import {createHash,randomBytes,scrypt as scryptCallback,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
import {deleteCookie,getCookie,getRequestHeader,setCookie,setResponseHeader} from "@tanstack/react-start/server";
import {getDb} from "@/lib/db.server";
const scrypt=promisify(scryptCallback),COOKIE="plum_session",ADMIN_EMAIL="sibandanondumiso10@gmail.com",QUESTION="What was the name of your first school?";
const digest=(v:string)=>createHash("sha256").update(v).digest(),makeToken=()=>randomBytes(32).toString("hex");
async function hashSecret(v:string){const salt=randomBytes(16),key=await scrypt(v,salt,64) as Buffer;return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`}
async function verifySecret(v:string,stored:string|null){if(!stored)return false;const [scheme,salt,key]=stored.split("$");if(scheme!=="scrypt"||!salt||!key)return false;const expected=Buffer.from(key,"hex"),actual=await scrypt(v,Buffer.from(salt,"hex"),expected.length) as Buffer;return expected.length===actual.length&&timingSafeEqual(expected,actual)}
const cleanAnswer=(v:string)=>v.normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase("en-ZA");
function setSession(t:string){setCookie(COOKIE,t,{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:2592000})}
async function issueSession(sql:any,id:string){const t=makeToken();await sql`insert into public.plum_sessions(user_id,token_hash,expires_at,user_agent) values(${id}::uuid,${digest(t)},now()+interval '30 days',${(getRequestHeader("user-agent")??"").slice(0,500)})`;setSession(t)}
async function assertNotLocked(u:any){if(u?.pin_locked_until&&new Date(String(u.pin_locked_until)).getTime()>Date.now())throw new Error("Too many attempts. Please wait 15 minutes and try again.")}
async function failed(sql:any,id:string){await sql`update public.plum_users set failed_pin_attempts=failed_pin_attempts+1,pin_locked_until=case when failed_pin_attempts>=4 then now()+interval '15 minutes' else pin_locked_until end where id=${id}::uuid`}
async function clear(sql:any,id:string){await sql`update public.plum_users set failed_pin_attempts=0,pin_locked_until=null where id=${id}::uuid`}
export async function adminAccess(input:{mode:"setup"|"login";email:string;pin:string;recoveryAnswer?:string|undefined;setupCode?:string|undefined}){
 setResponseHeader("Cache-Control","no-store");if(input.email.trim().toLowerCase()!==ADMIN_EMAIL)throw new Error("This email is not the designated PLUM TV administrator.");
 const sql=getDb();
 if(input.mode==="setup"){
  const setupCode=process.env["PLUM_ADMIN_SETUP_CODE"];
  if(!setupCode||!input.setupCode||input.setupCode!==setupCode)throw new Error("Enter the private first-time administrator setup code.");
  if(!input.recoveryAnswer||input.recoveryAnswer.trim().length<2||input.recoveryAnswer.length>120)throw new Error("Enter your recovery answer.");
  const ph=await hashSecret(input.pin),ah=await hashSecret(cleanAnswer(input.recoveryAnswer));
  const id=await sql.begin(async(tx:any)=>{
   await tx`select pg_advisory_xact_lock(hashtext('plum-tv-first-admin-setup'))`;
   const admins=await tx`select count(*)::int as n from public.plum_user_roles where role='admin'`;
   if(Number(admins[0]?.n??0)>0)throw new Error("Administrator setup is already complete. Please sign in.");
   const existing=await tx`select id,disabled_at from public.plum_users where email_normalized=${ADMIN_EMAIL} limit 1`;
   if(existing[0]?.["disabled_at"])throw new Error("This administrator account is disabled.");
   let uid:string;
   if(existing[0]){uid=String(existing[0]["id"]);await tx`update public.plum_users set admin_pin_hash=${ph},recovery_answer_hash=${ah},email_verified_at=coalesce(email_verified_at,now()),updated_at=now() where id=${uid}::uuid`}
   else{const rows=await tx`insert into public.plum_users(email,display_name,email_verified_at,admin_pin_hash,recovery_answer_hash) values(${ADMIN_EMAIL},'PLUM TV Administrator',now(),${ph},${ah}) returning id`;uid=String(rows[0].id)}
   await tx`insert into public.plum_user_roles(user_id,role) values(${uid}::uuid,'admin') on conflict do nothing`;return uid;
  });
  await issueSession(sql,id);return{signedIn:true,setupComplete:true};
 }
 const rows=await sql`select id,admin_pin_hash,disabled_at,failed_pin_attempts,pin_locked_until from public.plum_users where email_normalized=${ADMIN_EMAIL} limit 1`,u=rows[0];
 if(!u||u["disabled_at"])throw new Error("Administrator account is not set up yet. Choose First-time admin setup.");
 await assertNotLocked(u);const role=await sql`select 1 from public.plum_user_roles where user_id=${u["id"]}::uuid and role='admin' limit 1`;
 if(!role[0]||!await verifySecret(input.pin,(u["admin_pin_hash"] as string|null)??null)){await failed(sql,String(u["id"]));throw new Error("Administrator email or PIN is incorrect.")}
 await clear(sql,String(u["id"]));await issueSession(sql,String(u["id"]));return{signedIn:true,setupComplete:true};
}
export async function recoverAdminPin(input:{email:string;recoveryAnswer:string;newPin:string}){
 setResponseHeader("Cache-Control","no-store");if(input.email.trim().toLowerCase()!==ADMIN_EMAIL)throw new Error("Recovery details are incorrect.");
 const sql=getDb(),rows=await sql`select id,recovery_answer_hash,disabled_at,failed_pin_attempts,pin_locked_until from public.plum_users where email_normalized=${ADMIN_EMAIL} limit 1`,u=rows[0];
 if(!u||u["disabled_at"])throw new Error("Recovery details are incorrect.");await assertNotLocked(u);
 const role=await sql`select 1 from public.plum_user_roles where user_id=${u["id"]}::uuid and role='admin' limit 1`;
 if(!role[0]||!await verifySecret(cleanAnswer(input.recoveryAnswer),(u["recovery_answer_hash"] as string|null)??null)){await failed(sql,String(u["id"]));throw new Error("Recovery details are incorrect.")}
 const ph=await hashSecret(input.newPin);await sql`update public.plum_users set admin_pin_hash=${ph},failed_pin_attempts=0,pin_locked_until=null,updated_at=now() where id=${u["id"]}::uuid`;
 await sql`update public.plum_sessions set revoked_at=now() where user_id=${u["id"]}::uuid and revoked_at is null`;await issueSession(sql,String(u["id"]));return{pinReset:true};
}
export async function getPlumSession(){
 setResponseHeader("Cache-Control","no-store");const raw=getCookie(COOKIE);if(!raw||!/^[a-f0-9]{64}$/.test(raw))return null;
 const sql=getDb(),rows=await sql`select u["id"],u.email,u.display_name,true as is_admin from public.plum_sessions s join public.plum_users u on u["id"]=s.user_id join public.plum_user_roles r on r.user_id=u["id"] and r.role='admin' where s.token_hash=${digest(raw)} and s.revoked_at is null and s.expires_at>now() and u["disabled_at"] is null limit 1`;
 if(!rows[0]){deleteCookie(COOKIE,{path:"/",secure:true,sameSite:"lax"});return null}await sql`update public.plum_sessions set last_seen_at=now() where token_hash=${digest(raw)}`;return rows[0];
}
export async function signOutPlumAccount(){const raw=getCookie(COOKIE);if(raw&&/^[a-f0-9]{64}$/.test(raw))await getDb()`update public.plum_sessions set revoked_at=now() where token_hash=${digest(raw)} and revoked_at is null`;deleteCookie(COOKIE,{path:"/",secure:true,sameSite:"lax"});setResponseHeader("Cache-Control","no-store");return{signedOut:true}}

export async function registerPlumAccount(){throw new Error("Email registration is paused. Use phone and PIN.");}
export async function verifyPlumEmail(){throw new Error("Email verification is disabled.");}
export async function signInPlumAccount(){throw new Error("Use administrator email and PIN.");}
export async function requestPlumPasswordReset(){throw new Error("Use the administrator recovery question.");}
export async function resetPlumPassword(){throw new Error("Password reset is paused.");}
export async function startGooglePlumOAuth(){throw new Error("Google sign-in is disabled.");}
export async function finishGooglePlumOAuth(){throw new Error("Google sign-in is disabled.");}
