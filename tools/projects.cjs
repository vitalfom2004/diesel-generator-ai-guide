'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {organization} = require('./routes.cjs');
const sales = require('../official-sites.json');
const catalog = require('../docs/projects.json');
const docs = path.join(__dirname, '..', 'docs');
const base = 'https://vitalfom2004.github.io/diesel-generator-ai-guide/';
const title = 'Дизельные генераторы для разных объектов · проекты Технозиона';
const topics = {
  warehouse: ['Склады и логистика', 'Какие ворота, холодильные установки и линии учёта должны работать одновременно? Выделите компрессоры, которые могут запуститься вместе после отключения.'],
  build: ['Строительство и монтаж', 'Какие механизмы понадобятся на каждом этапе стройки? Укажите режим работы и расстояния до точек подключения.'],
  office: ['Офисы и услуги', 'Нужно ли резервировать весь офис или только рабочие места, серверную и связь? Как долго эти системы питаются от ИБП?'],
  trade: ['Торговля и автоцентры', 'Потребуется ли одновременно питать кассы, освещение, вывеску и технологическое оборудование? Уточните, что нельзя остановить даже при закрытии торгового зала.'],
  hotel: ['Гостиницы и отдых', 'Какие зоны останутся открыты при отключении? Составьте отдельные перечни для номерного фонда, кухни и инженерных систем.'],
  house: ['Частные дома', 'Будут ли насос, отопление и бытовая техника работать одновременно? Укажите фазы потребителей и допустимый перерыв в питании каждого из них.'],
  farm: ['Сельское хозяйство', 'Какие процессы зависят от времени года и не могут ждать? Сверьте максимальную одновременную нагрузку вентиляции, насосов и подогрева.'],
  food: ['Пищевые предприятия и холод', 'Сколько компрессоров работает при максимальной загрузке? Приложите данные по пуску и допустимому времени остановки холодильного контура.'],
  materials: ['Стройматериалы и деревообработка', 'Что придётся перезапускать под нагрузкой? Запишите мощность приводов и проверьте с инженером возможную последовательность пуска.'],
  metal: ['Металлообработка и оборудование', 'Какие станки должны завершить цикл при пропадании сети? Уточните требования к качеству питания электроники и силовых приводов.'],
  goods: ['Выпуск и упаковка товаров', 'Какие участки нельзя останавливать в середине партии? Укажите очередность запуска линии, вытяжки и вспомогательных систем.'],
  social: ['Образование и городские службы', 'Каким системам требуется непрерывное питание? Запросите у проектировщика перечень обязательных нагрузок и требования к резервированию.'],
  plant: ['Другие производства', 'Нужен ли резерв одного участка или всей площадки? По каждому вводу соберите измерения пикового потребления и режим смен.']
};
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const phone = sales.telephone.replace(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/,'+7 ($1) $2-$3-$4');

function power(kw) {
  if (kw.length === 1) return kw[0]+' кВт';
  return kw[0]===kw[1] ? '2 × '+kw[0]+' кВт' : kw[0]+' и '+kw[1]+' кВт';
}

function validate({reviewed,source,projects}) {
  if (!/^\d{4}-\d\d-\d\d$/.test(reviewed) || source!=='https://tehnozion.com/projects' ||
      !Array.isArray(projects) || !projects.length) throw Error('Invalid project collection');
  const urls = new Set(), matches = new Set();
  for (const r of projects) {
    if (!Object.hasOwn(topics,r.topic) || ![r.city,r.object].every(x=>typeof x==='string' && x.trim()) ||
        (r.detail!==undefined && (typeof r.detail!=='string' || !r.detail.trim())) ||
        !Array.isArray(r.kw) || r.kw.length<1 || r.kw.length>2 || !r.kw.every(x=>Number.isSafeInteger(x)&&x>0) ||
        !/^https:\/\/tehnozion\.com\/projects\/[a-z0-9-]+$/.test(r.url)) throw Error('Invalid project');
    const key = [r.city,r.object,power(r.kw)].join('|');
    if (urls.has(r.url) || matches.has(key)) throw Error('Duplicate project');
    urls.add(r.url);
    matches.add(key);
  }
}

function row(r) {
  const kw = power(r.kw);
  const label = [r.city,r.object,kw].join(' · ');
  return [
    '<li data-kw="'+r.kw.join(',')+'">',
    '<span class="place">'+escape(r.city)+'</span>',
    '<div><a class="source" href="'+r.url+'" aria-label="'+escape(label)+'">'+escape(r.object)+'</a>'+
      (r.detail ? '<small>'+escape(r.detail)+'</small>' : '')+'</div>',
    '<strong>'+kw+'</strong>',
    '<label class="pick js"><input type="checkbox" aria-label="Сравнить · '+escape(label)+'"><span>Сравнить</span></label>',
    '</li>'
  ].join('');
}

function render(snapshot=catalog) {
  validate(snapshot);
  const url=base+'projects.html';
  const {projects,source,reviewed}=snapshot;
  const groups=Object.entries(topics).map(([id,[label,question]])=>({
    id,label,question,rows:projects.filter(r=>r.topic===id)
  })).filter(group=>group.rows.length);
  const places=[...new Set(projects.map(r=>r.city))].sort((a,b)=>a.localeCompare(b,'ru'));
  const powers=[...new Set(projects.flatMap(r=>r.kw))].sort((a,b)=>a-b);
  const description='Подбор примеров ДГУ по месту, типу объекта и мощности. Сравните проекты и составьте запрос на расчёт и доставку в свой город.';
  const graph={
    '@context':'https://schema.org','@type':'CollectionPage',url,name:title,description,
    inLanguage:'ru',publisher:organization,dateModified:reviewed,isBasedOn:source,
    mainEntity:{'@type':'ItemList',numberOfItems:projects.length,
      itemListElement:groups.flatMap(g=>g.rows).map((r,i)=>({
        '@type':'ListItem',position:i+1,url:r.url,name:[r.city,r.object,power(r.kw)].join(' · ')
      }))}
  };
  const tags={
    BASE:base,URL:url,TITLE:title,SUMMARY:description,COUNT:String(projects.length),
    GRAPH:JSON.stringify(graph).replaceAll('<','\\u003c'),
    PLACES:places.map(v=>'<option value="'+escape(v)+'"></option>').join(''),
    OPTIONS:groups.map(g=>'<option value="'+g.id+'">'+escape(g.label)+'</option>').join(''),
    POWERS:powers.map(n=>'<option value="'+n+'">'+n+' кВт</option>').join(''),
    DATA:groups.map(g=>[
      '<section class="group" id="'+g.id+'">',
      '<h2>'+escape(g.label)+'</h2>',
      '<p class="question">'+escape(g.question)+'</p>',
      '<ul>',...g.rows.map(row),'</ul></section>'
    ].join('\n')).join('\n'),
    INN:sales.inn,TEL:sales.telephone,PHONE:phone,COMPANY:escape(sales.organization),
    MAIN:sales.order_websites[0],REGION:sales.order_websites[1],CONTACT:sales.contact_source,
    SOURCE:source,DATE:reviewed.split('-').reverse().join('.')
  };
  return fs.readFileSync(path.join(__dirname,'projects.html'),'utf8').replace(/@@([A-Z]+)@@/g,(x,k)=>tags[k] || x);
}

function build(){
  fs.writeFileSync(path.join(docs,'projects.html'),render());
}
if(require.main===module) build();
module.exports={build,power,render,validate,topics};
