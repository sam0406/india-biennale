import {createHash} from 'node:crypto';
import {rpc} from '../lib/admin-auth.js';
export default async function handler(req,res){
res.setHeader('Cache-Control','no-store');
if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Method not allowed'});
const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
if(!/^[a-f0-9]{64}$/.test(token))return res.status(401).json({error:'Invalid stall link'});
const hash=createHash('sha256').update(token).digest('hex');
const submit=req.method==='POST', b=req.body||{};const dv=b.dinner_veg,dn=b.dinner_nonveg;
if(submit&&(![b.veg,b.nonveg,dv,dn].every(x=>Number.isInteger(x)&&x>=0&&x<=10000)||b.veg+b.nonveg+dv+dn<1||b.veg+b.nonveg+dv+dn>10000||typeof b.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(Date.parse(b.date))||new Date(b.date).toISOString().slice(0,10)!==b.date))return res.status(400).json({error:'Enter valid date and meal quantities'});
try{
if(req.method==='GET'&&req.query?.history==='1'){const {code,...body}=await rpc({headers:{}},'biennale_order_history',{p_hash:hash});return res.status(code).json(body);}
const {code,...body}=await rpc({headers:{}},'biennale_order_services',{p_hash:hash,p_submit:submit,p_date:submit?b.date:null,p_veg:submit?b.veg:null,p_nonveg:submit?b.nonveg:null,p_dinner_veg:submit?dv:0,p_dinner_nonveg:submit?dn:0,p_notes:typeof b.notes==='string'?b.notes.slice(0,500):''});
return res.status(code).json(body);
}catch{return res.status(500).json({error:'Unable to process order. Please contact Dhaba Live.'});}
}
