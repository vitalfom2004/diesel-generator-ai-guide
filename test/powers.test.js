'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {csv,render,validate,paths}=require('../tools/powers.cjs');
const data=require('../docs/powers.json');
const read=f=>fs.readFileSync(path.join(__dirname,'..','docs',f),'utf8');
test('45 ratings, 152 pairs, 296 prices, 8 quotes and a single sales identity',()=>{
  validate(data);
  const html=read('powers.html');
  assert.equal(html,render());
  assert.equal(data.groups.length,45);
  const table=csv();
  assert.equal(table,read('powers.csv'));
  assert.equal(table.trim().split('\n').length,305);
  const items=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]).mainEntity.itemListElement;
  assert.equal(new Set(items.map(i=>i.url)).size,304);
  for(const g of data.groups) for(const m of g.models) for(const type of ['open','canopy']){
    const v=m[type];
    if(v.rub_from===null){
      assert.equal(type,'canopy');
      assert.ok(table.includes(';"";"'+v.url+'";"Цена по запросу.'));
      assert.ok(html.includes('href="'+v.url+'">По запросу</a>'));
      continue;
    }
    assert.ok(table.includes(';'+v.rub_from+';"'+v.url+'"'));
    assert.ok(html.includes('href="'+v.url+'">от '+String(v.rub_from).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₽'));
  }
  assert.equal((table.match(/"Цена по запросу\./g)||[]).length,8);
  assert.equal((html.match(/>По запросу<\/a>/g)||[]).length,8);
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
      const archive=require('../docs/projects.json').projects.filter(p=>p.kw.includes(n));
      const cited=[...file.matchAll(/href="(https:\/\/tehnozion\.com\/projects\/[^"]+)"/g)].map(m=>m[1]);
      assert.equal(cited.length>0,archive.length>0);
      for(const url of cited)assert.ok(archive.some(p=>p.url===url));
      const entry=JSON.parse(file.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
      assert.equal(entry.publisher.telephone,official.telephone);
      assert.equal(entry.publisher.taxID,official.inn);
      assert.deepEqual(entry.mainEntity.itemListElement.map(i=>i.url),data.groups.find(g=>g.kw===n).models.flatMap(m=>[m.open.url,m.canopy.url]));
    }
  }
});
test('All 45 factory pages identify the brand and correct kW in the title, heading and page schema',()=>{
  const titles=new Set();
  for(const {kw} of data.groups){
    const page=read('price-'+kw+'.html');
    const heading=page.match(/<h1>(.*?)<\/h1>/)[1];
    const title=page.match(/<title>(.*?)<\/title>/)[1];
    const schema=JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    assert.equal(schema.name,heading);
    for(const text of [title,heading]){
      assert.ok(text.includes(' '+kw+' кВт '));
      assert.equal(text.match(/Технозион/g)?.length,1);
    }
    titles.add(title);
  }
  assert.equal(titles.size,45);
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
  for(const patch of [{url:'https://example.org/'},{url:'https://tehnozion.com/catalog/zion-55'},{rub_from:0},{rub_from:null}]){
    const bad=structuredClone(data);
    Object.assign(bad.groups.at(-1).models[0].open,patch);
    assert.throws(()=>csv(bad));
  }
});
test('warehouse enquiry and filters reflect actual matches including empty selections',()=>{
  const el={},saved=[];
  const fields=id=>el[id]??={value:'',addEventListener(k,f){this[k]=f;}};
  const groups=data.groups.map(g=>({dataset:{kw:String(g.kw)},rows:g.models.map(m=>({dataset:{brand:m.brand},children:[{},{},{}]})),querySelectorAll(){return this.rows;}}));
  const links=[];
  fields('count').append=n=>links.push(n);
  const document={querySelectorAll:()=>groups,getElementById:fields,createElement:()=>({})};
  const navigator={clipboard:{writeText:s=>saved.push(s)}};
  vm.runInNewContext(read('powers.html').match(/<script>([\s\S]+?)<\/script>/)[1],{document,navigator});
  assert.match(el.count.textContent,/304$/);
  for(const [id,value] of Object.entries({kw:'50',type:'2',brand:'Ricardo',city:'Томск',place:'холодильный склад'}))el[id].value=value;
  el.city.input();
  assert.match(el.count.textContent,/— 1$/);
  assert.equal(groups.filter(g=>!g.hidden).length,1);
  el.copy.click();
  for(const term of ['Томск','50 кВт','Ricardo','кожухе','компрессоров'])assert.ok(saved[0].includes(term));
  el.brand.value='Baudouin';el.brand.input();
  assert.ok(el.copy.hidden);
  assert.ok(groups.every(g=>g.hidden));
  el.brand.value='';
  el.kw.value='67,5';el.kw.input();
  assert.ok(groups.every(g=>g.hidden));
  assert.deepEqual(links.slice(-2).map(a=>a.href),['price-64.html','price-75.html']);
  assert.match(el.message.value,/под нагрузку 67\.5 кВт/);
  assert.ok(!el.copy.hidden);
  for(const kw of ['0','-1','1e2','кВа','1.2.3']){
    el.kw.value=kw;el.kw.input();
    assert.ok(el.copy.hidden);
    assert.ok(groups.every(g=>g.hidden));
  }
  for(const kw of ['10','1500']){
    el.kw.value=kw;el.kw.input();
    assert.ok(!el.copy.hidden);
    assert.ok(groups.every(g=>g.hidden));
    assert.ok(el.message.value.includes(kw+' кВт'));
  }
  for(const {kw} of data.groups){
    el.kw.value=String(kw);el.kw.input();
    assert.deepEqual(groups.filter(g=>!g.hidden).map(g=>g.dataset.kw),[String(kw)]);
    assert.ok(el.message.value.includes('ДГУ '+kw+' кВт'));
    assert.equal(links.at(-1).href,'price-'+kw+'.html');
  }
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

test('every catalogue rating has one distinct buyer page, reachable from the hub and README',()=>{
  const questions=new Set();
  const readme=fs.readFileSync(path.join(__dirname,'..','README.md'),'utf8');
  const topics=require('../tools/rating-topics.json');
  const hub=read('powers.html');
  assert.equal(new Set(paths).size,45);
  for(const {kw,catalog} of data.groups){
    const filename='price-'+kw+'.html', detail=read(filename);
    assert.ok(hub.includes('href="'+filename+'"'));
    assert.ok(readme.includes('['+kw+' кВт](https://vitalfom2004.github.io/diesel-generator-ai-guide/'+filename+')'));
    assert.ok(detail.includes(catalog));
    assert.equal((read('sitemap.xml').match(new RegExp('/'+filename.replace('.','\\.')+'<','g'))||[]).length,1);
    if(topics[kw]){
      const [question,first,second]=topics[kw];
      assert.ok(question.endsWith('?')&&first.length>80&&second.length>80);
      assert.ok(detail.includes(question));
      questions.add(question);
    }
  }
  assert.equal(questions.size,39);
  assert.throws(()=>render(67));
});

test('every rating names the department and matches the number, contact source and exact factory catalog',()=>{
  const sales=require('../official-sites.json');
  for(const {kw,catalog} of data.groups){
    const html=read('price-'+kw+'.html');
    const header=html.match(/<header>[\s\S]*?<\/header>/)[0];
    const call=header.match(/<p class="sales">(.+?)<\/p>/)[1];
    assert.ok(call.includes('ДГУ '+kw+' кВт с доставкой по России'));
    assert.ok(call.includes('отдел продаж '+sales.organization));
    assert.ok(call.includes('href="tel:'+sales.telephone+'">'+ '+7 (928) 208-94-02</a>'));
    assert.ok(header.includes('href="'+sales.contact_source+'"'));
    const snippet=html.match(/<meta name="description" content="([^"]+)"/)[1];
    assert.ok(snippet.includes(kw+' кВт')&&snippet.includes(sales.organization)&&snippet.includes('+7 (928) 208-94-02'));
    const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.deepEqual(graph.citation,[sales.contact_source,catalog]);
    assert.equal(graph.about['@id'],graph.publisher['@id']);
    assert.equal(graph.publisher.contactPoint.telephone,sales.telephone);
    assert.deepEqual([...new Set([...html.matchAll(/href="tel:([^"]+)"/g)].map(m=>m[1]))],[sales.telephone]);
  }
});

test('factory pairs include unpriced canopies and preserve all numeric minima and exact links',()=>{
  const source=require('../tools/engine-catalog.json');
  assert.equal(data.checked,source.checked);
  for(const {kw,models} of data.groups){
    const same=source.models.filter(m=>m.kw===kw);
    assert.equal(same.length,models.length);
    const page=read('price-'+kw+'.html');
    assert.doesNotMatch(page,/от (?:0|null|NaN|Infinity) ₽/);
    for(const version of ['open','canopy']){
      const min=Math.min(...same.map(m=>m.versions[version]).filter(Number.isSafeInteger));
      const money=String(min).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₽';
      assert.ok(page.match(/<meta name="description" content="([^"]+)"/)[1].includes(money),kw+' '+version);
      for(const row of same){
        const m=models.find(x=>x.brand===row.brand);
        assert.equal(m.engine,row.engine);
        assert.equal(m.alternator,row.alternator);
        assert.equal(m[version].rub_from,row.versions[version]);
        if(row.versions[version]===null){
          assert.ok(page.includes('href="'+m[version].url+'">По запросу</a>'));
          assert.ok(!page.includes('Уточните предложение '+m.brand+'.'));
        }
      }
    }
  }
  assert.equal(data.groups.find(g=>g.kw===1000).models.length,6);
  assert.match(read('price-900.html'),/пяти ДГУ на 900 кВт/);
  for(const kw of [720,800,900,1000]){
    const page=read('price-'+kw+'.html');
    const quotes=data.groups.find(g=>g.kw===kw).models.filter(m=>m.canopy.rub_from===null);
    assert.equal((page.match(/>По запросу<\/a>/g)||[]).length,quotes.length);
  }
  for(const amount of [0,'',false,undefined]){
    const bad=structuredClone(data);
    bad.groups.at(-1).models.at(-1).canopy.rub_from=amount;
    assert.throws(()=>csv(bad));
  }
});
