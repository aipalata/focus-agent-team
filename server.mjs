import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve,extname } from 'node:path';
import { dispatch,takeRate } from './lib/service.mjs';
const root=resolve('public');
const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"};
const server=http.createServer(async(req,res)=>{
  const reply=(status,data,type='application/json; charset=utf-8')=>{res.writeHead(status,{...headers,'Content-Type':type,'Cache-Control':'no-store'});res.end(type.startsWith('application/json')?JSON.stringify(data):data);};
  try {
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(pathname.startsWith('/api/')){
      if(!['GET','POST'].includes(req.method))return reply(405,{error:'Метод не поддерживается.'});
      if(req.method==='POST'){
        const origin=req.headers.origin;
        if(origin&&origin!==`http://${req.headers.host}`)return reply(403,{error:'Источник запроса отклонён.'});
        if(!req.headers['content-type']?.startsWith('application/json'))return reply(415,{error:'Нужен JSON.'});
      }
      if(pathname==='/api/chat'&&req.method!=='POST')return reply(405,{error:'Нужен POST.'});
      if(!takeRate(req.socket.remoteAddress))return reply(429,{error:'Слишком много запросов. Подождите минуту.'});
      let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>150000)return reply(413,{error:'Запрос слишком большой.'});}
      return reply(200,await dispatch(pathname,raw?JSON.parse(raw):{}));
    }
    if(req.method!=='GET')return reply(405,{error:'Нужен GET.'});
    const path=resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));
    if(!path.startsWith(root+'/')||pathname.includes('..'))return reply(404,{error:'Не найдено.'});
    const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
    reply(200,await readFile(path),types[extname(path)]||'application/octet-stream');
  }catch(e){reply(e.code==='ENOENT'?404:400,{error:e.code==='ENOENT'?'Не найдено.':e.message});}
});
server.listen(Number(process.env.PORT)||4181,'127.0.0.1',()=>console.log(`Local: http://127.0.0.1:${server.address().port}`));
