module.exports=(req,res)=>{
 res.setHeader("Cache-Control","no-store");
 res.setHeader("Set-Cookie","cloudzet_owner_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0");
 res.statusCode=200;res.setHeader("Content-Type","application/json");res.end(JSON.stringify({signedOut:true}));
};