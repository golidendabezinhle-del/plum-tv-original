const crypto = require("node:crypto");
const COOKIE = "cloudzet_owner_session";
const json = (res, status, body) => { res.setHeader("Cache-Control","no-store"); res.setHeader("Content-Type","application/json"); res.statusCode=status; res.end(JSON.stringify(body)); };
const cookie = (req) => (req.headers.cookie || "").split(";").map(v=>v.trim()).find(v=>v.startsWith(COOKIE+"="))?.slice(COOKIE.length+1);
module.exports = (req,res) => {
 if(req.method!=="POST") return json(res,405,{error:"Method not allowed."});
 const origin=req.headers.origin, host=req.headers.host;
 if(origin){try{if(new URL(origin).host!==host)return json(res,403,{error:"Request origin not allowed."});}catch{return json(res,403,{error:"Request origin not allowed."});}}
 const {OWNER_EMAIL,OWNER_PASSWORD_HASH,OWNER_PASSWORD_SALT,SESSION_SECRET}=process.env;
 if(!OWNER_EMAIL||!OWNER_PASSWORD_HASH||!OWNER_PASSWORD_SALT||!SESSION_SECRET) return json(res,503,{error:"Owner sign-in is not configured yet. Contact the system owner."});
 let body=req.body;
 if(typeof body==="string"){try{body=JSON.parse(body)}catch{return json(res,400,{error:"Invalid request."})}}
 const email=String(body?.email||"").trim().toLowerCase(), password=String(body?.password||"");
 if(!email||!password||password.length>256) return json(res,400,{error:"Enter your owner email and password."});
 const candidate=crypto.pbkdf2Sync(password,OWNER_PASSWORD_SALT,310000,32,"sha256").toString("hex");
 const a=Buffer.from(candidate,"hex"), b=Buffer.from(OWNER_PASSWORD_HASH,"hex");
 const passOK=a.length===b.length&&crypto.timingSafeEqual(a,b);
 const emailOK=email===OWNER_EMAIL.trim().toLowerCase();
 if(!passOK||!emailOK) return json(res,401,{error:"Email or password is incorrect."});
 const payload=Buffer.from(JSON.stringify({sub:email,exp:Math.floor(Date.now()/1000)+6*60*60})).toString("base64url");
 const sig=crypto.createHmac("sha256",SESSION_SECRET).update(payload).digest("base64url");
 res.setHeader("Set-Cookie",COOKIE+"="+payload+"."+sig+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=21600");
 return json(res,200,{authenticated:true});
};