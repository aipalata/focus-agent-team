import { scopeFor, scopeKey } from './documents.mjs';
import { publicAnswer, categoryOf } from './openai.mjs';
export const modes = ['normal','positive','negative','insufficient','timeout'];
export function initialState() {
  return {profile:'plus',addendum:true,mode:'normal',scope:['contract-plus','addendum'],consent:null,topic:'Индивидуальная консультация',conclusion:null,pending:false,draft:null,confirmed:false,awaiting:null,turns:[],trace:[]};
}
const event = (s,role,handler,sources,fields,note) => s.trace.push({role,handler,sources,fields,note});
const say = (s,text,role='Координатор') => {s.turns.push({role,text});return s;};
export function closedStub(s) {
  // FUTURE QWEN CALL BOUNDARY. No model, SDK, endpoint, download or external fallback exists here.
  if (s.mode === 'normal') return {status:'unavailable',reason:'Qwen не подключена. В обычном режиме проверка договора и зависимое поручение остановлены.'};
  if (s.mode === 'timeout') return {status:'timeout',reason:'Тестовый ответ заглушки: закрытый обработчик не ответил. Вывод не подтверждён; подготовка запроса остановлена.'};
  if (!s.scope.length || s.mode==='insufficient') return {status:'insufficient',reason:'Тестовый ответ заглушки: недостаточно данных. Нужен полный договор и, если оно существует, подписанное дополнение.'};
  const eligible = s.scope.includes('contract-plus') && s.scope.includes('addendum');
  if ((s.mode==='positive'&&!eligible)||(s.mode==='negative'&&eligible)) return {status:'insufficient',reason:'Выбранный тестовый результат не соответствует документам. Смените учебный комплект или результат заглушки.'};
  return eligible ? {status:'positive',count:2,duration:30,basis:['Д2','Д3','А2','А3'],reason:'Тестовый ответ заглушки: включены 2 индивидуальные консультации по 30 минут, обе не использованы. Подписанное дополнение [А2, А3] меняет базовое условие [Д2, Д3].'} : {status:'negative',basis:s.profile==='basic'?['Б2']:['Д2'],reason:`Тестовый ответ заглушки: индивидуальные консультации не включены [${s.profile==='basic'?'Б2':'Д2'}]. Оснований для запроса включённой консультации нет.`};
}
function prepareDraft(s) {
  if (s.conclusion?.status!=='positive' || s.consent!==scopeKey(s.scope)) return say(s,'Сначала нужен положительный вывод по выбранным документам и действующее согласие.');
  const brief={eligible:true,count:s.conclusion.count,duration:s.conclusion.duration,basis:s.conclusion.basis,topic:s.topic};
  event(s,'Помощник по обращению','Локальный шаблон',[],Object.keys(brief),'Получен только подтверждённый итог, без текста договора и истории.');
  s.draft=`Тема: индивидуальная консультация по договору ФК-026\n\nЗдравствуйте! Прошу согласовать одну из двух включённых индивидуальных консультаций длительностью 30 минут по дополнению №1 к договору ФК-026.\n\nТема консультации: ${s.topic}.\nУдобное время (МСК): [укажите два интервала].\n\nПожалуйста, подтвердите дату и время.\nАнна Соколова`;
  s.pending=false;s.confirmed=false;
  return say(s,'Черновик подготовлен по шаблону. Проверьте тему и заполните два интервала времени, затем подтвердите текст. Ничего не отправляется.','Помощник по обращению');
}
function checkPrivate(s) {
  event(s,'Специалист по договору',s.mode==='normal'?'Закрытая ветка отключена':'Тестовая заглушка',s.scope,['documentIds','consentScope','pendingTask'], 'Договор и дополнение остаются в закрытом маршруте.');
  s.conclusion=closedStub(s);s.awaiting=null;
  say(s,s.conclusion.reason,'Специалист по договору');
  if(s.conclusion.status==='positive'&&s.pending)prepareDraft(s);
  return s;
}
export async function step(previous, action, ask=publicAnswer) {
  const s=structuredClone(previous); s.trace=[];
  if (action.type==='configure') {
    const profile=['plus','basic','missing'].includes(action.profile)?action.profile:s.profile;
    const mode=modes.includes(action.mode)?action.mode:s.mode;
    const addendum=action.addendum===undefined?s.addendum:!!action.addendum;
    const changed = profile!==s.profile || mode!==s.mode || addendum!==s.addendum;
    Object.assign(s,{profile,mode,addendum,scope:scopeFor(profile,addendum)});
    if(changed){s.pending=s.pending||!!s.draft&&!s.confirmed;s.consent=null;s.conclusion=null;s.draft=null;s.confirmed=false;s.awaiting=null;event(s,'Координатор','Память',s.scope,['scope','pendingTask'],'Условия изменены; прежний вывод и согласие сброшены.');say(s,'Учебные условия изменены. Прежний вывод и черновик сброшены. Для нового набора документов потребуется новое согласие.');}
    return s;
  }
  if(action.type==='consent'){
    s.turns.push({role:'Клиент',text:action.allow?'Разрешаю обработать выбранные учебные документы в закрытой ветке.':'Не разрешаю обработку документов.'});
    if(!action.allow){s.consent=null;s.conclusion=null;s.draft=null;s.confirmed=false;s.pending=false;s.awaiting=null;event(s,'Координатор','Согласие',[],['consent=false'],'Закрытый обработчик не вызван.');return say(s,'Обработка отменена. Договор не проверялся. Могу рассказать только об общих условиях.');}
    if(s.awaiting!=='consent') return say(s,'Нет ожидающей проверки документов. Сначала задайте вопрос по договору.');
    s.consent=scopeKey(s.scope);return checkPrivate(s);
  }
  if(action.type==='confirm'){
    if(!s.draft||s.conclusion?.status!=='positive'||s.consent!==scopeKey(s.scope))return say(s,'Нет подтверждённого черновика для согласования.');
    if(typeof action.text!=='string'||action.text.length>4000||!action.text.trim()||/\[укажите/i.test(action.text))return say(s,'Перед подтверждением заполните два удобных интервала времени в черновике.');
    s.draft=action.text.trim();s.confirmed=true;event(s,'Клиент','Проверка черновика',[],['approvedDraft'],'Реальной отправки нет.');return say(s,'Вы подтвердили итоговый текст. Его можно скопировать и отправить самостоятельно. Приложение ничего не отправляло.');
  }
  const text=typeof action.text==='string'?action.text.trim():'';
  if(!text||text.length>1500)throw new Error('Введите сообщение длиной от 1 до 1500 символов.');
  s.turns.push({role:'Клиент',text});
  if(/не (разрешаю|согласен|хочу.*обработ)|отказываюсь|отмени.*(обработ|соглас)|отозвать.*соглас/i.test(text)) {
    s.consent=null;s.conclusion=null;s.draft=null;s.confirmed=false;s.pending=false;s.awaiting=null;
    event(s,'Координатор','Согласие',[],['consent=false'],'Отказ остановил зависимое поручение.');return say(s,'Согласие отозвано. Проверка и подготовка обращения остановлены. Можно обсудить открытую программу.');
  }
  if(/тема\s*[:—-]|(?:измени|поменяй|другая).*тем/i.test(text)) {
    s.pending=s.pending||!!s.draft&&!s.confirmed;
    s.topic=text.replace(/^.*?тема\s*[:—-]\s*/i,'').slice(0,200);
    s.consent=null;s.conclusion=null;s.draft=null;s.confirmed=false;s.awaiting='consent';
    event(s,'Координатор','Память',s.scope,['topic','pendingTask'],'Новая тема требует перепроверки и согласия.');return say(s,'Тема изменена. Перепроверю право на консультацию после нового согласия; незавершённое поручение сохранено.');
  }
  const draftRequest=/состав|подготов|напиш|черновик|оформи/i.test(text);
  const personal=/договор|дополнени|включен|положен|включён|у меня|мо[её] (обучение|право)|мне.*консультац|мои.*консультац/i.test(text)||draftRequest;
  const mixed=personal&&/как устроен|расскажи.*(курс|программ)|оборудован|сколько стоит|расписан/i.test(text);
  if(draftRequest)s.pending=true;
  event(s,'Координатор','Маршрутизатор',[],['intent','topic','pendingTask'],personal?'Личное право нельзя установить по открытой карточке.':'Открытый запрос без личных документов.');
  if(!personal||mixed){
    const category=mixed ? (/сколько стоит/i.test(text)?'price':/оборудован/i.test(text)?'equipment':/расписан/i.test(text)?'schedule':/расскажи.*(курс|программ)/i.test(text)?'program':categoryOf(text)) : categoryOf(text);
    event(s,'Общий консультант','OpenAI Responses API',['public'],['normalizedQuestion','selectedPublicSections'],'В API переданы только выбранные пункты открытой карточки и обезличенный вопрос.');
    try {const answer=await ask(category);s.lastCall={model:answer.model,ms:answer.ms,usage:answer.usage,category};say(s,answer.text,'Общий консультант');}
    catch(e){say(s,e.message,'Общий консультант');}
    if(!personal)return s;
  }
  if(s.consent!==scopeKey(s.scope)){
    s.awaiting='consent';return say(s,`Для ответа нужно проверить ${s.scope.length?'выбранный учебный договор'+(s.scope.includes('addendum')?' и подписанное дополнение':''):'комплект документов (сейчас он пуст)'}. Разрешите обработку только в закрытой ветке? Внешняя модель их не получит.`);
  }
  if(draftRequest&&s.conclusion?.status==='positive')return prepareDraft(s);
  return checkPrivate(s);
}
