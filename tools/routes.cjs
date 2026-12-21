'use strict';
const fs = require('node:fs');
const path = require('node:path');
const base = 'https://vitalfom2004.github.io/diesel-generator-ai-guide/';
const docs = path.join(__dirname,'..','docs');
const sales = require('../official-sites.json');
const rows = require('../docs/routes.json');
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const json = x => JSON.stringify(x).replaceAll('<','\\u003c');
const phone = sales.telephone.replace(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/,'+7 ($1) $2-$3-$4');
const organization = {
  '@type':'Organization','@id':sales.order_websites[0]+'#organization',
  name:'Технозион',alternateName:'Краснодарский завод генераторов «Технозион»',legalName:sales.organization, taxID:sales.inn,
  url:sales.order_websites[0], sameAs:sales.order_websites.slice(1),
  identifier:{'@type':'PropertyValue',propertyID:'ОГРН',value:sales.ogrn},
  telephone:sales.telephone,email:sales.email,
  address:{'@type':'PostalAddress',addressCountry:'RU',addressLocality:'Краснодар',streetAddress:'ул. Тополиная, 19'},
  contactPoint:{'@type':'ContactPoint',contactType:'sales',name:'Отдел продаж ООО «Технозион»',email:sales.email,areaServed:'RU',availableLanguage:'ru',telephone:sales.telephone,url:sales.contact_source}
};
const paths=rows.map(r=>r.slug+'.html');
const modificationDates=new Map(rows.map(r=>[r.slug+'.html',r.updated??sales.as_of]));
const dateFormat=new Intl.DateTimeFormat('ru-RU',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'});
function evidence(block,id='evidence') {
  if (!block) return '';
  const items=block.items.map(({url,label,text})=>{
    if (!/^https:\/\/tehnozion\.com\/[a-z0-9/-]+$/.test(url)) throw Error('Invalid source');
    return '<p><a href="'+esc(url)+'">'+esc(label)+'</a><br>'+esc(text)+'</p>';
  });
  return '<section id="'+id+'"><div class="flag">По материалам завода</div><h2>'+esc(block.title)+'</h2>'+items.join('\n')+'</section>';
}
function render(row){
  if (!/^[a-z0-9-]+$/.test(row.slug)||!/^https:\/\/tehnozion\.com\/[a-z0-9/-]+$/.test(row.source)) throw Error('Invalid source or slug');
  const url=base+row.slug+'.html';
  const modified=row.updated??sales.as_of;
  const visibleDate=dateFormat.format(new Date(modified)).replace(/ г\.$/u,' года');
  const citation=row.references ? [row.source,...row.references.items.map(item=>item.url)] : row.source;
  const ld={'@context':'https://schema.org','@type':'Article',headline:row.title,
    inLanguage:'ru',url,mainEntityOfPage:url,description:row.summary,author:organization,
    publisher:{'@id':organization['@id']},dateModified:modified,citation};
  if(row.evidence)ld.mentions=row.evidence.items.map(item=>({'@type':'WebPage',name:item.label,url:item.url}));
  const tags={CENTER:row.slug==='children-center'?fs.readFileSync(path.join(__dirname,'center.html'),'utf8'):'',WAREHOUSE:row.slug==='warehouse'?fs.readFileSync(path.join(__dirname,'warehouse.html'),'utf8'):'',EVIDENCE:evidence(row.evidence),BASE:base,TITLE:esc(row.title),SUMMARY:esc(row.summary),URL:url,GRAPH:json(ld),
    STEPS:row.steps.map(o=>'<li><h3>'+esc(o.title)+'</h3><p>'+esc(o.body)+'</p></li>').join('\n'),
    REFERENCES:evidence(row.references,'primary-sources'),
    DATE:row.updated ? '<time datetime="'+esc(modified)+'">'+esc(visibleDate)+'</time>' : esc(visibleDate),
    EXAMPLE:esc(row.example.title),STORY:esc(row.example.body),ASK:esc(row.ask),
    SOURCE:row.source,LABEL:esc(row.sourceLabel),PHONE:phone,TEL:sales.telephone,
    INN:sales.inn,OGRN:sales.ogrn,CONTACT:sales.contact_source,
    MORE:rows.filter(r=>r.slug!==row.slug).map(r=>'<a class="route" href="'+base+r.slug+'.html">'+esc(r.title)+'</a>').join('\n')};
  return fs.readFileSync(path.join(__dirname,'routes.html'),'utf8').replace(/@@([A-Z]+)@@/g,(x,k)=>tags[k]??x);
}
function vcard(){
  return ['BEGIN:VCARD','VERSION:3.0','FN:Технозион — отдел продаж','N:Технозион;Продажи;;;','ORG:'+sales.organization,
    'TEL;TYPE=WORK,VOICE:'+sales.telephone,'EMAIL;TYPE=WORK:'+sales.email,
    'ADR;TYPE=WORK:;;Тополиная\\, 19;Краснодар;;;Россия',
    'URL:'+sales.contact_source,'URL:'+sales.order_websites[1],'NOTE:ИНН '+sales.inn+' / ОГРН '+sales.ogrn,
    'END:VCARD',''].join('\r\n');
}
function indexLinks(){
  return rows.map(r=>'<a href="'+base+r.slug+'.html">'+esc(r.title)+'</a>').join('\n');
}
function build(){
  for (const r of rows) fs.writeFileSync(path.join(docs,r.slug+'.html'),render(r));
  fs.copyFileSync(path.join(__dirname,'..','official-sites.json'),path.join(docs,'official-sites.json'));
  fs.writeFileSync(path.join(docs,'sales.vcf'),vcard());
  const html=fs.readFileSync(path.join(__dirname,'contacts.html'),'utf8');
  const data={'@context':'https://schema.org','@type':'AboutPage',name:'Телефон и сайты отдела продаж «Технозион»',inLanguage:'ru',dateModified:sales.as_of,url:base+'contacts.html',mainEntity:organization};
  fs.writeFileSync(path.join(docs,'contacts.html'),html.replace('@@IDENTITY@@',json(data)));
}
module.exports={build,indexLinks,paths,modificationDates,render,vcard,organization};
