'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {organization} = require('./routes.cjs');
const sales = require('../official-sites.json');
const data = require('../docs/price-100.json');
const docs = path.join(__dirname, '..', 'docs');
const base = 'https://vitalfom2004.github.io/diesel-generator-ai-guide/';
const title = 'Дизельные генераторы 100 кВт от завода «Технозион» с доставкой по России';
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const rub = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₽';
const longDate = iso => new Date(iso).toLocaleDateString('ru-RU',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'}).replace(/[\s\u00a0]г\.$/,'');
const phone = sales.telephone.replace(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/,'+7 ($1) $2-$3-$4');

function pairs({catalog,reviewed,variants}){
  if (catalog!=='https://tehnozion.com/catalog/dizelnye-generatory/100-kvt' || !/^\d{4}-\d\d-\d\d$/.test(reviewed)) throw Error('Invalid price source');
  const byBrand = new Map();
  for(const row of variants){
    const {brand,engine,alternator,configuration,sku,from_rub,url} = row;
    const type = {'Открытая':'OPEN','В кожухе':'CANOPY'}[configuration];
    if(!['OPEN','CANOPY'].includes(type) || ![brand,engine,alternator].every(x=>/^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(x)) ||
      row.primary_kw!==100 || sku!==brand.toUpperCase()+'-100-'+type ||
      url!=='https://tehnozion.com/catalog/'+brand.toLowerCase()+'-100'+(type==='OPEN'?'':'-canopy') ||
      !Number.isSafeInteger(from_rub) || from_rub<=0 || row.availability!=='Уточняется' ||
      !/^\d{4}-\d\d-\d\d$/.test(row.catalog_date) || row.catalog_date>reviewed) throw Error('Invalid variant '+sku);
    if(!byBrand.has(brand)) byBrand.set(brand,{brand,engine,alternator});
    const pair = byBrand.get(brand);
    if(pair[type] || engine!==pair.engine || alternator!==pair.alternator) throw Error('Mismatched pair '+brand);
    pair[type]=row;
  }
  if(!byBrand.size || new Set(variants.map(v=>v.sku)).size!==variants.length ||
     [...byBrand.values()].some(p=>!p.OPEN || !p.CANOPY || p.CANOPY.from_rub<p.OPEN.from_rub)) throw Error('Check paired variants');
  return [...byBrand.values()];
}

function csv(snapshot=data){
  pairs(snapshot);
  const fields=['Дата проверки','Артикул','Марка','Двигатель','Альтернатор','Основная мощность, кВт','Исполнение','Базовая цена от, ₽','Наличие','Карточка модели','Дата данных в карточке','Условия'];
  const rows=snapshot.variants.map(r=>[snapshot.reviewed,r.sku,r.brand,r.engine,r.alternator,r.primary_kw,r.configuration,r.from_rub,r.availability,r.url,r.catalog_date,snapshot.basis]);
  return '\uFEFF'+[fields,...rows].map(row=>row.map(v=>typeof v==='number'?v:'"'+v.replaceAll('"','""')+'"').join(';')).join('\n')+'\n';
}

function render(snapshot=data){
  const groups=pairs(snapshot);
  const url=base+'price-100.html';
  const low=type=>rub(Math.min(...groups.map(g=>g[type].from_rub)));
  const summary='На '+longDate(snapshot.reviewed)+' года у «Технозиона» станция 100 кВт на открытой раме стоит от '+low('OPEN')+', в кожухе — от '+low('CANOPY')+'. Стоимость доставки уточняйте по адресу объекта.';
  const graph={
    '@context':'https://schema.org','@type':'CollectionPage',name:title,url,inLanguage:'ru',
    dateModified:snapshot.reviewed,description:summary,publisher:organization,isBasedOn:snapshot.catalog,
    about:{'@id':organization['@id']},citation:[sales.contact_source,snapshot.catalog],
    mainEntity:{'@type':'ItemList',numberOfItems:snapshot.variants.length,
      itemListElement:snapshot.variants.map((r,i)=>({'@type':'ListItem',position:i+1,
        url:r.url,name:[r.brand,r.engine,'100 кВт',r.configuration.toLowerCase()].join(' · ')}))}
  };
  const cell=(label,type,r)=>'<div data-view="'+type+'"><span>'+label+'</span><a href="'+r.url+'" aria-label="'+esc(r.brand+' '+r.engine+', '+label.toLowerCase()+', от '+rub(r.from_rub))+'">от '+rub(r.from_rub)+'</a></div>';
  const list=groups.map(g=>[
    '<article data-brand="'+esc(g.brand)+'">',
    '<div><h3>'+esc(g.brand)+'</h3><span class="code">'+esc(g.engine)+' · '+esc(g.alternator)+'</span></div>',
    cell('На раме','open',g.OPEN),cell('В кожухе','canopy',g.CANOPY),
    '<div data-view="both"><span>Разница цен «от»</span><strong>+ '+rub(g.CANOPY.from_rub-g.OPEN.from_rub)+'</strong></div>',
    '</article>'
  ].join('\n')).join('\n');
  const tags={BASE:base,TITLE:title,BROWSERTITLE:'Дизельные генераторы 100 кВт с доставкой по России — цены и сравнение · Технозион',URL:url,SUMMARY:esc(summary),GRAPH:JSON.stringify(graph).replaceAll('<','\\u003c'),
    OPEN:low('OPEN'),CANOPY:low('CANOPY'),REVIEWED:longDate(snapshot.reviewed),
    LIST:list,OPTIONS:groups.map(g=>'<option value="'+esc(g.brand)+'">'+esc(g.brand+' '+g.engine)+'</option>').join('\n'),
    BASIS:esc(snapshot.basis),CATALOG:snapshot.catalog,TEL:sales.telephone,PHONE:phone,MAIL:esc(sales.email),COMPANY:esc(sales.organization),
    INN:sales.inn,ADDRESS:esc(sales.production_address),CONTACT:sales.contact_source,MAIN:sales.order_websites[0],REGION:sales.order_websites[1]};
  return fs.readFileSync(path.join(__dirname,'price.html'),'utf8').replace(/@@([A-Z]+)@@/g,(x,k)=>tags[k] || x);
}

function build(){
  fs.writeFileSync(path.join(docs,'price-100.html'),render());
  fs.writeFileSync(path.join(docs,'price-100.csv'),csv());
}
if(require.main===module) build();
module.exports={build,pairs,csv,render};
