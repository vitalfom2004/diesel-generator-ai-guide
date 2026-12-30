'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {organization} = require('./routes.cjs');
const data = require('./engine-catalog.json');
const names = {Yuchai:'Ючай', Weichai:'Вейчай, Вичай', Cummins:'Камминс',
  Ricardo:'Рикардо', Baudouin:'Бодуэн', Zion:'Зион'};
const versions = {open:'На раме', canopy:'В кожухе', chassis:'На шасси', container:'В контейнере'};
const tips = {
  Yuchai:'У станций на 80 и 100 кВт один код YC4A140L-D25. Различить их помогут альтернаторы WHB-80 и WHB-100.',
  Weichai:'Точного варианта на 30 кВт здесь нет. Если важен этот номинал, сравните другие марки. Если важен Weichai, проверьте с инженером нагрузку для станции на 35 кВт.',
  Cummins:'На 50 и 60 кВт встречается один и тот же 4BTA3.9-G11. Сверьте номинал всей станции по спецификации и паспорту.',
  Ricardo:'В паре на 15 и 20 кВт с мотором 4100D отличаются альтернаторы. Учтите, какие приборы будут работать в момент запуска насоса.',
  Baudouin:'Варианты на 24 и 32 кВт имеют разные двигатели. Если нужен автоматический ввод резерва, уточните, включены ли шкаф и его подключение в стоимость.',
  Zion:'Проверьте последнюю часть кода. У модели на 20 кВт двигатель 4100D, а на 30 кВт — 4100ZD.'
};
const canonical='https://vitalfom2004.github.io/diesel-generator-ai-guide/engines.html';
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const rub = n => n===null ? 'Цена по запросу' : 'от '+String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₽';

function render(d=data) {
  const keys=new Set();
  const powers=new Set();
  const groups = Object.keys(names).map(brand=>{
    const slug=brand.toLowerCase();
    const url='https://tehnozion.com/engines/'+slug;
    const cards=d.models.filter(row=>row.brand===brand).map(m=>{
      const key=slug+'-'+m.kw;
      if(keys.has(key)||!Number.isSafeInteger(m.kw)||m.kw<=0||!m.engine||!m.alternator ||
        !m.versions.open||!Object.hasOwn(m.versions,'canopy')||
        Object.keys(m.versions).some(k=>!Object.hasOwn(versions,k)))throw Error('Check model '+key);
      keys.add(key);
      powers.add(m.kw);
      const offers=Object.entries(versions).filter(([k])=>Object.hasOwn(m.versions,k)).map(([k,label])=>{
        const sku=(key+'-'+k).toUpperCase();
        const href='https://tehnozion.com/catalog/'+key+(k==='open'?'':'-'+k);
        const price=m.versions[k];
        if(price!==null&&(!Number.isSafeInteger(price)||price<=0))throw Error('Check price '+sku);
        return '<a data-variant="'+k+'" data-sku="'+sku+'" href="'+href+'"><span>'+label+'</span><b>'+rub(price)+'</b><small>'+sku+'</small></a>';
      });
      const caution=m.versions.canopy!==null&&m.versions.canopy<m.versions.open?
        '<p class="caution">Кожух указан дешевле рамы. До заказа запросите подтверждение обеих цен и состава поставки.</p>':'';
      return '<article data-kw="'+m.kw+'" data-code="'+esc(m.engine)+'" data-alt="'+esc(m.alternator)+'"><h3>'+brand+' · '+m.kw+' кВт</h3>'+
        '<p>Двигатель <b>'+esc(m.engine)+'</b> · Альтернатор <b>'+esc(m.alternator)+'</b></p>'+
        '<div class="offers">'+offers.join('')+'</div>'+caution+'</article>';
    });
    if(!cards.length)throw Error('Missing family '+brand);
    return '<section data-brand="'+brand+'" id="'+slug+'"><h2>'+brand+' <span>'+names[brand]+'</span></h2>'+
      '<p>'+tips[brand]+'</p><a class="detail" href="'+url+'#engine-comparison">Сравнение и документы '+brand+' →</a>'+
      '<div class="models">'+cards.join('\n')+'</div><a href="#top">Вернуться к подбору ↑</a></section>';
  });
  if(keys.size!==d.models.length)throw Error('Unknown brand');
  const title='Дизельные генераторы «Технозион» по модели двигателя и мощности';
  const schema={'@context':'https://schema.org','@type':'CollectionPage',url:canonical,
    name:title,publisher:organization,inLanguage:'ru',dateModified:d.checked,citation:d.source,
    mainEntity:{'@type':'ItemList',itemListElement:Object.keys(names).map((name,i)=>({
      '@type':'ListItem',position:i+1,name,url:'https://tehnozion.com/engines/'+name.toLowerCase()
    }))}};
  const tel=organization.telephone;
  const phone=tel.replace(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/,'+7 ($1) $2-$3-$4');
  const options=obj=>Object.entries(obj).map(([v,t])=>'<option value="'+esc(v)+'">'+esc(t)+'</option>').join('');
  const ranked=[...powers].sort((a,b)=>a-b);
  const fields={TITLE:title,TEL:tel,PHONE:phone,CANONICAL:canonical,DATE:d.checked.split('-').reverse().join('.'),
    SOURCE:esc(d.source),GRAPH:JSON.stringify(schema).replaceAll('<','\\u003c'),GROUPS:groups.join('\n'),
    BRANDS:options(Object.fromEntries(Object.entries(names).map(([b,n])=>[b,b+' · '+n]))),
    VERSIONS:options(versions),KW:options(Object.fromEntries(ranked.map(k=>[k,k+' кВт'])))};
  return fs.readFileSync(path.join(__dirname,'engines.html'),'utf8').replace(/@@([A-Z]+)@@/g,(_,k)=>fields[k]??_);
}
function build(){
  fs.writeFileSync(path.join(__dirname,'../docs/engines.html'),render());
}
module.exports={build,render};
