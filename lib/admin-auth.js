import {createHash,createHmac,timingSafeEqual,randomBytes} from 'node:crypto';
export const same=(a,b)=>timingSafeEqual(createHash('sha256').update(String(a)).digest(),createHash('sha256').update(String(b)).digest());
const secret=()=>process.env.BIENNALE_ADMIN_KEY||'';
const sign=x=>createHmac('sha256',secret()).update(x).digest('hex');
export function authorized(req){if(secret().length<32)return false;const token=String(req.headers.cookie||'').match(/(?:^|;\s*)biennale_session=([^;]+)/)?.[1]||'';const [expiry,nonce,sig]=token.split('.');return !!(expiry&&nonce&&sig&&/^\d+$/.test(expiry)&&Number(expiry)>Date.now()&&same(sig,sign(expiry+'.'+nonce)));}
export function issue(){const x=(Date.now()+8*3600000)+'.'+randomBytes(16).toString('hex');return x+'.'+sign(x);}
export function validLogin(user,password){return secret().length>=32&&same(user,'admin')&&same(password,secret());}
export function sameOrigin(req){const origin=req.headers.origin;return !origin||origin===(process.env.BIENNALE_ORIGIN||'https://india-biennale.vercel.app');}
