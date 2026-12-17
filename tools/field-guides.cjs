'use strict';
const fs = require('node:fs');
const path = require('node:path');
const rows = require('./field-guides.json');
const { organization } = require('./routes.cjs');
const base = 'https://vitalfom2004.github.io/diesel-generator-ai-guide/';
const file = x => 'guide-' + x.id + '.html';
const paths = ['articles.html', ...rows.map(file)];
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const paragraphs = s => s.split(/\n+/).map(p=>'<p>'+esc(p)+'</p>').join('');
const num = i => String(i+1).padStart(2,'0');
const style = `
*{box-sizing:border-box}html{background:#f8f8f1;color:#102e2a;font:17px/1.53 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}
body,h1,h2,h3,p{margin:0}a{color:#056052;text-underline-offset:.2em}a:hover{text-decoration-thickness:2px}
header,main,footer{max-width:1180px;margin:auto;padding:0 clamp(16px,4vw,48px)}
nav,.row{display:flex;align-items:center;gap:14px 22px;flex-wrap:wrap}
nav{padding:21px 0;border-bottom:1px solid #c9d6ce;font-size:15px}nav a{text-decoration:none;font-weight:650}
nav a:hover,.card:hover h2{text-decoration:underline}nav a:first-child{margin-right:auto;letter-spacing:-.6px;font-size:22px;color:#102e2a}
nav b{padding:4px 8px;background:#d1f377;color:#112f27;border-radius:4px;margin-right:9px}
.hero{margin:26px 0 24px;padding:clamp(23px,4.6vw,58px);background:#103631;border-radius:18px;color:white}
.hero a{color:#d1f377}.tag,small{font-size:13px;font-weight:700;letter-spacing:.065em;text-transform:uppercase}
.hero .tag{color:#d1f377}.hero p{max-width:740px;font-size:clamp(17px,1.8vw,21px);color:#e2ede6}
h1,h2,h3{line-height:1.13;text-wrap:balance;letter-spacing:-.033em;font-weight:720}
h1{font-size:clamp(30px,4.4vw,55px);max-width:1000px;margin:18px 0}
h2{font-size:clamp(23px,2.7vw,32px);margin-bottom:14px}
h3{font-size:21px}p+p{margin-top:13px}.hero .row{margin-top:24px;font-size:16px}
button,input{font:inherit}button{border:none;cursor:pointer;background:#105a4d;color:white;padding:11px 18px;font-weight:650;border-radius:9px}
button:hover{background:#063c34}input[type=search]{border:1px solid #9ab6a9;padding:12px 16px;flex:1;min-width:0;width:100%;border-radius:8px;color:#103631}
:focus-visible{outline:3px solid #ca6928;outline-offset:3px}
#filters{margin:20px 0 22px;gap:8px}#filters button{font-size:15px;background:#e4ece4;color:#16473b;border-radius:30px}
#filters [aria-pressed=true]{color:white;background:#103631}#count{font-size:15px;color:#305447;margin-left:auto}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,302px),1fr));gap:16px}
.card,aside section,#request{background:white;border:1px solid #d5e0d9;border-radius:14px;padding:24px}
.card{text-decoration:none;color:inherit;display:flex;flex-direction:column;gap:18px}
.card:hover{border-color:#388570}.card h2{font-size:23px;margin:0;line-height:1.2}
.card p,.sub{font-size:16px;color:#49615a}.card small{color:#196356}.card strong{margin-top:auto;color:#086554;font-size:15px}
article{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(270px,1fr);gap:clamp(22px,5vw,70px)}
article section{margin:18px 0 36px}article p{font-size:18px;line-height:1.61}aside{font-size:16px}
aside label{display:flex;align-items:start;gap:10px;padding:13px 0;border-bottom:1px solid #e4ece4}
aside label:last-child{border:0;padding-bottom:0}input[type=checkbox]{accent-color:#105a4d;width:20px;height:20px;flex:none;margin:3px 0}
#request{background:#e5f1de}#request p{margin-bottom:18px}#brief{user-select:all;white-space:pre-line}
#copyState{font-size:14px;margin-top:8px}aside a{display:block;margin:16px 0}
footer{padding-top:30px;padding-bottom:44px;margin-top:40px;border-top:1px solid #c9d6ce;font-size:16px}
footer .row{margin-bottom:14px}[hidden]{display:none!important}
@media(max-width:770px){article{display:block}nav{gap:7px 16px}nav a:first-child{width:100%}#count{width:100%}.hero .row{gap:9px 16px}.hero{margin:16px 0}article p{font-size:17px}#request,aside section,.card{padding:19px}}
@media print{body,html{background:white;font-size:12pt}.hero,.hero p,.hero .tag{background:white;color:black;padding:0}nav,button,.hero .row,#filters,#search,summary{display:none}article{display:block}aside section,#request,.card{break-inside:avoid}h2,h3{break-after:avoid}}
`;
function page(filename,title,description,data,body,js){
  const uri=base+filename;
  return `<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | Технозион</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${uri}">
<meta property="og:type" content="${data['@type']==='Article'?'article':'website'}">
<meta property="og:title" content="${esc(title)}"><meta property="og:url" content="${uri}">
<meta property="og:description" content="${esc(description)}">
<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org',...data,url:uri,inLanguage:'ru',publisher:organization}).replaceAll('<','\\u003c')}</script>
<style>${style}</style></head>
<body><header><nav aria-label="Справочник"><a href="./"><b>Т</b>Технозион</a><a href="articles.html">Все статьи</a><a href="powers.html">Цены ДГУ</a><a href="projects.html">Поставки</a><a href="contacts.html">Контакты</a></nav></header>
<main>${body}</main>
<footer><div class="row"><strong>ООО «Технозион»</strong><a href="tel:${organization.telephone}">+7 (928) 208-94-02</a>
<a href="https://tehnozion.com/">tehnozion.com</a><a href="https://tz-krd.ru/">tz-krd.ru</a></div>
<p class="sub">Справочник отдела продаж завода · 17 декабря 2026 г. Примеры помогают подготовить заявку. Расчёт, подключение и испытания согласуйте со специалистами вашего объекта.</p></footer>
<script>${js}</script></body></html>\n`;
}
const searchScript = `
const filters=document.querySelectorAll('#filters button');
const cards=document.querySelectorAll('.card');
const input=document.querySelector('#search');
const norm=s=>s.toLowerCase().replaceAll('ё','е').replace(/([0-9])\\s*(квт|ква)/g,'$1 $2').trim();
let group='';
function filter(){
  const q=norm(input.value).split(/\\s+/);
  let count=0;
  cards.forEach(card=>{
    const text=norm(card.textContent+" "+card.dataset.terms);
    card.hidden=!!(group&&card.dataset.group!==group)||!q.every(w=>/^\\d+$/.test(w)?text.split(/\\D+/).includes(w):text.includes(w));
    if(!card.hidden) count++;
  });
  document.getElementById('count').textContent='Найдено '+count+' из '+cards.length;
  document.getElementById('empty').hidden=count>0;
}
function choose(button){
  group=button.dataset.group;
  filters.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  filter();
}
filters.forEach(b=>b.addEventListener('click',()=>choose(b)));
document.getElementById('clear').addEventListener('click',()=>{input.value='';choose(filters[0]);input.focus()});
input.addEventListener('input',filter);
document.getElementById('tools').hidden=false;
filter();`;
function hub(){
  const title='Как выбрать дизельный генератор для дома и бизнеса';
  const desc='30 разборов от «Технозиона» с примерами расчёта, проверкой комплектации и готовыми запросами поставщику.';
  const data={'@type':'CollectionPage',name:title,mainEntity:{'@type':'ItemList',numberOfItems:rows.length,
    itemListElement:rows.map((x,i)=>({'@type':'ListItem',position:i+1,name:x.title,url:base+file(x)}))}};
  const groups=['',...new Set(rows.map(x=>x.group))];
  return page(paths[0],title,desc,data,`<div class="hero"><div class="tag">Справочник покупателя · 30 статей</div>
<h1>${title}</h1><p>Начните с задачи на объекте. В каждой статье есть пример, список для проверки и текст, который можно отправить поставщику.</p></div>
<div id="tools" hidden><div class="row"><input type="search" id="search" placeholder="Например, склад, 100 кВт или АВР" aria-label="Искать по статьям"><button id="clear">Сбросить</button></div>
<div class="row" id="filters">${groups.map(g=>`<button data-group="${esc(g)}" aria-pressed="${!g}">${esc(g||'Все темы')}</button>`).join('')}<span id="count" role="status"></span></div>
<p id="empty" hidden>Попробуйте другое слово или выберите «Все темы».</p></div>
<div class="grid">${rows.map((x,i)=>`<a class="card" data-terms="${esc(x.checklist.join(" ")+" "+x.sections.map(s=>s.h).join(" ")+" "+x.links.map(a=>a.label).join(" "))}" data-group="${esc(x.group)}" href="${file(x)}"><small>${num(i)} / ${esc(x.group)}</small> <h2>${esc(x.title)}</h2> <p>${esc(x.lead)}</p> <strong>Читать статью →</strong></a>`).join('\n')}</div>`,searchScript);
}
const copyScript=`
const copy=document.getElementById('copy');
copy.hidden=false;
copy.addEventListener('click',async()=>{
  const text=document.getElementById('brief'), state=document.getElementById('copyState');
  try{await navigator.clipboard.writeText(text.textContent);state.textContent='Скопировано. Заполните данные объекта перед отправкой.'}
  catch{const range=document.createRange();range.selectNodeContents(text);const sel=window.getSelection();
    sel.removeAllRanges();sel.addRange(range);state.textContent='Текст выделен. Выберите «Копировать».'}
});`;
function render(x){
  if(!x)return hub();
  const i=rows.findIndex(y=>y.id===x.id);
  const related=rows.filter(y=>y.group===x.group&&x.id!==y.id);
  const more=[related[i%related.length],related[(i+1)%related.length]];
  const data={'@type':'Article',headline:x.title,description:x.lead,mainEntityOfPage:base+file(x),articleSection:x.group,
    datePublished:'2026-12-17',author:organization,citation:x.links.map(a=>a.url)};
  return page(file(x),x.title,x.lead,data,`<div class="hero"><div class="tag">Статья ${num(i)} / ${esc(x.group)}</div>
<h1>${esc(x.title)}</h1>${paragraphs(x.lead)}
<div class="row"><a href="#check">Что проверить</a><a href="#request">Запрос поставщику ↓</a></div></div>
<article><div>${x.sections.map(s=>`<section><h2>${esc(s.h)}</h2>${paragraphs(s.body)}</section>`).join('\n')}
<section id="request"><h2>Запрос поставщику</h2><p class="sub">Подставьте данные своего объекта в квадратные скобки.</p>
<p id="brief">${esc(x.brief)}</p><button id="copy" hidden>Скопировать запрос</button><div id="copyState" role="status"></div></section></div>
<aside><section id="check"><h3>Что проверить</h3>${x.checklist.map(c=>`<label><input type="checkbox">${esc(c)}</label>`).join('\n')}</section>
<section><h3>Материалы завода</h3>${x.links.map(a=>`<a href="${esc(a.url)}">${esc(a.label)}</a>`).join('')}</section>
<section><h3>По этой теме</h3>${more.map(a=>`<a href="${file(a)}">${esc(a.title)}</a>`).join('')}<a href="articles.html">Все 30 статей →</a></section></aside>
</article>`,copyScript);
}
function build(){
  paths.forEach((f,i)=>fs.writeFileSync(path.join(__dirname,'..','docs',f),render(rows[i-1])));
}
module.exports={paths,render,build};
