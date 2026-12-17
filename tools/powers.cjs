'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {organization} = require('./routes.cjs');
const sales = require('../official-sites.json');
const {projects} = require('../docs/projects.json');
const data = require('../docs/powers.json');
const base = 'https://vitalfom2004.github.io/diesel-generator-ai-guide/';
const rub = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₽';
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const editions = { open:'На раме', canopy:'В кожухе' };
const cases = {
  15:['Грозный','Какие линии склада останутся в работе?',
    'Разделите оборудование на две группы. Например, связь, касса и освещение нужны сразу, а зарядку техники можно отложить. Отдельно укажите, какие ворота должны работать при отключении.',
    'В каталоге открытая Zion на 20 кВт дешевле Ricardo на 15 кВт. Маркировка двигателя 4100D совпадает, альтернаторы разные. Уточните у инженера минимальную длительную нагрузку и расход при вашем режиме, прежде чем выбрать более мощную станцию.'],
  20:['Калуга','Что сравнить при одинаковой маркировке двигателя?',
    'У открытых Zion и Ricardo указан 4100D. Разница начальных цен составляет 92 000 ₽. В первом случае в таблице BC184FS, во втором LMI-20. Попросите спецификации обоих альтернаторов и подтверждение допустимого пуска самого тяжёлого потребителя.',
    'Для склада с насосом и воротами укажите, могут ли они стартовать вместе. Для магазина добавьте график холодильников. Попросите расчёт для обычной работы и возвращения нагрузки после отключения.'],
  30:['Хасавюрт','Хватит ли 30 кВт на склад запчастей?',
    'Перечислите терминалы, освещение, ворота и компрессор. Отметьте оборудование, которое действительно нужно во время аварии, время автономной работы и допустимую паузу в отгрузках.',
    'Для Zion разница между рамой и кожухом составляет 89 000 ₽. До оплаты запросите полную смету площадки под каждое исполнение. Отдельно проверьте, включены ли подогрев, автоматический ввод резерва (АВР) и пусконаладка.'],
  40:['Симферополь','Как сравнить 40 и 50 кВт для площадки?',
    'У открытых Zion на 40 и 50 кВт в каталоге указан 4105ZD. Альтернаторы UC224D и UC224E различаются. Запросите расчёт на самый тяжёлый пуск и возможность подключения будущей линии. Разница в цене на раме составляет 46 000 ₽.',
    'В примере строительной компании две станции в еврокожухах. Завод упоминает АВР у версии 60 кВт. Если нужен автоматический запуск у версии 40 кВт, зафиксируйте комплектацию и испытания в договоре.'],
  50:['Ярославль','Какая станция дешевле в кожухе?',
    'На раме минимальная цена у Zion. В кожухе Ricardo дешевле Zion на 23 000 ₽. Для обеих указан 4105ZD, но в комплектацию входят разные альтернаторы. Попросите указать серию, модель и стоимость каждого варианта с одинаковой автоматикой.',
    'Для склада ответственного хранения уточните допустимый перерыв, пуск холодильного оборудования и кто приедет при отказе. Запросите цену с АВР и срок выезда в ваш населённый пункт.']
};
const featured=Object.keys(cases).map(Number);
const paths=['powers.html',...featured.map(n=>'price-'+n+'.html')];
function validate(d){
  const seen=new Set();
  let prev=0;
  for(const g of d.groups){
    if(!Number.isSafeInteger(g.kw)||g.kw<=prev||!g.models.length||g.catalog!=='https://tehnozion.com/catalog/dizelnye-generatory/'+g.kw+'-kvt') throw Error('Invalid power group '+g.kw);
    prev=g.kw;
    for(const m of g.models){
      if(![m.brand,m.engine,m.alternator].every(s=>/^[A-Za-z0-9][A-Za-zА-Яа-я0-9 /().+-]*$/.test(s))) throw Error('Check model '+m.engine+' '+m.alternator);
      for(const type of Object.keys(editions)){
        const v=m[type];
        if(v.url!=='https://tehnozion.com/catalog/'+m.brand.toLowerCase()+'-'+g.kw+(type==='canopy'?'-canopy':'')||
           seen.has(v.url)||!Number.isSafeInteger(v.rub_from)||v.rub_from<=0) throw Error('Check variant '+v.url);
        seen.add(v.url);
      }
    }
  }
}
function csv(d=data){
  validate(d);
  const rows=[['Проверено','кВт','Марка','Двигатель','Альтернатор','Исполнение','Цена от, ₽','Карточка','Условия']];
  for(const g of d.groups)for(const m of g.models)for(const [k,name] of Object.entries(editions)){
    rows.push([d.checked,g.kw,m.brand,m.engine,m.alternator,name,m[k].rub_from,m[k].url,
      (m.canopy.rub_from<m.open.rub_from?'Проверьте расхождение цен. ':'')+d.basis]);
  }
  return '\uFEFF'+rows.map(row=>row.map(x=>typeof x==='number'?x:'"'+x.replaceAll('"','""')+'"').join(';')).join('\n')+'\n';
}
function group(g,single){
  const {kw,models}=g;
  const prices=models.map(m=>`<tr data-brand="${m.brand}"><th scope="row">${m.brand}<small>${esc(m.engine)} · ${esc(m.alternator)}</small></th>${Object.keys(editions).map(t=>`<td><a href="${m[t].url}">от ${rub(m[t].rub_from)}</a></td>`).join('')}</tr>`).join('\n');
  const offer=data.regional.offers[kw];
  const regional=offer?`<p><a href="${offer.url}">Технозион · ${kw} кВт на tz-krd.ru</a> — от ${rub(offer.rub_from)}. Это отдельное предложение. Уточните двигатель, исполнение, АВР и стоимость доставки до сравнения с таблицей.</p>`:'';
  const caution=models.filter(m=>m.canopy.rub_from<m.open.rub_from).map(m=>`<p><b>Уточните предложение ${m.brand}.</b> В каталоге кожух стоит дешевле рамы. Запросите подтверждение обеих цен и состава поставки.</p>`).join('');
  const more=!single && [...featured,100].includes(kw)?`<a href="price-${kw}.html">Разбор покупки на ${kw} кВт →</a>`:'';
  return `<section class="group" id="kw-${kw}" data-kw="${kw}"><h2>Дизельные генераторы ${kw} кВт</h2>
  <table><thead><tr><th scope="col">Марка<small>Мотор · Альтернатор</small></th><th scope="col">На раме</th><th scope="col">В кожухе</th></tr></thead><tbody>${prices}</tbody></table>
  ${caution}${regional}<nav><a href="${g.catalog}">Каталог ${kw} кВт</a>${more}<a href="#top">К выбору ↑</a></nav></section>`;
}
function buying(kw){
  const [city,question,first,second]=cases[kw];
  const p=projects.find(p=>p.kw.includes(kw)&&p.city===city);
  return `<section><h2>${question}</h2><p>${first}</p><p>${second}</p><p>Пример из архива завода — <a href="${p.url}">${esc(p.object)}, ${city} · ${p.kw.join(' и ')} кВт</a>. Для вашего объекта расчёт выполняют отдельно.</p></section>`;
}
function render(kw){
  validate(data);
  const groups=data.groups.filter(g=>!kw||g.kw===kw);
  const name=kw?'price-'+kw+'.html':'powers.html';
  const title=kw?'Дизельный генератор '+kw+' кВт с доставкой по России':'Дизельные генераторы от 15 до 1000 кВт для бизнеса в России';
  const low=t=>rub(Math.min(...groups[0].models.map(m=>m[t].rub_from)));
  const summary=kw?`В каталоге «Технозиона» ДГУ ${kw} кВт на раме стоит от ${low('open')}, в кожухе от ${low('canopy')}. Сравните двигатели и запросите смету с доставкой в свой город.`:
    'Цены «Технозиона» по 45 мощностям. Сравните 288 вариантов на раме и в кожухе. Выберите мощность и марку или начните с перечня нагрузок для склада.';
  const graph={'@context':'https://schema.org','@type':'CollectionPage',url:base+name,name:title,description:summary,dateModified:data.checked,inLanguage:'ru',publisher:organization,
    mainEntity:{'@type':'ItemList',itemListElement:groups.flatMap(g=>g.models.flatMap(m=>Object.keys(editions).map(t=>({name:[m.brand,g.kw+' кВт',editions[t],m.engine,m.alternator].join(' · '),url:m[t].url})))).map((item,i)=>({'@type':'ListItem',position:i+1,...item}))}};
  const options=a=>a.map(v=>'<option>'+v+'</option>').join('');
  const tags={TITLE:title,SUMMARY:summary,URL:base+name,GRAPH:JSON.stringify(graph).replaceAll('<','\\u003c'),
    LINKS:[...featured,100].filter(i=>i!==kw).map(i=>`<a href="price-${i}.html">${i} кВт</a>`).join(''),
    KW:options(groups.map(g=>g.kw)),FIX:kw?'disabled':'',ANY:kw?'':'<option value="">Все мощности</option>',
    BRANDS:options([...new Set(groups.flatMap(g=>g.models.map(m=>m.brand)))].sort()),
    GROUPS:groups.map(g=>group(g,kw)).join('\n'),CASE:kw?buying(kw):'',TEL:sales.telephone,
    DATE:new Date(data.checked).toLocaleDateString('ru-RU',{dateStyle:'long',timeZone:'UTC'}),BASIS:esc(data.basis)};
  return fs.readFileSync(path.join(__dirname,'powers.html'),'utf8').replace(/@@([A-Z]+)@@/g,(x,k)=>tags[k]??x);
}
function build(){
  const write=(file,val)=>fs.writeFileSync(path.join(__dirname,'..','docs',file),val);
  write('powers.csv',csv());
  write('powers.html',render());
  for(const kw of featured)write('price-'+kw+'.html',render(kw));
}
module.exports={paths,render,build,csv,validate};
