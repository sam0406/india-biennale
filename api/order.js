import {createHash} from 'node:crypto';
import {rpc} from '../lib/admin-auth.js';
export default async function handler(req,res){
res.setHeader('Cache-Control','no-store');
if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Method not allowed'});
const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
if(!/^[a-f0-9]{64}$/.test(token))return res.status(401).json({error:'Invalid stall link'});
const hash=createHash('sha256').update(token).digest('hex');
const submit=req.method==='POST', b=req.body||{};
if(submit&&(!Number.isInteger(b.veg)||!Number.isInteger(b.nonveg)||b.veg<0||b.nonveg<0||b.veg+b.nonveg<1||b.veg+b.nonveg>10000||typeof b.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(Date.parse(b.date))||new Date(b.date).toISOString().slice(0,10)!==b.date))return res.status(400).json({error:'Enter valid date and meal quantities'});
try{
const {code,...body}=await rpc({headers:{}},'biennale_order',{p_hash:hash,p_submit:submit,p_date:submit?b.date:null,p_veg:submit?b.veg:null,p_nonveg:submit?b.nonveg:null,p_notes:typeof b.notes==='string'?b.notes.slice(0,500):''});
return res.status(code).json(body);
}catch{return res.status(500).json({error:'Unable to process order. Please contact Dhaba Live.'});}
}
