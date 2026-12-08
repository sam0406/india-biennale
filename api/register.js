import {authorized,sameOrigin,rpc} from '../lib/admin-auth.js';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import QRCode from 'qrcode';
export default async function handler(req,res){
res.setHeader('Cache-Control','no-store');
if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
const digest=x=>createHash('sha256').update(x).digest();
if(!(await authorized(req))||!sameOrigin(req))return res.status(401).json({error:'Unauthorized'});
try{
const b=req.body||{};const clean=(x,n)=>typeof x==='string'?x.trim().slice(0,n):'';
const brand=clean(b.brand,150),stall=clean(b.stall,80).toUpperCase(),zone=clean(b.zone,100),contact=clean(b.contact,100),phone=clean(b.phone,15),email=clean(b.email,254);
if(!brand||!stall||!contact||!/^\+91[6-9]\d{9}$/.test(phone))return res.status(400).json({error:'Check required fields and Indian mobile number'});
const token=randomBytes(32).toString('hex');const hash=digest(token).toString('hex');
const link=new URL('/order.html',(process.env.BIENNALE_ORIGIN||'https://india-biennale.vercel.app'));if(link.protocol!=='https:')throw Error('origin');link.hash=token;
const qr=await QRCode.toDataURL(link.href,{width:600,margin:4,errorCorrectionLevel:'M'});
await rpc(req,'biennale_register_print',{p_brand:brand,p_stall:stall,p_zone:zone,p_contact:contact,p_phone:phone,p_email:email,p_token:token});
return res.status(201).json({brand,stall,contact,phone,link:link.href,qr});
}catch(e){return res.status(e.code==='23505'?409:500).json({error:e.code==='23505'?'Stall already registered':'Registration failed'});}}
