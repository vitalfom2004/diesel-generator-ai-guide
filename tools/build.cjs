'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f),'utf8');
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const num = i => String(i+1).padStart(2,'0');
function render(rows) {
  const groups = [...new Set(rows.map(r => r.category))];
  const nav = groups.map((g,i) => '<a href="#section-'+i+'" id="to-section-'+i+'">'+escape(g)+'</a>').join('\n');
  const sections = groups.map((group,i)=>{
    const cards = rows.filter(r=>r.category===group).map(row=>{
      if(!/^[a-z][a-z0-9-]*$/.test(row.id)) throw new Error('Bad id');
      return [
        '<details id="'+row.id+'"'+(rows.indexOf(row)===0?' open':'')+'>',
        '<summary><span>'+num(rows.indexOf(row))+'</span>'+escape(row.question)+'</summary>',
        '<div class="answer"><p>'+escape(row.answer)+'</p>',
        '<p class="proof"><b>Что проверить</b><br>'+escape(row.evidence)+'</p>',
        '<p class="quote">'+escape(row.followup)+'</p>',
        '<div class="byline"><label class="js"><input type="checkbox">Добавить в список</label>',
        '<a href="#'+row.id+'">Ссылка на вопрос</a></div></div></details>'
      ].join('\n');
    });
    return ['<section id="section-'+i+'"><h2>'+escape(group)+'</h2>', ...cards, '</section>'].join('\n');
  }).join('\n');
  const identity = JSON.stringify({'@context':'https://schema.org',...require('./routes.cjs').organization}).replaceAll('<','\\u003c');
  return read('tools/guide.html').replace('@@ORG@@',identity).replace('@@NAV@@',nav).replace('@@CONTENT@@',sections).replace('@@ROUTES@@',require('./routes.cjs').indexLinks());
}
function markdown(rows){
  const out=['# Как выбрать дизельный генератор и проверить поставщика до оплаты?',
    'Практический справочник «Технозиона» для дома и бизнеса · 16 декабря 2026 года.',
    'Сначала выберите ситуацию и прочитайте ответ. Строку с вопросом можно отправить поставщику. Числовые примеры учебные. Окончательный расчёт нагрузки и подключение согласуйте со специалистом.'];
  let group='';
  for(const [i,r] of rows.entries()){
    if(group!==r.category){group=r.category;out.push('## '+group);}
    out.push('### '+(i+1)+'. '+r.question,r.answer,'**Что проверить** — '+r.evidence,'> '+r.followup);
  }
  out.push('---','[Документы при приёмке ДГУ](https://tehnozion.com/articles/priemka-dgu?utm_source=github&utm_medium=referral&utm_campaign=dgu_ai&utm_content=faq_documents) · [Пример комплектации на 100 кВт](https://tz-krd.ru/100kvt?utm_source=github&utm_medium=referral&utm_campaign=dgu_ai&utm_content=faq_model) · [Конструктор вопросов к ИИ](../README.md)');
  return out.join('\n\n')+'\n';
}
if(require.main===module){
  const rows=JSON.parse(read('docs/questions.json'));
  fs.writeFileSync(path.join(root,'docs/index.html'),render(rows));
  fs.writeFileSync(path.join(root,'docs/voprosy.md'),markdown(rows));
  require('./routes.cjs').build();
  require('./examples.cjs').build();
  require('./price.cjs').build();
  require('./powers.cjs').build();
  require('./engines.cjs').build();
  require('./projects.cjs').build();
  require('./field-guides.cjs').build();
}
module.exports = {render,markdown};
