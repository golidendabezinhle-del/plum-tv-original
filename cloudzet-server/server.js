import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { DatabaseSync } from 'node:sqlite';

const app=express(), PORT=Number(process.env.PORT||8080), HOST=process.env.HOST||'0.0.0.0';
const DB=process.env.DATABASE_PATH||path.join(process.env.HOME||'.','.local/share/cloudzet/cloudzet.sqlite');
const EMAIL=String(process.env.OWNER_EMAIL||'').trim().toLowerCase(), HASH=process.env.OWNER_PASSWORD_HASH||'', SECRET=process.env.SESSION_SECRET||'';
const ORIGIN=(process.env.DASHBOARD_ORIGIN||'').replace(/\/$/,'');
if(!EMAIL||!/^pbkdf2\$\d+\$[a-f0-9]+\$[a-f0-9]+$/i.test(HASH)||SECRET.length<32||!/^https:\/\//i.test(ORIGIN)){console.error('Set OWNER_EMAIL, PBKDF2 OWNER_PASSWORD_HASH, SESSION_SECRET (32+ chars), and HTTPS DASHBOARD_ORIGIN.');process.exit(1);}
fs.mkdirSync(path.dirname(DB),{recursive:true,mode:0o700}); const db=new DatabaseSync(DB);
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;');
db.exec(`
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,token_hash TEXT UNIQUE NOT NULL,created_at TEXT NOT NULL,expires_at TEXT NOT NULL,revoked_at TEXT,ip_hash TEXT);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS login_attempts(id INTEGER PRIMARY KEY,identity TEXT NOT NULL,attempted_at INTEGER NOT NULL,succeeded INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS login_attempts_idx ON login_attempts(identity,attempted_at);
CREATE TABLE IF NOT EXISTS audit_events(id INTEGER PRIMARY KEY,event TEXT NOT NULL,collection TEXT,record_id TEXT,occurred_at TEXT NOT NULL,ip_hash TEXT);
CREATE TABLE IF NOT EXISTS content_records(id TEXT PRIMARY KEY,payload TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS account_records(id TEXT PRIMARY KEY,payload TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS subscription_records(id TEXT PRIMARY KEY,payload TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS payment_references(id TEXT PRIMARY KEY,payload TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);`);
try{fs.chmodSync(DB,0o600);fs.chmodSync(path.dirname(DB),0o700);}catch{}
const iso=()=>new Date().toISOString(), hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const ipHash=req=>hash(SECRET+':'+(req.ip||'unknown'));
const equal=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y);};
function passwordOK(p){const [,it,salt,expected]=HASH.split('$'),n=Number(it);if(!Number.isInteger(n)||n<100000||n>2000000)return false;return equal(crypto.pbkdf2Sync(p,Buffer.from(salt,'hex'),n,32,'sha256').toString('hex'),expected);}
function audit(req,event,col=null,id=null){db.prepare('INSERT INTO audit_events(event,collection,record_id,occurred_at,ip_hash) VALUES(?,?,?,?,?)').run(event,col,id,iso(),ipHash(req));}
function owner(req,res,next){const t=req.cookies?.cloudzet_session;if(!t||t.length>256)return res.status(401).json({error:'Authentication required'});const s=db.prepare('SELECT * FROM sessions WHERE token_hash=?').get(hash(t));if(!s||s.revoked_at||Date.parse(s.expires_at)<=Date.now())return res.status(401).json({error:'Session expired'});req.sid=s.id;next();}
const tables={content:'content_records',accounts:'account_records',subscriptions:'subscription_records','payment-references':'payment_references'};
function clean(v,d=0){if(d>8)throw Error('Record too deeply nested');if(Array.isArray(v))return v.slice(0,200).map(x=>clean(x,d+1));if(v&&typeof v==='object'){const o={};for(const [k,x] of Object.entries(v)){if(/password|passphrase|card.?number|cvv|cvc|security.?code|secret|access.?token|refresh.?token/i.test(k))throw Error('Sensitive field not allowed: '+k);o[k]=clean(x,d+1);}return o;}if(typeof v==='string'&&v.length>10000)throw Error('Field too long');if(v===null||['string','number','boolean'].includes(typeof v))return v;throw Error('Unsupported value');}
app.disable('x-powered-by');app.use(helmet({contentSecurityPolicy:false}));app.use(express.json({limit:'256kb',strict:true}));app.use(cookieParser());
app.use((req,res,next)=>{const o=req.get('origin');if(o&&o!==ORIGIN)return res.status(403).json({error:'Origin not allowed'});if(o){res.setHeader('Access-Control-Allow-Origin',ORIGIN);res.setHeader('Access-Control-Allow-Credentials','true');res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','Content-Type');res.setHeader('Access-Control-Allow-Methods','GET,POST,DELETE,OPTIONS');}if(req.method==='OPTIONS')return res.sendStatus(204);next();});
app.get('/health',(_q,r)=>r.json({ok:true,service:'PLUMTV Cloudzet API',database:'connected',timestamp:iso()}));
app.post('/api/auth/login',(req,res)=>{const email=String(req.body?.email||'').trim().toLowerCase(),pw=typeof req.body?.password==='string'?req.body.password:'';if(!email||!pw||pw.length>1024)return res.status(400).json({error:'Email and password required'});const ident=hash(email+':'+ipHash(req)),cut=Date.now()-900000;db.prepare('DELETE FROM login_attempts WHERE attempted_at<?').run(Date.now()-86400000);const n=db.prepare('SELECT COUNT(*) n FROM login_attempts WHERE identity=? AND attempted_at>? AND succeeded=0').get(ident,cut).n;if(n>=5)return res.status(429).json({error:'Too many attempts. Try again in 15 minutes.'});const ok=equal(email,EMAIL)&&passwordOK(pw);db.prepare('INSERT INTO login_attempts(identity,attempted_at,succeeded) VALUES(?,?,?)').run(ident,Date.now(),ok?1:0);if(!ok)return res.status(401).json({error:'Invalid owner credentials'});const token=crypto.randomBytes(32).toString('base64url'),sid=crypto.randomUUID(),expires=new Date(Date.now()+21600000).toISOString();db.prepare('INSERT INTO sessions(id,token_hash,created_at,expires_at,ip_hash) VALUES(?,?,?,?,?)').run(sid,hash(token),iso(),expires,ipHash(req));audit(req,'owner.login');res.cookie('cloudzet_session',token,{httpOnly:true,secure:true,sameSite:'none',maxAge:21600000,path:'/'});res.json({ok:true,owner:EMAIL,expiresAt:expires});});
app.get('/api/auth/me',owner,(_q,r)=>r.json({authenticated:true,owner:EMAIL}));
app.post('/api/auth/logout',owner,(q,r)=>{db.prepare('UPDATE sessions SET revoked_at=? WHERE id=?').run(iso(),q.sid);audit(q,'owner.logout');r.clearCookie('cloudzet_session',{httpOnly:true,secure:true,sameSite:'none',path:'/'});r.json({ok:true});});
app.get('/api/admin/summary',owner,(_q,r)=>{const count=t=>db.prepare('SELECT COUNT(*) n FROM '+t).get().n;r.json({content:count('content_records'),accounts:count('account_records'),subscriptions:count('subscription_records'),paymentReferences:count('payment_references'),recentAudit:db.prepare('SELECT event,collection,record_id,occurred_at FROM audit_events ORDER BY id DESC LIMIT 20').all()});});
app.get('/api/admin/records/:collection',owner,(q,r)=>{const t=tables[q.params.collection];if(!t)return r.status(404).json({error:'Unknown collection'});const limit=Math.min(100,Math.max(1,Number(q.query.limit)||50));const rows=db.prepare('SELECT id,payload,created_at,updated_at FROM '+t+' ORDER BY updated_at DESC LIMIT ?').all(limit);r.json({records:rows.map(x=>({id:x.id,data:JSON.parse(x.payload),createdAt:x.created_at,updatedAt:x.updated_at}))});});
app.post('/api/admin/records/:collection',owner,(q,r)=>{const t=tables[q.params.collection];if(!t)return r.status(404).json({error:'Unknown collection'});let data;try{data=clean(q.body?.data);if(Buffer.byteLength(JSON.stringify(data))>50000)throw Error('Record exceeds 50 KB');}catch(e){return r.status(400).json({error:e.message});}if(!data||Array.isArray(data))return r.status(400).json({error:'JSON object required in data'});const id=String(q.body?.id||crypto.randomUUID()).trim();if(!/^[A-Za-z0-9_-]{1,100}$/.test(id))return r.status(400).json({error:'Invalid record ID'});const at=iso();db.prepare('INSERT INTO '+t+'(id,payload,created_at,updated_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at').run(id,JSON.stringify(data),at,at);audit(q,'record.upsert',q.params.collection,id);r.status(201).json({ok:true,id,updatedAt:at});});
app.delete('/api/admin/records/:collection/:id',owner,(q,r)=>{const t=tables[q.params.collection];if(!t)return r.status(404).json({error:'Unknown collection'});const x=db.prepare('DELETE FROM '+t+' WHERE id=?').run(q.params.id);if(!x.changes)return r.status(404).json({error:'Record not found'});audit(q,'record.delete',q.params.collection,q.params.id);r.json({ok:true});});
app.use((e,_q,r,_n)=>{console.error('Request error:',e.message);r.status(400).json({error:'Invalid request'});});
const server=app.listen(PORT,HOST,()=>console.log('Cloudzet API listening on '+HOST+':'+PORT+'; DB='+DB));
function stop(){server.close(()=>{db.close();process.exit(0);});}process.on('SIGTERM',stop);process.on('SIGINT',stop);
