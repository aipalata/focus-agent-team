import {dispatch,takeRate} from '../lib/service.mjs';
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Метод не поддерживается.'});
  const url=new URL(req.url,'https://localhost');
  const route=url.searchParams.get('route');
  const path=route?`/api/${route}`:url.pathname;
  if(path==='/api/chat'&&req.method!=='POST')return res.status(405).json({error:'Нужен POST.'});
  if(req.method==='POST'){
    const origin=req.headers.origin;
    if(origin&&origin!==`https://${req.headers.host}`)return res.status(403).json({error:'Источник отклонён.'});
    if(!req.headers['content-type']?.startsWith('application/json'))return res.status(415).json({error:'Нужен JSON.'});
  }
  if(!takeRate(String(req.headers['x-forwarded-for']||'unknown')))return res.status(429).json({error:'Подождите минуту.'});
  try {
    const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body||{});
    if(Buffer.byteLength(raw)>150000)return res.status(413).json({error:'Запрос слишком большой.'});
    return res.status(200).json(await dispatch(path,JSON.parse(raw)));
  }catch(e){return res.status(400).json({error:e.message});}
}
