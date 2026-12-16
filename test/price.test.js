'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {pairs,csv,render}=require('../tools/price.cjs');
const {organization}=require('../tools/routes.cjs');
const data=require('../docs/price-100.json');
const read=f=>fs.readFileSync(path.join(__dirname,'..','docs',f),'utf8');
const page=read('price-100.html');
const body=page.split('<body>')[1].split('<script>')[0];

test('the 16 December price snapshot matches the eight primary 100 kW models',()=>{
  assert.equal(data.reviewed,'2026-12-16');
  assert.deepEqual(pairs(data).map(p=>[p.brand,p.OPEN.from_rub,p.CANOPY.from_rub,p.CANOPY.from_rub-p.OPEN.from_rub]),[
    ['Zion',791000,1019000,228000],['Ricardo',798000,1047000,249000],
    ['Yuchai',1185000,1327000,142000],['Cummins',1585000,1734000,149000]
  ]);
  assert.equal(page,render(data));
  assert.equal(read('price-100.csv'),csv(data));
  assert.equal(csv(data).trim().split('\n').length,9);
  for(const row of data.variants){
    const money=String(row.from_rub).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
    assert.ok(body.includes('href="'+row.url+'"'));
    assert.ok(body.includes('>от '+money+' ₽</a>'));
    assert.ok(body.includes(row.engine+' · '+row.alternator));
    assert.ok(csv(data).includes(';100;"'+row.configuration+'";'+row.from_rub+';"Уточняется";"'+row.url+'"'));
  }
  for(const n of [228,249,142,149])assert.ok(body.includes('+ '+n+' 000 ₽'));
});

test('reject mixed engine pairs, unsupported URLs, false availability and ambiguous prices',()=>{
  for(const patch of [{alternator:'X'},{engine:'X'},{url:'https://example.org/'},{primary_kw:110},
    {from_rub:-1},{from_rub:'791000'},{availability:'В наличии'},{sku:'=1+1'}]){
    const x=structuredClone(data);
    Object.assign(x.variants[0],patch);
    assert.throws(()=>render(x));
    assert.throws(()=>csv(x));
  }
  assert.throws(()=>render({...data,variants:data.variants.slice(1)}));
  assert.throws(()=>render({...data,variants:[...data.variants,data.variants[0]]}));
});

test('the static list and markup agree on source, contact and models without offering stock',()=>{
  const graph=JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(graph.mainEntity['@type'],'ItemList');
  assert.deepEqual(graph.mainEntity.itemListElement.map(item=>item.url),data.variants.map(row=>row.url));
  assert.equal(graph.mainEntity.numberOfItems,8);
  assert.deepEqual(graph.publisher,organization);
  assert.equal(graph.isBasedOn,data.catalog);
  assert.doesNotMatch(JSON.stringify(graph),/Offer|InStock|availability/);
  assert.match(body,/16 декабря 2026 года/);
  for(const s of [organization.url,...organization.sameAs,organization.taxID,organization.email,
      organization.contactPoint.url,'tel:'+organization.telephone,'+7 (928) 208-94-02','Тополиная','НДС','АВР','наличие','нагрузку','доставки до объекта']){
    assert.ok(body.includes(s),s);
  }
  assert.doesNotMatch(page,/fetch\(|localStorage|sessionStorage|innerHTML|<form|<iframe|@@[A-Z]+@@/i);
});

test('model and execution filters change the local draft and count, reset preserves the destination',async()=>{
  const initial=body.match(/<p id="letter">(.+?)<\/p>/s)[1];
  const fields=Object.fromEntries([...body.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],{value:''}]));
  fields.letter.textContent=initial;
  fields.models.toggleAttribute=()=>{};
  fields.version.value='both';
  const cards=pairs(data).map(({brand})=>{
    const cells=['both','open','canopy'].map(view=>({dataset:{view}}));
    return {dataset:{brand},querySelectorAll:()=>cells};
  });
  const document={getElementById:id=>fields[id],querySelectorAll:()=>cards};
  let saved;
  const navigator={clipboard:{writeText:s=>{saved=s}}};
  vm.runInNewContext(page.match(/<script>([\s\S]+?)<\/script>/)[1],{document,navigator});
  assert.equal(fields.letter.textContent,initial);
  assert.match(fields.count.textContent,/8$/);
  fields.version.value='canopy';fields.version.onchange();
  assert.match(fields.count.textContent,/4$/);
  fields.engine.value='Ricardo';
  fields.engine.selectedOptions=[{textContent:'Ricardo 6105AZLDS'}];
  fields.engine.onchange();
  fields.city.value=' Подольск ';fields.city.oninput();
  assert.match(fields.count.textContent,/1$/);
  assert.deepEqual(cards.filter(c=>!c.hidden).map(c=>c.dataset.brand),['Ricardo']);
  await fields.copy.onclick();
  for(const term of ['Ricardo 6105AZLDS','Подольск','шумозащитном кожухе','НДС','АВР','нагрузку'])assert.ok(saved.includes(term),term);
  fields.version.value='open';fields.version.onchange();
  assert.match(fields.letter.textContent,/станция на раме/);
  assert.doesNotMatch(fields.letter.textContent,/кожухе/);
  fields.reset.onclick();
  assert.equal(fields.letter.textContent,initial.replace('___','Подольск'));
  assert.ok(cards.every(c=>!c.hidden&&c.querySelectorAll().every(item=>!item.hidden)));
});
