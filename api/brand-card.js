import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import {createHash} from 'node:crypto';
import {authorized,rpc,sameOrigin} from '../lib/admin-auth.js';
export default async function handler(req,res){
res.setHeader('Cache-Control','private, no-store');
if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
if(!sameOrigin(req))return res.status(401).json({error:'Unauthorized'});
const customer=req.query.self==='1';
let id=String(req.query.id||''),r;
try{if(customer){const token=String(req.headers.authorization||'').replace(/^Bearer /,'');if(!/^[a-f0-9]{64}$/.test(token))return res.status(401).json({error:'Invalid stall link'});const check=await rpc({headers:{}},'biennale_order_services',{p_hash:createHash('sha256').update(token).digest('hex'),p_submit:false});if(check.code!==200||!check.stall)return res.status(401).json({error:'Invalid stall link'});r={brand:check.stall.brand,stall:check.stall.number,token};id='my-card';}else{if(!await authorized(req))return res.status(401).json({error:'Unauthorized'});if(!/^[a-f0-9-]{36}$/i.test(id))return res.status(400).json({error:'Invalid brand'});r=await rpc(req,'biennale_brand_print',{p_id:id});if(!r)return res.status(404).json({error:'No active printable QR'});}
const link=new URL('/order.html',process.env.BIENNALE_ORIGIN||'https://india-biennale.vercel.app');link.hash=r.token;
const qr=QRCode.create(link.href,{errorCorrectionLevel:'M'}).modules;
const doc=new PDFDocument({size:[288,432],margin:0,autoFirstPage:true});const chunks=[];const done=new Promise((resolve,reject)=>{doc.on('data',x=>chunks.push(x));doc.on('end',()=>resolve(Buffer.concat(chunks)));doc.on('error',reject)});
const burg='#591D30',gold='#B69A58',ivory='#F7F0E3',green='#173F35';
doc.rect(0,0,288,432).fill(ivory);doc.rect(9,9,270,414).lineWidth(1).stroke(gold);
doc.rect(16,16,256,78).fill(burg);
doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8).text('DHABA LIVE  /  UFC  /  INDIA BIENNALE',20,27,{width:248,align:'center',lineBreak:false});
doc.font('Times-Bold').fontSize(25).text('The Heritage Table',20,45,{width:248,align:'center',lineBreak:false});
doc.font('Helvetica').fontSize(8).text('EXHIBITOR MEAL SERVICE',20,76,{width:248,align:'center',lineBreak:false});
function fit(t,y,max,min){doc.font('Helvetica-Bold');for(let size=max;size>=min;size--){doc.fontSize(size);if(doc.heightOfString(t,{width:244,align:'center'})<=38){doc.fillColor(burg).text(t,22,y,{width:244,align:'center',height:38,ellipsis:true});return}}doc.fontSize(min).fillColor(burg).text(t,22,y,{width:244,align:'center',height:38,ellipsis:true});}
fit(String(r.brand),103,19,9);doc.fillColor(green).font('Helvetica-Bold').fontSize(10).text('STALL '+String(r.stall),22,145,{width:244,height:25,ellipsis:true,align:'center'});
const side=185,step=side/(qr.size+8),x=(288-side)/2,y=174;doc.rect(x,y,side,side).fill('#FFFFFF');doc.fillColor('#000000');for(let row=0;row<qr.size;row++)for(let col=0;col<qr.size;col++)if(qr.get(row,col))doc.rect(x+(col+4)*step,y+(row+4)*step,step,step).fill();
doc.fillColor(burg).font('Helvetica-Bold').fontSize(13).text('SCAN TO ORDER YOUR MEALS',20,370,{width:248,align:'center'});
doc.fillColor(green).font('Helvetica').fontSize(9).text('Vegetarian & non-vegetarian thalis',20,389,{width:248,align:'center'});
doc.fontSize(8).text('Order before 10 PM for next-day delivery',20,404,{width:248,align:'center'});
doc.end();const pdf=await done;res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','attachment; filename="biennale-stall-'+id+'.pdf"');return res.status(200).send(pdf);
}catch{return res.status(500).json({error:'Unable to generate QR card'});}}
