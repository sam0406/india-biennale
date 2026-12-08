import postgres from 'postgres';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import QRCode from 'qrcode';
export default async function handler(req,res){
res.setHeader('Cache-Control','no-store');
if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
const key=process.env.BIENNALE_ADMIN_KEY;
const digest=x=>createHash('sha256').update(x).digest();
if(!key||key.length<32||!timingSafeEqual(digest(String(req.headers.authorization||'')),digest('Bearer '+key)))return res.status(401).json({error:'Unauthorized'});
if(!process.env.BIENNALE_DATABASE_URL||!process.env.BIENNALE_ORIGIN)return res.status(503).json({error:'Server configuration incomplete'});
let sql;
try{
const b=req.body||{};const clean=(x,n)=>typeof x==='string'?x.trim().slice(0,n):'';
const brand=clean(b.brand,150),stall=clean(b.stall,80).toUpperCase(),zone=clean(b.zone,100),contact=clean(b.contact,100),phone=clean(b.phone,15),email=clean(b.email,254);
if(!brand||!stall||!contact||!/^\+91[6-9]\d{9}$/.test(phone))return res.status(400).json({error:'Check required fields and Indian mobile number'});
const token=randomBytes(32).toString('hex');const hash=digest(token).toString('hex');
const link=new URL('/order.html',process.env.BIENNALE_ORIGIN);if(link.protocol!=='https:')throw Error('origin');link.hash=token;
const qr=await QRCode.toDataURL(link.href,{width:600,margin:4,errorCorrectionLevel:'M'});
sql=postgres(process.env.BIENNALE_DATABASE_URL,{max:1,prepare:false,ssl:'require',connect_timeout:10});
await sql.begin(async tx=>{const [row]=await tx`insert into biennale.stalls(brand,stall_number,zone,contact_name,phone,email) values (${brand},${stall},${zone},${contact},${phone},${email||null}) returning id`;await tx`insert into biennale.stall_tokens(stall_id,token_hash) values (${row.id},${hash})`;});
return res.status(201).json({brand,stall,contact,phone,link:link.href,qr});
}catch(e){return res.status(e.code==='23505'?409:500).json({error:e.code==='23505'?'Stall already registered':'Registration failed'});}finally{if(sql)await sql.end({timeout:2});}}
