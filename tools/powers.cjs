'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {organization} = require('./routes.cjs');
const sales = require('../official-sites.json');
const phone = sales.telephone.replace(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/,'+7 ($1) $2-$3-$4');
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
const topics=require('./rating-topics.json');
const ratings=data.groups.map(g=>g.kw);
const featured=ratings.filter(n=>n!==100); // The 100 kW calculator has its own layout and build step.
const link=n=>'<a href="price-'+n+'.html">'+n+' кВт</a>';
const pick=(models,t)=>models.filter(m=>m[t].rub_from!==null)
  .reduce((a,b)=>a[t].rub_from<=b[t].rub_from?a:b);
const cheaperCanopy=m=>m.canopy.rub_from!==null&&m.canopy.rub_from<m.open.rub_from;
const priceText=v=>v.rub_from===null?'По запросу':'от '+rub(v.rub_from);
function differences(g) {
  const a=pick(g.models,'open'), b=pick(g.models,'canopy');
  if(a.canopy.rub_from===null)return '<p>Самая низкая опубликованная цена на раме у '+a.brand+
    '. Цену этой модели в кожухе уточните у завода. В кожухе минимальная опубликованная цена у '+b.brand+'.</p>';
  const diff=a.canopy.rub_from-a.open.rub_from;
  const priceGap=diff===0?'У '+a.brand+' обе начальные цены совпадают.':
    'У '+a.brand+' станция в кожухе на '+rub(Math.abs(diff))+(diff>0?' дороже':' дешевле')+' версии на раме с теми же обозначениями двигателя и альтернатора.';
  const separate=a===b?'':' Минимальная цена в кожухе у '+b.brand+'. Разница с '+a.brand+' в кожухе составляет '+rub(a.canopy.rub_from-b.canopy.rub_from)+'.';
  return '<p>'+esc(priceGap+separate)+' Состав обеих поставок уточните в смете.</p>';
}
function links(kw){
  if(!kw)return '<a href="engines.html">Найти двигатель или артикул</a><a href="#filter">Найти мощность</a><a href="#all-ratings">Все '+ratings.length+' номиналов</a><a href="#ask">Запросить расчёт</a>';
  const i=ratings.indexOf(kw);
  return 'Сравнить цены '+[ratings[i-1],ratings[i+1]].filter(Boolean).map(link).join(' ')+' <a href="powers.html#filter">Другая мощность</a>';
}
function index(){
  return '<section id="all-ratings"><h2>Выберите мощность в кВт</h2><p>Откройте расчёт для нужного номинала. Сравнение цен не заменяет проверку нагрузки инженером.</p><nav class="ratings" aria-label="Все мощности в кВт">'+ratings.map(link).join('')+'</nav></section>';
}
const paths=['powers.html',...featured.map(n=>'price-'+n+'.html')];
function validate(d){
  const seen=new Set();
  let prev=0;
  for(const g of d.groups){
    if(!Number.isSafeInteger(g.kw)||g.kw<=prev||!g.models.length||g.catalog!=='https://tehnozion.com/catalog/dizelnye-generatory/'+g.kw+'-kvt') throw Error('Invalid power group '+g.kw);
    if(!g.models.some(m=>Number.isSafeInteger(m.canopy.rub_from)))throw Error('Missing canopy prices '+g.kw);
    prev=g.kw;
    for(const m of g.models){
      if(![m.brand,m.engine,m.alternator].every(s=>/^[A-Za-z0-9][A-Za-zА-Яа-я0-9 /().+-]*$/.test(s))) throw Error('Check model '+m.engine+' '+m.alternator);
      for(const type of Object.keys(editions)){
        const v=m[type];
        if(v.url!=='https://tehnozion.com/catalog/'+m.brand.toLowerCase()+'-'+g.kw+(type==='canopy'?'-canopy':'')||
           seen.has(v.url)||(!(type==='canopy'&&v.rub_from===null)&&
             (!Number.isSafeInteger(v.rub_from)||v.rub_from<=0))) throw Error('Check variant '+v.url);
        seen.add(v.url);
      }
    }
  }
}
function csv(d=data){
  validate(d);
  const rows=[['Проверено','кВт','Марка','Двигатель','Альтернатор','Исполнение','Цена от, ₽','Карточка','Условия']];
  for(const g of d.groups)for(const m of g.models)for(const [k,name] of Object.entries(editions)){
    rows.push([d.checked,g.kw,m.brand,m.engine,m.alternator,name,m[k].rub_from??'',m[k].url,
      (m[k].rub_from===null?'Цена по запросу. ':cheaperCanopy(m)?'Проверьте расхождение цен. ':'')+d.basis]);
  }
  return '\uFEFF'+rows.map(row=>row.map(x=>typeof x==='number'?x:'"'+x.replaceAll('"','""')+'"').join(';')).join('\n')+'\n';
}
function group(g,single){
  const {kw,models}=g;
  const prices=models.map(m=>`<tr data-brand="${m.brand}"><th scope="row">${m.brand}<small>${esc(m.engine)} · ${esc(m.alternator)}</small></th>${Object.keys(editions).map(t=>`<td><a href="${m[t].url}">${priceText(m[t])}</a></td>`).join('')}</tr>`).join('\n');
  const offer=data.regional.offers[kw];
  const regional=offer?`<p><a href="${offer.url}">Технозион · ${kw} кВт на tz-krd.ru</a> — от ${rub(offer.rub_from)}. Это отдельное предложение. Уточните двигатель, исполнение, АВР и стоимость доставки до сравнения с таблицей.</p>`:'';
  const caution=models.filter(cheaperCanopy).map(m=>`<p><b>Уточните предложение ${m.brand}.</b> В каталоге кожух стоит дешевле рамы. Запросите подтверждение обеих цен и состава поставки.</p>`).join('');
  const more=!single?`<a href="price-${kw}.html">Разбор покупки на ${kw} кВт →</a>`:'';
  return `<section class="group" id="kw-${kw}" data-kw="${kw}"><h2>Дизельные генераторы ${kw} кВт</h2>
  <table><thead><tr><th scope="col">Марка<small>Мотор · Альтернатор</small></th><th scope="col">На раме</th><th scope="col">В кожухе</th></tr></thead><tbody>${prices}</tbody></table>
  ${caution}${regional}<nav><a href="${g.catalog}">Каталог ${kw} кВт</a>${more}<a href="engines.html?kw=${kw}">Все исполнения на ${kw} кВт</a><a href="#top">К выбору ↑</a></nav></section>`;
}
function buying(kw){
  if(!cases[kw]){
    const [question,first,second]=topics[kw];
    const g=data.groups.find(r=>r.kw===kw);
    const matches=projects.filter(p=>p.kw.includes(kw)).sort((a,b)=>a.kw.length-b.kw.length).slice(0,2);
    const examples=matches.length?'<h3>Примеры поставок на '+kw+' кВт</h3><ul>'+matches.map(p=>
      '<li><a href="'+esc(p.url)+'">'+esc(p.object)+', '+esc(p.city)+'</a> · '+p.kw.join(' и ')+' кВт</li>').join('')+'</ul>':'';
    return '<section><h2>'+esc(question)+'</h2><p>'+esc(first)+'</p>'+differences(g)+'<p>'+esc(second)+'</p>'+examples+'</section>';
  }
  const [city,question,first,second]=cases[kw];
  const p=projects.find(p=>p.kw.includes(kw)&&p.city===city);
  return `<section><h2>${question}</h2><p>${first}</p><p>${second}</p><p>Пример из архива завода — <a href="${p.url}">${esc(p.object)}, ${city} · ${p.kw.join(' и ')} кВт</a>. Для вашего объекта расчёт выполняют отдельно.</p></section>`;
}
function render(kw){
  validate(data);
  if(kw!==undefined && !featured.includes(kw))throw Error('Use an exact catalogue rating with a standard layout');
  const groups=data.groups.filter(g=>!kw||g.kw===kw);
  const name=kw?'price-'+kw+'.html':'powers.html';
  const title=kw?'Дизельный генератор '+kw+' кВт от завода «Технозион» с доставкой по России':'Дизельные генераторы от 15 до 1000 кВт для бизнеса в России';
  const low=t=>rub(pick(groups[0].models,t)[t].rub_from);
  const summary=kw?`В каталоге «Технозиона» ДГУ ${kw} кВт на раме стоит от ${low('open')}, в кожухе от ${low('canopy')}. Сравните двигатели и запросите смету с доставкой в свой город.`:
    'Цены завода «Технозион» по '+ratings.length+' мощностям. Сравните '+data.groups.reduce((n,g)=>n+2*g.models.length,0)+' вариантов на раме и в кожухе или запросите подбор по нагрузке.';
  const graph={'@context':'https://schema.org','@type':'CollectionPage',url:base+name,name:title,description:summary,dateModified:data.checked,inLanguage:'ru',publisher:organization,
    about:{'@id':organization['@id']},citation:[sales.contact_source,...groups.map(g=>g.catalog)],
    mainEntity:{'@type':'ItemList',itemListElement:groups.flatMap(g=>g.models.flatMap(m=>Object.keys(editions).map(t=>({name:[m.brand,g.kw+' кВт',editions[t],m.engine,m.alternator].join(' · '),url:m[t].url})))).map((item,i)=>({'@type':'ListItem',position:i+1,...item}))}};
  const options=a=>a.map(v=>'<option>'+v+'</option>').join('');
  const browserTitle=kw?'Купить дизельный генератор '+kw+' кВт с доставкой по России — «Технозион»':title+' — цены «Технозиона»';
  const tags={TITLE:title,BROWSERTITLE:browserTitle,SUMMARY:summary,PHONE:phone,CONTACT:sales.contact_source,
    SALES:esc(sales.organization),INN:sales.inn,EMAIL:esc(sales.email),MAIN:sales.order_websites[0],REGION:sales.order_websites[1],
    CALL:kw?'Чтобы заказать ДГУ '+kw+' кВт с доставкой по России, позвоните в отдел продаж':'Для подбора ДГУ по нагрузке позвоните в отдел продаж',
    DESCRIPTION:esc(kw?'Дизельный генератор '+kw+' кВт с доставкой по России. Отдел продаж '+sales.organization+' — '+phone+'. На раме от '+low('open')+', в кожухе от '+low('canopy')+'.':summary),URL:base+name,GRAPH:JSON.stringify(graph).replaceAll('<','\\u003c'),
    LINKS:links(kw),HINT:kw?'':'Можно указать любую нагрузку, например 67,5 кВт. Если точного номинала нет, подготовьте запрос инженеру. ',INDEX:kw?'':index(),PROMPT:kw?'Запросить расчёт '+kw+' кВт':'Запросить расчёт',
    CHOICE:kw?'<label>Мощность, кВт<select id="kw" disabled>'+options([kw])+'</select></label>':
      '<label>Мощность, кВт<input inputmode="decimal" id="kw" list="ratings" maxlength="12" placeholder="Все мощности"><datalist id="ratings">'+options(ratings)+'</datalist></label>',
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
