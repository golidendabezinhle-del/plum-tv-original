import crypto from 'node:crypto';
const password=process.env.CLOUDZET_PASSWORD;
if(!password||password.length<12||password.length>1024){console.error('Set CLOUDZET_PASSWORD to a password of at least 12 characters.');process.exit(1);}
const salt=crypto.randomBytes(16);
const derived=crypto.pbkdf2Sync(password,salt,310000,32,'sha256');
console.log('pbkdf2$310000$'+salt.toString('hex')+'$'+derived.toString('hex'));
