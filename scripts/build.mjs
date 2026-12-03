import {cp,mkdir} from 'node:fs/promises';
await mkdir('dist',{recursive:true});await cp('public','dist',{recursive:true});
console.log('Интерфейс собран в dist/. Секреты и серверные файлы в сборку не входят.');
