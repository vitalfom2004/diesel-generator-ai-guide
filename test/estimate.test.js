'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const dir=path.basename(__dirname)==='test'?path.join(__dirname,'..','docs'):__dirname;
const html=fs.readFileSync(path.join(dir,'estimate.html'),'utf8');
const scripts=Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g),m=>m[1]);
const {parseAmount,calculate,fields,difference,letter}=vm.runInNewContext(scripts[0]+'\n;({parseAmount,calculate,fields,difference,letter})');
function offer(extra={}){
 return {base:'401 000',...Object.fromEntries(fields.map(([key])=>[key,'included'])),...extra};
}
test('Денежные суммы разбираются до копейки и не допускают обрезку',()=>{
 for(const s of ['1 234,56','1\u00a0234.56','1\u202f234,56','1234.56'])assert.equal(parseAmount(s),123456);
 assert.equal(parseAmount('0,1'),10);
 assert.equal(parseAmount('  '),null);
 for(const s of ['1.234','2e5','-1','1 00','100 руб','0x10','99,', '1234567890123'])assert.ok(Number.isNaN(parseAmount(s)));
});
test('Открытая позиция блокирует сравнение при любой стоимости комплекта',()=>{
 const empty=calculate({});
 assert.equal(empty.complete,false);assert.equal(empty.missing.length,fields.length+1);
 for(const [key] of fields){
  for(const kind of ['', 'extra','unexpected']){
   const a=calculate(offer({[key]:kind}));
   assert.equal(a.complete,false);assert.equal(a.missing.length,1);
   assert.match(difference(a,calculate(offer()),true),/нельзя/);
  }
 }
 assert.equal(calculate(offer({base:'0'})).complete,false);
 assert.equal(calculate(offer({avr:'extra',avrValue:'0'})).errors[0],'avrValue');
});
test('НДС, доставка и монтаж учитываются ровно один раз, скрытые суммы не влияют',()=>{
 const b=calculate(offer({tax:'extra',taxValue:'92 000',delivery:'extra',deliveryValue:'10 000,29',
  mount:'extra',mountValue:'5 000,71',auto:'na',autoValue:'5',avr:'included',avrValue:'30000'}));
 assert.equal(b.sum,50800100);assert.equal(b.complete,true);
 const a=calculate(offer());
 assert.match(difference(a,b,false),/сопоставимость/);
 assert.match(difference(a,b,true),/А дешевле/);
 assert.match(difference(b,a,true),/Б дешевле/);
 assert.match(difference(b,b,true),/совпадают/);
});
test('Запрос адресован одному продавцу и сохраняет гарантийные оговорки',()=>{
 const a=calculate(offer({model:'КП 77',unload:'',tax:'',warranty:'18 месяцев или 500 часов'}));
 const s=letter(a);
 for(const label of ['КП 77','Разгрузка','НДС','18 месяцев или 500 часов','выезда'])assert.ok(s.includes(label));
 assert.ok(!letter(calculate(offer({model:'КП 78'}))).includes('КП 77'));
});
test('Страница автономна, ссылки и датированный пример соответствуют источникам',()=>{
 assert.equal(scripts.length,2);
 assert.doesNotMatch(html,/<script[^>]+src=|<iframe|<form|<img|@import|fetch\(|sendBeacon|localStorage|sessionStorage|innerHTML|XMLHttpRequest/i);
 const home='https://vitalfom2004.github.io/diesel-generator-ai-guide/';
 assert.ok(html.includes('rel="canonical" href="'+home+'estimate.html"'));
 for(const str of ['16.12.2026','401 000 ₽','490 000 ₽','4100ZD / BC184H'])assert.ok(html.includes(str));
 const urls=[...html.matchAll(/href="([^"]+)"/g)].map(m=>new URL(m[1].replaceAll('&amp;','&')));
 assert.ok(urls.some(u=>u.href===home+'examples.html'));
 for(const u of urls){
  if([home,home+'examples.html',home+'estimate.html'].includes(u.href))continue;
  assert.ok(['https://tehnozion.com/catalog/dizelnye-generatory/30-kvt','https://tz-krd.ru/30kvt'].includes(u.origin+u.pathname));
  for(const [k,v] of Object.entries({utm_source:'github',utm_medium:'referral',utm_campaign:'dgu_ai'}))assert.equal(u.searchParams.get(k),v);
 }
});
test('Интерфейс загружает пример в пустые поля, обновляет итог и очищается',()=>{
 const ids=new Map();
 function element(){
  return {children:[],value:'',classList:{toggle(){}},set id(v){ids.set(v,this);this._id=v},get id(){return this._id},
   append(...nodes){this.children.push(...nodes)},replaceChildren(){this.children=[]},
   setAttribute(){},addEventListener(k,f){this[k]=f},style:{},scrollIntoView(){}};
 }
 for(const m of html.split('<script>')[0].matchAll(/id="([^"]+)"/g))element().id=m[1];
 const by=id=>ids.get(id);
 vm.runInNewContext(scripts.join('\n'),{document:{getElementById:by,createElement:element},window:{confirm:()=>true}});
 by('example').onclick();
 assert.equal(by('base0').value,'401 000');assert.equal(by('base1').value,'490 000');
 assert.match(by('delta').textContent,/нельзя/);
 by('base0').value='777';by('example').onclick();assert.equal(by('base0').value,'777');
 for(const [key] of fields)for(const i of [0,1])by(key+i).value='included';
 by('entry').input();by('same').checked=true;by('same').change();
 assert.match(by('delta').textContent,/А дешевле/);
 by('tax1').value='extra';by('entry').input();
 assert.equal(by('taxValue1').hidden,false);assert.equal(by('same').checked,false);
 by('show1').onclick();assert.match(by('draft').value,/в кожухе/);assert.doesNotMatch(by('draft').value,/на раме/);
 by('clear').onclick();assert.equal(by('base0').value,'');assert.equal(by('taxValue1').hidden,true);
});
