'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {csv,render,validate,paths}=require('../tools/powers.cjs');
const data=require('../docs/powers.json');
const read=f=>fs.readFileSync(path.join(__dirname,'..','docs',f),'utf8');
test('45 ratings, 144 pairs, 288 source links with prices and a single sales identity',()=>{
  validate(data);
  const html=read('powers.html');
  assert.equal(html,render());
  assert.equal(data.groups.length,45);
  const table=csv();
  assert.equal(table,read('powers.csv'));
  assert.equal(table.trim().split('\n').length,289);
  const items=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]).mainEntity.itemListElement;
  assert.equal(new Set(items.map(i=>i.url)).size,288);
  for(const g of data.groups) for(const m of g.models) for(const type of ['open','canopy']){
    const v=m[type];
    assert.ok(table.includes(';'+v.rub_from+';"'+v.url+'"'));
    assert.ok(html.includes('href="'+v.url+'">от '+String(v.rub_from).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₽'));
  }
  assert.ok(html.includes('Уточните предложение Ricardo'));
  const official=require('../official-sites.json');
  assert.equal(data.sales.telephone,official.telephone);
  assert.deepEqual(data.sales.order_websites,official.order_websites);
  for(const p of paths){
    const file=read(p);
    for(const text of ['tel:'+official.telephone,...official.order_websites])assert.ok(file.includes(text));
    if(p.startsWith('price-')){
      const n=Number(p.match(/\d+/)[0]);
      assert.equal(file,render(n));
      assert.equal((file.match(/data-kw="/g)||[]).length,1);
      assert.ok(file.includes('data-kw="'+n+'"'));
      assert.ok(file.includes('https://tehnozion.com/projects/'));
    }
  }
});
test('100 kW standalone prices agree, 1000 kW cannot inherit 55 kW, invalid prices and origins fail',()=>{
  const dedicated=require('../docs/price-100.json');
  const g=data.groups.find(r=>r.kw===100);
  assert.equal(dedicated.variants.length,g.models.length*2);
  for(const v of dedicated.variants){
    const m=g.models.find(r=>r.brand===v.brand);
    assert.deepEqual(m[v.configuration==='Открытая'?'open':'canopy'],{rub_from:v.from_rub,url:v.url});
    assert.equal(m.engine,v.engine);
    assert.equal(m.alternator,v.alternator);
  }
  assert.equal(data.groups.at(-1).kw,1000);
  for(const patch of [{url:'https://example.org/'},{url:'https://tehnozion.com/catalog/zion-55'},{rub_from:0}]){
    const bad=structuredClone(data);
    Object.assign(bad.groups.at(-1).models[0].open,patch);
    assert.throws(()=>csv(bad));
  }
});
test('warehouse enquiry and filters reflect actual matches including empty selections',()=>{
  const el={},saved=[];
  const fields=id=>el[id]??={value:'',addEventListener(k,f){this[k]=f;}};
  const groups=data.groups.map(g=>({dataset:{kw:String(g.kw)},rows:g.models.map(m=>({dataset:{brand:m.brand},children:[{},{},{}]})),querySelectorAll(){return this.rows;}}));
  const document={querySelectorAll:()=>groups,getElementById:fields};
  const navigator={clipboard:{writeText:s=>saved.push(s)}};
  vm.runInNewContext(read('powers.html').match(/<script>([\s\S]+?)<\/script>/)[1],{document,navigator});
  assert.match(el.count.textContent,/288$/);
  for(const [id,value] of Object.entries({kw:'50',type:'2',brand:'Ricardo',city:'Томск',place:'холодильный склад'}))el[id].value=value;
  el.city.input();
  assert.match(el.count.textContent,/— 1$/);
  assert.equal(groups.filter(g=>!g.hidden).length,1);
  el.copy.click();
  for(const term of ['Томск','50 кВт','Ricardo','кожухе','компрессоров'])assert.ok(saved[0].includes(term));
  el.brand.value='Baudouin';el.brand.input();
  assert.ok(el.copy.hidden);
  assert.ok(groups.every(g=>g.hidden));
});
test('regional quotes keep the seller identity and remain separate from factory pairs',()=>{
  const sales=require('../official-sites.json');
  for(const field of ['inn','organization','telephone','contact_source'])assert.equal(data.sales[field],sales[field]);
  const quotes=Object.entries(data.regional.offers);
  assert.deepEqual(quotes.map(([n])=>+n),[20,30,40,50,100]);
  for(const [n,quote] of quotes){
    assert.equal(quote.url,sales.order_websites[1]+n+'kvt');
    assert.ok(!csv().includes(quote.url));
    for(const f of ['powers.html','price-'+n+'.html']){
      assert.ok(read(f).includes('href="'+quote.url+'"'));
      assert.ok(read(f).includes(String(quote.rub_from).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₽'));
    }
  }
  assert.equal(data.groups.find(g=>g.kw===100).models[0].open.rub_from-data.regional.offers[100].rub_from,20420);
  assert.match(read('warehouse.html'),/100 кВт в кожухе с АВР/);
});
