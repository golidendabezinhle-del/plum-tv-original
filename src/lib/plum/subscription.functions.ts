import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {getDb} from "@/lib/db.server";
import {getPlumSession} from "./auth.server";
import {requirePlumAuth} from "@/integrations/plum/auth-middleware";import {getAllTermuxMovies} from "./catalog.functions";

const plans={R10_14D:{amount:1000,days:14,label:"14 days"},R20_30D:{amount:2000,days:30,label:"30 days"}} as const;
function paystackSecret(){const key=process.env["PAYSTACK_SECRET_KEY"];if(!key)throw new Error("PLUM payments are not activated yet. Payment processing is not configured.");return key}
function appUrl(){const value=process.env["PLUM_APP_URL"];if(!value)throw new Error("PLUM_APP_URL is not configured.");return new URL(value)}
export const getMyPlumSubscription=createServerFn({method:"GET"}).middleware([requirePlumAuth]).handler(async({context})=>{const userId=context.plumUser["id"] as string;const rows=await getDb()`select id,plan_code,status,starts_at,ends_at from public.plum_subscriptions where user_id=${userId}::uuid and status='active' and ends_at>now() order by ends_at desc limit 1`;return rows[0]??null});
export const startPlumPayment=createServerFn({method:"POST"}).middleware([requirePlumAuth]).inputValidator((v:unknown)=>z.object({planCode:z.enum(["R10_14D","R20_30D"]),billingEmail:z.string().email().max(254).optional()}).parse(v)).handler(async({data,context})=>{
 const secret=paystackSecret();const callbackUrl=new URL("/subscription/return",appUrl()).href;const userId=context.plumUser["id"] as string;const email=String(context.plumUser["email"]??data.billingEmail??"").trim().toLowerCase();if(!email)throw new Error("Enter an email address for your Paystack receipt.");const plan=plans[data.planCode];const reference=`PLUM-${crypto.randomUUID()}`;const sql=getDb();
 const subscriptions=await sql`insert into public.plum_subscriptions(user_id,plan_code,amount_cents,status) values(${userId}::uuid,${data.planCode},${plan.amount},'pending') returning id`;const subscriptionId=subscriptions[0]?.["id"] as string|undefined;if(!subscriptionId)throw new Error("Could not create your PLUM subscription record.");
 await sql`insert into public.plum_payments(user_id,subscription_id,reference,amount_cents,currency,status) values(${userId}::uuid,${subscriptionId}::uuid,${reference},${plan.amount},'ZAR','initialized')`;
 const response=await fetch("https://api.paystack.co/transaction/initialize",{method:"POST",headers:{Authorization:`Bearer ${secret}`,"Content-Type":"application/json"},body:JSON.stringify({email,amount:plan.amount,currency:"ZAR",reference,callback_url:callbackUrl,metadata:{user_id:userId,subscription_id:subscriptionId,plan_code:data.planCode}}),signal:AbortSignal.timeout(15000)});
 const payload=await response.json() as {status?:boolean;message?:string;data?:{authorization_url?:string;reference?:string}};
 if(!response.ok||payload.status!==true||!payload.data?.authorization_url){await sql`update public.plum_payments set status='failed',provider_response=${JSON.stringify(payload)}::jsonb where reference=${reference}`;await sql`update public.plum_subscriptions set status='failed' where id=${subscriptionId}::uuid`;throw new Error(payload.message??"Paystack could not start this payment.")}
 await sql`update public.plum_payments set provider_response=${JSON.stringify(payload)}::jsonb where reference=${reference}`;return {authorizationUrl:payload.data.authorization_url,reference};
});
export const verifyPlumPayment=createServerFn({method:"POST"}).middleware([requirePlumAuth]).inputValidator((v:unknown)=>z.object({reference:z.string().min(1).max(120)}).parse(v)).handler(async({data,context})=>{
 const secret=paystackSecret();const userId=context.plumUser["id"] as string;const rows=await getDb()`select p.id,p.subscription_id,p.amount_cents,p.currency,p.status,s.plan_code from public.plum_payments p join public.plum_subscriptions s on s.id=p.subscription_id where p.reference=${data.reference} and p.user_id=${userId}::uuid limit 1`;const payment=rows[0];if(!payment)throw new Error("This payment reference does not belong to your account.");if(payment["status"]==="verified")return {verified:true};
 const response=await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(data.reference)}`,{headers:{Authorization:`Bearer ${secret}`},signal:AbortSignal.timeout(15000)});const payload=await response.json() as {status?:boolean;message?:string;data?:{status?:string;amount?:number;currency?:string;reference?:string}};const plan=plans[payment["plan_code"] as keyof typeof plans];
 const valid=response.ok&&payload.status===true&&payload.data?.status==="success"&&payload.data.amount===Number(payment["amount_cents"])&&payload.data.currency===payment["currency"]&&payload.data.reference===data.reference;if(!valid)throw new Error(payload.message??"Paystack has not confirmed this payment. Your subscription remains inactive.");
 const sql=getDb();await sql.begin(async tx=>{await tx`update public.plum_subscriptions set status='expired' where user_id=${userId}::uuid and status='active'`;await tx`update public.plum_payments set status='verified',verified_at=now(),provider_response=${JSON.stringify(payload)}::jsonb where id=${payment["id"]}::uuid`;await tx`update public.plum_subscriptions set status='active',starts_at=now(),ends_at=now()+${plan.days}*interval '1 day',payment_reference=${data.reference} where id=${payment["subscription_id"]}::uuid`;});return {verified:true,endsInDays:plan.days};
});
export const canAccessPlumTitle=createServerFn({method:"GET"}).inputValidator((v:unknown)=>z.object({titleId:z.string().min(1).max(200)}).parse(v)).handler(async({data})=>{
 let releaseYear=0;
 if(/^[0-9a-f-]{36}$/i.test(data.titleId)){const rows=await getDb()`select release_year from public.plum_titles where id=${data.titleId}::uuid and is_published=true limit 1`;if(!rows[0])return false;releaseYear=Number(rows[0]["release_year"]??0);}
 else if(data.titleId.startsWith("termux-")){const item=(await getAllTermuxMovies()).find(t=>t.id===data.titleId);if(!item)return false;releaseYear=item.release_year??0;}
 else return false;
 if(releaseYear<2025)return true;
 const session=await getPlumSession();if(!session)return false;
 const active=await getDb()`select id from public.plum_subscriptions where user_id=${session["id"]}::uuid and status='active' and ends_at>now() limit 1`;return Boolean(active[0]);
});
