const crypto = require("node:crypto");
const COOKIE="cloudzet_owner_session";
module.exports=(req,res)=>{
 res.setHeader("Cache-Control","no-store");res.setHeader("Content-Type","application/json");
 const fail=()=>{res.statusCode=401;res.end(JSON.stringify({authenticated:false}));};
 const raw=(req.headers.cookie||"").split(";").map(v=>v.trim()).find(v=>v.startsWith(COOKIE+"="))?.slice(COOKIE.length+1);
 const secret=process.env.SESSION_SECRET,email=process.env.OWNER_EMAIL;
 if(!raw||!secret||!email)return fail();
 const [payload,sig]=raw.split(".");if(!payload||!sig)return fail();
 const expected=crypto.createHmac("sha256",secret).update(payload).digest();
 let actual;try{actual=Buffer.from(sig,"base64url")}catch{return fail()}
 if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return fail();
 let data;try{data=JSON.parse(Buffer.from(payload,"base64url").toString())}catch{return fail()}
 if(data.sub!==email.trim().toLowerCase()||!Number.isFinite(data.exp)||data.exp<=Math.floor(Date.now()/1000))return fail();
 res.statusCode=200;res.end(JSON.stringify({authenticated:true}));
};