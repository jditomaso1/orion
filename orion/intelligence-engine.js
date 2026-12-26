/* Frontend-only preview. Never passed to the Distiller or SCIF request payload. */
(() => {
  const key='orion.intelligence.preview.v1', catalog=window.ORION_PREVIEW_MODELS;
  const $=id=>document.getElementById(id);
  const read=()=>{try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}};
  const valid=s=>catalog.some(p=>p.id===s?.provider&&p.models.some(m=>m.id===s.model));
  const modelLabel=s=>{const p=catalog.find(p=>p.id===s?.provider);return p&&p.models.find(m=>m.id===s.model)?p.name+' / '+p.models.find(m=>m.id===s.model).name:'Not configured'};
  const txt=(id,value)=>{if($(id))$(id).textContent=value};
  if($('ie-distiller-selection')){
    const sync=()=>txt('ie-distiller-selection',valid(read())?modelLabel(read()):'Not configured');
    sync();window.addEventListener('storage',sync);window.addEventListener('pageshow',sync);return;
  }
  if(!$('ie-provider'))return;
  const option=(value,label)=>new Option(label,value);
  const pSelect=$('ie-provider'), mSelect=$('ie-model');
  const saved=read();
  catalog.forEach(p=>pSelect.add(option(p.id,p.name)));
  pSelect.value=valid(saved)?saved.provider:'anthropic';
  function provider(){return catalog.find(p=>p.id===pSelect.value)}
  function model(){return provider().models.find(m=>m.id===mSelect.value)}
  function fill(id){mSelect.replaceChildren();provider().models.forEach(m=>mSelect.add(option(m.id,m.name)));if(id&&provider().models.some(m=>m.id===id))mSelect.value=id;render()}
  function describe(p,m){
    if(p.id==='orion')return ['Planned proprietary orchestration. '+(m.id==='auto'?'Routes to the most suitable approved model.':m.id==='dual'?'Uses a second independent extraction or validation pass.':'Assigns different approved models to analytical tasks and reconciles their output.'),'Proposed use: workflow routing, cross-model validation and cost optimization.'];
    if(p.id==='perplexity')return ['Search-grounded research mode for discovering external evidence. Agent presets are modes rather than distinct model versions.','Proposed use: public market research, issuer news and source discovery.'];
    if(p.id==='cohere')return ['Enterprise language model candidate for retrieval-grounded responses and tool-assisted workflows.','Proposed use: source-grounded Q&A and document retrieval.'];
    if(/\b(?:Flash|Haiku|Luna|Mini|Nano|Lite|Micro|Small|Ember|Lightning)\b|Ministral/i.test(m.name))return ['Efficiency-oriented candidate for high-volume processing, with '+(m.tags.includes('reasoning')?'reasoning support':'a focus on routine language tasks')+'.','Proposed use: classification, metadata tagging and routine extraction.'];
    if(/Fable|Opus|Astra|Neon|Max|Ultra|Large|Wonder|Prime|Pro|Reasoning|R1/i.test(m.name))return ['Advanced analysis candidate for nuanced document interpretation and multi-step workflows.','Proposed use: credit agreements, complex covenant analysis and underwriting; benchmark before routing.'];
    if(m.tags.includes('vision'))return ['Multimodal model candidate with image-input support alongside text analysis.','Proposed use: financial tables, text extraction and document summarization.'];
    return ['General-purpose language model candidate for structured document analysis and summarization.','Proposed use: credit document extraction and memo preparation; benchmark before routing.'];
  }
  const currency=n=>'$'+Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:3});
  const count=n=>n?Number(n).toLocaleString('en-US'):'—';
  function cost(){const m=model();const i=Number($('ie-input').value),o=Number($('ie-output').value);
    if(!m?.hasRate||!Number.isFinite(i)||!Number.isFinite(o)||i<0||o<0||!Number.isInteger(i)||!Number.isInteger(o)||$('ie-input').value===''||$('ie-output').value===''){txt('ie-total','—');txt('ie-breakdown',m?.hasRate?'Enter valid whole-token amounts.':'Pricing depends on deployment or routing.');}
    else{const a=i*m.input/1e6,b=o*m.output/1e6;txt('ie-total',currency(a+b));txt('ie-breakdown','Input '+currency(a)+' · Output '+currency(b))}
    txt('ie-context-note',m?.context&&i+o>m.context?'Aggregate tokens exceed the listed context window; split the job into requests.':m?.maxOutput&&o>m.maxOutput?'Aggregate output exceeds the listed per-request output limit. Split the job if needed.':'');
  }
  function render(){const p=provider(),m=model();if(!m)return;
    const [description,uses]=describe(p,m);txt('ie-model-name',m.name);txt('ie-description',description);txt('ie-uses',uses);
    $('ie-tags').replaceChildren(...[...new Set([p.phase===0?'Planned orchestration':p.phase===1?'Initial integration':'Future integration',...m.tags.slice(0,4)])].map(t=>{const el=document.createElement('span');el.className='ie-pill';el.textContent=t.replaceAll('-',' ');return el}));
    txt('ie-context',count(m.context));txt('ie-maxout',count(m.maxOutput));
    txt('ie-source','Reference: '+m.source+' · catalog snapshot Dec 25, 2026. No Orion account entitlement verified.');
    txt('ie-input-rate',m.hasRate?currency(m.input):'Variable');txt('ie-output-rate',m.hasRate?currency(m.output):'Variable');
    txt('ie-rate-note',m.hasRate?(m.tiered?'Starting/base rates; higher token tiers may differ. ':m.variable?'Reference rate; hosting provider may differ. ':'Reference rates; not direct Orion contract pricing. '):'No fixed token rate verified; pricing depends on deployment or workflow.');
    cost();
  }
  pSelect.addEventListener('change',()=>fill());mSelect.addEventListener('change',render);
  $('ie-input').addEventListener('input',cost);$('ie-output').addEventListener('input',cost);
  $('ie-save').addEventListener('click',()=>{const s={provider:provider().id,model:model().id};try{localStorage.setItem(key,JSON.stringify(s));txt('ie-saved',modelLabel(s));window.dispatchEvent(new Event('orion-preview-change'));}catch{txt('ie-saved','Browser storage unavailable; nothing saved.')}});
  txt('ie-saved',valid(saved)?modelLabel(saved):'Not configured');
  fill(valid(saved)?saved.model:catalog.find(p=>p.id==='anthropic').models.find(m=>m.name==='Sonnet 5.6').id);
  document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));document.querySelectorAll('[data-panel]').forEach(x=>x.hidden=x.id!==b.dataset.tab)}));
  catalog.forEach(p=>{const tr=document.createElement('tr');[p.name,p.models.length,p.phase===0?'Future orchestration':'Phase '+p.phase,'Not verified / preview'].forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.append(td)});$('ie-providers').append(tr)});
})();
