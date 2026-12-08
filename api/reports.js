import {authorized,sameOrigin} from '../lib/admin-auth.js';
import postgres from 'postgres';
import {createHash,timingSafeEqual} from 'node:crypto';
export default async function handler(req,res){
res.setHeader('Cache-Control','no-store');
if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
const key=process.env.BIENNALE_ADMIN_KEY,d=x=>createHash('sha256').update(x).digest();
if(!(await authorized(req))||!sameOrigin(req))return res.status(401).json({error:'Unauthorized'});
const date=String(req.query.date||'');
if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<'2026-12-15'||date>'2027-03-21'||Number.isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return res.status(400).json({error:'Invalid service date'});
if(!process.env.BIENNALE_DATABASE_URL)return res.status(503).json({error:'Server configuration incomplete'});
let sql;try{sql=postgres(process.env.BIENNALE_DATABASE_URL,{max:1,prepare:false,ssl:'require',connect_timeout:10});
const data=await sql.begin('isolation level repeatable read read only',async tx=>{
const daily=await tx`with items as (select o.service_date, sum(i.quantity) filter(where i.meal_type='veg') as veg,sum(i.quantity) filter(where i.meal_type='nonveg') as nonveg,sum(i.quantity::bigint*i.unit_price_paise) as revenue,sum(i.quantity::bigint*case when i.meal_type='veg' then m.veg_cost_paise else m.nonveg_cost_paise end) as food_cost,count(*) filter(where (case when i.meal_type='veg' then m.veg_cost_paise else m.nonveg_cost_paise end) is null) as missing_cost from biennale.orders o join biennale.order_items i on i.order_id=o.id join biennale.daily_menus m on m.service_date=o.service_date where o.status<>'cancelled' group by o.service_date), paid as(select o.service_date,sum(p.amount_paise::bigint) as paid from biennale.orders o join biennale.payments p on p.order_id=o.id where o.status<>'cancelled' group by o.service_date) select m.service_date::text as date,coalesce(i.veg,0) as veg,coalesce(i.nonveg,0) as nonveg,coalesce(i.revenue,0) as revenue,case when i.missing_cost>0 then null else coalesce(i.food_cost,0) end as food_cost,coalesce(p.paid,0) as paid from biennale.daily_menus m left join items i on i.service_date=m.service_date left join paid p on p.service_date=m.service_date order by m.service_date`;
const stalls=await tx`select s.stall_number,s.brand,s.zone,o.id as order_id,coalesce(o.status,'not ordered') as status,o.notes,coalesce(i.veg,0) as veg,coalesce(i.nonveg,0) as nonveg,coalesce(i.revenue,0) as revenue,coalesce(p.paid,0) as paid from biennale.stalls s left join biennale.orders o on o.stall_id=s.id and o.service_date=${date}::date left join lateral(select sum(quantity) filter(where meal_type='veg') as veg,sum(quantity) filter(where meal_type='nonveg') as nonveg,sum(quantity::bigint*unit_price_paise) as revenue from biennale.order_items where order_id=o.id and o.status<>'cancelled') i on true left join lateral(select sum(amount_paise::bigint) as paid from biennale.payments where order_id=o.id and o.status<>'cancelled') p on true where s.active or o.id is not null order by s.stall_number`;
const [menu]=await tx`select dal,veg_main,nonveg_main,rice,bread,salad,dessert,published,veg_cost_paise,nonveg_cost_paise from biennale.daily_menus where service_date=${date}::date`;
return {daily,stalls,menu:menu||null};});return res.status(200).json(data);
}catch(e){return res.status(500).json({error:'Unable to load reports'})}finally{if(sql)await sql.end({timeout:2})}}
