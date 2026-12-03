import {initialState,step} from '../lib/engine.mjs';
import {documents,documentText} from '../lib/documents.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const prompt='Узнай, включены ли у меня индивидуальные консультации по договору, и, если да, составь запрос.';
const cases=[
 {title:'Консультации включены',badge:'Положительный',description:'Дополнение меняет базовый договор. Поручение переходит помощнику.',config:{profile:'plus',addendum:true,mode:'positive'},actions:[{type:'consent',allow:true}]},
 {title:'Консультации не включены',badge:'Отрицательный',description:'В договоре ФК-027 нет личных консультаций. Черновик заблокирован.',config:{profile:'basic',addendum:false,mode:'negative'},actions:[{type:'consent',allow:true}]},
 {title:'Документов недостаточно',badge:'Мало данных',description:'Без документов подтвердить право на консультацию невозможно.',config:{profile:'missing',mode:'insufficient'},actions:[{type:'consent',allow:true}]},
 {title:'Клиент отказывается',badge:'Отказ',description:'Отказ останавливает проверку до обращения к закрытому обработчику.',config:{profile:'plus',mode:'positive'},actions:[{type:'consent',allow:false}]},
 {title:'Обработчик не ответил',badge:'Нет ответа',description:'Технический сбой не становится разрешением на внешний API.',config:{profile:'plus',mode:'timeout'},actions:[{type:'consent',allow:true}]},
 {title:'Уточнение в середине',badge:'Память',description:'Удаление дополнения меняет вывод. «А по дополнению?» продолжает поручение после нового согласия.',config:{profile:'plus',addendum:false,mode:'negative'},actions:[{type:'consent',allow:true},{type:'configure',profile:'plus',addendum:true,mode:'positive'},{type:'message',text:'А по дополнению?'},{type:'consent',allow:true}]},
 {title:'Обычный режим',badge:'Qwen не подключена',description:'Без тестового ответа закрытая ветка останавливает зависимое поручение.',config:{profile:'plus',mode:'normal'},actions:[{type:'consent',allow:true}]},
 {title:'Тогда составь запрос',badge:'Продолжение',description:'Положительный вывод сохраняется между репликами; помощник получает только нужный итог.',config:{profile:'plus',addendum:true,mode:'positive'},prompt:'Включены ли у меня консультации по договору?',actions:[{type:'consent',allow:true},{type:'message',text:'Тогда составь запрос'}]},
 {title:'Изменилась тема',badge:'Перепроверка',description:'Новое условие отменяет прежний вывод; незавершённое поручение остаётся в памяти.',config:{profile:'plus',mode:'positive'},actions:[{type:'consent',allow:true},{type:'message',text:'Тема: съёмка стекла'},{type:'consent',allow:true}]},
];
const results=[];
for(const c of cases){
 let state=initialState(),trace=[];
 for(const a of [{type:'configure',...c.config},{type:'message',text:c.prompt||prompt},...c.actions]){state=await step(state,a);trace.push(...state.trace);}
 results.push({...c,prompt:c.prompt||prompt,note:'Проверка оркестрации с заранее заданным тестовым ответом заглушки. Реальных модельных вызовов в этом диалоге нет. Роли, документы и передачи зафиксированы полностью.',turns:state.turns,trace,final:{conclusion:state.conclusion,pending:state.pending,draft:state.draft,consent:!!state.consent}});
}
await mkdir('output',{recursive:true});await mkdir('data',{recursive:true});
await writeFile('output/scenarios.json',JSON.stringify(results,null,2)+'\n');
for(const doc of documents)await writeFile(`data/${doc.id}.txt`,documentText(doc)+'\n');
console.log(`Сохранено ${results.length} полных диалогов и ${documents.length} учебных документов.`);
