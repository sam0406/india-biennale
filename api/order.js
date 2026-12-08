import postgres from 'postgres';
import {createHash} from 'node:crypto';
export default async function handler(req,res){
res.setHeader('Cache-Control','no-store');
if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Method not allowed'});
const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
if(!/^[a-f0-9]{64}$/.test(token))return res.status(401).json({error:'Invalid stall link'});
if(!process.env.BIENNALE_DATABASE_URL)return res.status(503).json({error:'Server configuration incomplete'});
const hash=createHash('sha256').update(token).digest('hex');
let sql;
try{
sql=postgres(process.env.BIENNALE_DATABASE_URL,{max:1,prepare:false,ssl:'require',connect_timeout:10});
const result=await sql.begin(async tx=>{
const [stall]=await tx`select s.id,s.brand,s.stall_number from biennale.stalls s join biennale.stall_tokens t on t.stall_id=s.id where t.token_hash=${hash} and t.revoked_at is null and s.active for update of s,t`;
if(!stall)return {code:401,error:'Stall link expired or invalid'};
const [cfg]=await tx`select (clock_timestamp() at time zone timezone)::date+1 as delivery_date, (clock_timestamp() at time zone timezone)::time<cutoff as before_cutoff, starts_on,ends_on,price_paise from biennale.settings where id=true`;
const date=cfg.delivery_date instanceof Date?cfg.delivery_date.toISOString().slice(0,10):String(cfg.delivery_date).slice(0,10);
const [menu]=await tx`select service_date,dal,veg_main,nonveg_main,rice,bread,salad,dessert from biennale.daily_menus where service_date=${date} and published and veg_cost_paise is not null and nonveg_cost_paise is not null`;
const [existing]=await tx`select id,status,notes from biennale.orders where stall_id=${stall.id} and service_date=${date} for update`;
const items=existing?await tx`select meal_type,quantity,unit_price_paise from biennale.order_items where order_id=${existing.id}`:[];
const open=Boolean(cfg.before_cutoff&&menu&&(!existing||['confirmed','cancelled'].includes(existing.status)));
if(req.method==='GET')return {code:200,stall:{brand:stall.brand,number:stall.stall_number},date,menu:menu||null,open,price:cfg.price_paise,order:existing||null,items};
const b=req.body||{};
if(!open)return {code:409,error:'Ordering closed or menu not approved'};
if(b.date!==date)return {code:409,error:'Delivery date changed; refresh'};
const v=b.veg,n=b.nonveg;
if(!Number.isInteger(v)||!Number.isInteger(n)||v<0||n<0||v+n<1||v+n>10000)return {code:400,error:'Enter valid meal quantities'};
const notes=typeof b.notes==='string'?b.notes.trim().slice(0,500):'';
const [check]=await tx`select ((clock_timestamp() at time zone timezone)::date+1=${date}::date and (clock_timestamp() at time zone timezone)::time<cutoff) as valid from biennale.settings where id=true`;
if(!check.valid)return {code:409,error:'Ordering deadline passed'};
const [order]=await tx`insert into biennale.orders(stall_id,service_date,notes) values(${stall.id},${date},${notes}) on conflict(stall_id,service_date) do update set notes=excluded.notes,status='confirmed',updated_at=clock_timestamp() returning id,status`;
await tx`delete from biennale.order_items where order_id=${order.id}`;
if(v)await tx`insert into biennale.order_items(order_id,meal_type,quantity,unit_price_paise) values(${order.id},'veg',${v},${cfg.price_paise})`;
if(n)await tx`insert into biennale.order_items(order_id,meal_type,quantity,unit_price_paise) values(${order.id},'nonveg',${n},${cfg.price_paise})`;
await tx`insert into biennale.audit_logs(order_id,actor,action,details) values(${order.id},${stall.id},${existing?'updated':'created'},${tx.json({veg:v,nonveg:n,date})})`;
return {code:200,orderId:order.id,date,veg:v,nonveg:n,totalPaise:(v+n)*cfg.price_paise};
});const {code,...body}=result;return res.status(code).json(body);
}catch(e){return res.status(500).json({error:'Unable to process order. Please contact Dhaba Live.'})}finally{if(sql)await sql.end({timeout:2})}
}