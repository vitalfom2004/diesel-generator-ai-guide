'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const test=require('node:test');
const data=require('../docs/projects.json');
const {power,render,topics}=require('../tools/projects.cjs');
const {organization,paths}=require('../tools/routes.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'..','docs',f),'utf8');
const page=read('projects.html');
const body=page.split('<body>')[1].split('<script>')[0];

test('the 183 cited projects are visible without scripts and match the structured list',()=>{
  assert.equal(page,render());
  assert.equal(data.reviewed,'2026-12-16');
  assert.equal(data.projects.length,183);
  assert.equal(new Set(data.projects.map(p=>p.url)).size,183);
  assert.equal(new Set(data.projects.map(p=>p.topic)).size,13);
  const schema=JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.deepEqual(schema.publisher,organization);
  assert.equal(schema.mainEntity.numberOfItems,183);
  const urls=[...body.matchAll(/<a class="source" href="([^"]+)"/g)].map(v=>v[1]);
  assert.deepEqual(urls,schema.mainEntity.itemListElement.map(item=>item.url));
  assert.deepEqual(urls,[...data.projects].map(r=>r.url));
  for (const r of data.projects) {
    for(const text of [r.city,r.object,power(r.kw),r.detail||'']) assert.ok(body.includes(text));
  }
  for(const p of ['index.html',...paths]) assert.ok(read(p).includes('projects.html'));
  assert.doesNotMatch(page,/benzin|бензинов|ad150-t400-otkrytaya|филиал в городе|в наличии|типовая мощность|noindex|отзывы/i);
});

test('reject duplicate projects, unknown types, unsafe routes and invalid powers',()=>{
  const item=data.projects[0],only=r=>render({...data,projects:[r]});
  for (const patch of [{topic:'toString'},{city:''},{kw:[]},{kw:[0]},{kw:[-10]},{kw:['50']},
    {kw:[1,2,3]},{url:'https://example.org/projects/test'}, {url:item.url+'?x=1'}]){
    assert.throws(()=>only({...item,...patch}));
  }
  assert.throws(()=>render({...data,projects:[item,item]}),/Duplicate/);
  assert.throws(()=>render({...data,projects:[item,{...item,url:item.url+'-other'}]}),/Duplicate/);
  const escaped=only({...item,object:'<script> & "test"'});
  assert.ok(escaped.includes('&lt;script&gt; &amp; &quot;test&quot;'));
  assert.ok(!escaped.includes('<script> & "test"'));
});

test('several units remain separate, with no assembled rating or copied automation',()=>{
  assert.equal(power([30,30]),'2 × 30 кВт');
  assert.equal(power([315,315]),'2 × 315 кВт');
  assert.equal(power([40,60]),'40 и 60 кВт');
  assert.deepEqual(data.projects.filter(r=>r.kw.length>1).map(r=>r.kw),[[40,60],[315,315],[150,300],[50,30],[30,30]]);
  assert.ok(data.projects.find(r=>r.kw[0]===40).detail.includes('Для 60 кВт указан АВР'));
  assert.ok(!data.projects.find(r=>r.object.includes('шумозащитных экранов')).detail);
});

// Lightweight DOM for the embedded offline script. The real HTML and data are cross-checked above.
function runPage(){
  const nodes=Object.create(null);
  function node(){
    return {
      listeners:{},children:[],textContent:'',value:'',checked:false,disabled:false,
      addEventListener(event,fn){this.listeners[event]=fn;},
      fire(event='click'){return this.listeners[event]();},
      showModal(){this.open=true;},close(){this.open=false;},
      append(...args){this.children.push(...args);},replaceChildren(){this.children=[];},
      focus(){this.focused=true;},select(){this.selected=true;}
    };
  }
  for(const [,id] of body.matchAll(/ id="([^"]+)"/g)) nodes[id]=node();
  const entries=data.projects.map(r=>{
    const refs={
      '.place':{textContent:r.city},'.source':{textContent:r.object,href:r.url,cloneNode(){return this;}},
      strong:{textContent:power(r.kw)},small:r.detail?{textContent:r.detail}:null,input:node()
    };
    return {r,check:refs.input,li:{dataset:{kw:r.kw.join(',')},querySelector:k=>refs[k]}};
  });
  const groups=Object.entries(topics).map(([id,[,question]])=>({
    id,querySelector:()=>({textContent:question}),querySelectorAll:()=>entries.filter(e=>e.r.topic===id).map(e=>e.li)
  }));
  const document={body:{classList:{add(){}}},getElementById:id=>nodes[id],createElement:node,querySelectorAll:()=>groups};
  const copy={};
  const navigator={clipboard:{writeText:async text=>{copy.value=text;}}};
  vm.runInNewContext(page.match(/<script>([\s\S]+?)<\/script>/)[1],{document,navigator});
  const visible=()=>entries.filter(e=>!e.li.hidden);
  function choose(entry){
    assert.ok(!entry.check.disabled);
    entry.check.checked=!entry.check.checked;
    entry.check.fire('change');
  }
  return {nodes,visible,entries,choose,copy,navigator,groups};
}

test('city, topic and per-unit filters combine, including Cyrillic and no-match cases',()=>{
  const {nodes:n,visible,groups}=runPage();
  assert.equal(visible().length,183);
  n.stores.fire();
  assert.equal(visible().length,21);
  n.city.value='  ЯросЛАвль  ';n.city.fire('input');
  assert.equal(visible().length,1);
  assert.equal(visible()[0].r.object,'Склад ответственного хранения');
  assert.deepEqual(groups.filter(g=>!g.hidden).map(g=>g.id),['warehouse']);
  n.power.value='100';n.power.fire('change');
  assert.equal(visible().length,0);
  assert.ok(!n.empty.hidden);
  n['city-preset'].fire();
  assert.equal(visible().length,5);
  n.hundred.fire();
  assert.ok(visible().length>0 && visible().every(r=>r.r.kw.includes(100)));
  n.reset.fire();
  n.city.value='орел';n.city.fire('input');
  assert.deepEqual(visible().map(r=>r.r.city),['Орёл']);
  n.reset.fire();
  n.type.value='farm';n.type.fire('change');n.power.value='30';n.power.fire('change');
  assert.ok(visible().some(e=>e.r.kw.join(',')==='30,30'));
  n.power.value='60';n.power.fire('change');
  assert.ok(visible().every(e=>e.r.kw.join(',')!=='30,30'));
  n.reset.fire();
  assert.equal(visible().length,183);
});

test('two selected references survive filtering, support a local draft and clear cleanly',async()=>{
  const {nodes:n,entries,visible,choose,navigator,copy}=runPage();
  n.stores.fire();
  choose(visible()[0]);assert.ok(!n.tray.hidden && n.compare.disabled);
  n.city.value='подольск';n.city.fire('input');
  assert.equal(visible().length,1);
  choose(visible()[0]);
  assert.ok(entries[1].check.disabled && !n.compare.disabled);
  n.compare.fire();assert.ok(n.dialog.open);
  assert.equal(n.pair.children.length,2);
  assert.match(n.insight.textContent,/Мощности различаются/);
  assert.match(n.draft.value,/Ярославль.*50 кВт/);
  assert.match(n.draft.value,/Подольск.*108 кВт/);
  assert.equal(n.draft.value.split(topics.warehouse[1]).length,2);
  assert.ok(n.draft.value.includes(entries[0].r.url));
  n.draft.value+='Изменение';await n.copy.fire();
  assert.equal(copy.value,n.draft.value);
  navigator.clipboard=null;await n.copy.fire();
  assert.ok(n.draft.selected && n.status.textContent.includes('вручную'));
  n.close.fire();assert.equal(n.dialog.open,false);
  n.clear.fire();assert.ok(n.tray.hidden && entries.every(e=>!e.check.checked && !e.check.disabled));
  n.reset.fire();
  choose(entries[0]);choose(entries[1]);n.compare.fire();
  assert.match(n.insight.textContent,/Мощность совпадает/);n.close.fire();n.clear.fire();
  choose(entries[0]);choose(entries.find(e=>e.r.kw.length>1));n.compare.fire();
  assert.match(n.insight.textContent,/несколько установок/);
  assert.match(n.draft.value,/40 и 60 кВт/);
});
