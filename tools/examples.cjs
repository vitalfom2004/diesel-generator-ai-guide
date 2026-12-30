'use strict';
const fs=require('node:fs');
const path=require('node:path');
const base='https://vitalfom2004.github.io/diesel-generator-ai-guide/';
const docs=path.join(__dirname,'..','docs');
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function render(rows){
  const cards=rows.map(r=>{
    if(!/^https:\/\/tehnozion\.com\/projects\/[a-z0-9-]+$/.test(r.url)||!/^[a-z0-9-]+$/.test(r.id)) throw new Error('Bad source or id');
    const loads=r.loads.length?r.loads.map(x=>'<li>'+esc(x)+'</li>').join(''):'<li>Список нагрузок не опубликован</li>';
    return [
      '<article id="'+r.id+'" data-type="'+esc(r.type)+'">',
      '<div class="row"><a class="place" href="#'+r.id+'">'+esc(r.city)+'</a><b class="kw">'+r.kw+' кВт</b></div>',
      '<h2>'+esc(r.object)+'</h2>',
      '<div class="sub">'+esc(r.region)+(r.housing==='Не указано'?' · исполнение не указано':' · '+esc(r.housing))+'</div>',
      '<ul>'+loads+'</ul><p>'+esc(r.reason)+'</p>',
      '<blockquote><b>Что спросить для своего объекта</b><span>'+esc(r.question)+'</span></blockquote>',
      '<div class="row"><button type="button" class="js request">Собрать запрос</button>',
      '<a href="'+r.url+'?utm_source=github&amp;utm_medium=referral&amp;utm_campaign=dgu_ai&amp;utm_content=case_'+r.id+'">Проект завода ↗</a></div>',
      '</article>'
    ].join('\n');
  });
  const ld={
    '@context':'https://schema.org','@type':'Dataset',
    name:'Дизельные генераторы на объектах. '+rows.length+' проектов «Технозиона»',
    description:'Мощность в кВт, исполнение, опубликованные нагрузки и ссылки на описания проектов производителя. Выборка не предназначена для расчёта мощности по типу объекта.',
    inLanguage:'ru',url:base+'examples.html',dateModified:'2026-12-16',
    creator:{'@type':'Organization',name:'ООО «Технозион»',url:'https://tehnozion.com/'},
    isBasedOn:rows.map(r=>r.url),
    distribution:[['csv','text/csv'],['json','application/json']].map(([ext,encodingFormat])=>({
      '@type':'DataDownload',encodingFormat,contentUrl:base+'examples.'+ext
    }))
  };
  const filters=[...new Set(rows.map(r=>r.type))].map(k=>'<option>'+esc(k)+'</option>').join('');
  return fs.readFileSync(path.join(__dirname,'examples.html'),'utf8')
    .replace('@@FILTERS@@',filters).replace('@@DATA@@',JSON.stringify(ld).replaceAll('<','\\u003c'))
    .replace('@@PROJECTS@@',cards.join('\n')).replaceAll('@@COUNT@@',String(rows.length));
}
function csv(rows){
  const keys=['id','type','city','region','object','kw','housing','loads','reason','question','url','reviewed'];
  const quote=s=>'"'+String(s).replaceAll('"','""')+'"';
  return '\ufeff'+[keys.join(','),...rows.map(row=>keys.map(k=>quote(k==='loads'?row.loads.join(' | '):row[k])).join(','))].join('\n')+'\n';
}
function sitemap(){
  const routes=require('./routes.cjs');
  const pages=[
    '', 'examples.html', 'estimate.html', 'contacts.html', ...routes.paths,
    'price-100.html', 'projects.html', ...require('./powers.cjs').paths,
    'engines.html', ...require('./field-guides.cjs').paths
  ];
  const entries=pages.map(page=>{
    const defaultDate=['examples.html','estimate.html'].includes(page)?'2026-12-16':'2026-12-17';
    const modified=page==='engines.html'?require('./engine-catalog.json').checked:
      page==='price-100.html'?require('../docs/price-100.json').reviewed:
      require('./powers.cjs').paths.includes(page)?require('../docs/powers.json').checked:
      page===''?'2026-12-30':routes.modificationDates.get(page)??defaultDate;
    return '  <url>\n    <loc>'+base+page+'</loc>\n    <lastmod>'+modified+'</lastmod>\n  </url>';
  });
  return ['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,'</urlset>',''].join('\n');
}
function build(){
  const data=JSON.parse(fs.readFileSync(path.join(docs,'examples.json'),'utf8'));
  for(const [file,out] of [['examples.html',render(data)],['examples.csv',csv(data)],['sitemap.xml',sitemap()]]){
    fs.writeFileSync(path.join(docs,file),out);
  }
}
module.exports={render,csv,sitemap,build};
