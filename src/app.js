'use strict';

const $=id=>document.getElementById(id);
const icons={
  shield:'M12 3 4 6v5c0 4 3 8 8 10 5-2 8-6 8-10V6Z M8.5 11.5l2.5 2.5 4.5-5',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  upload:'M12 16V4M7 9l5-5 5 5M4 15v5h16v-5',
  right:'M4 12h16m-6-6 6 6-6 6',
  down:'m6 9 6 6 6-6',
  package:'M3 7 12 2l9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
  filter:'M3 6h18M6 12h12M9 18h6'
};
function icon(name) {
  return `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const fmt=(n,digits=2)=>n===null?'—':n.toLocaleString('zh-CN',{minimumFractionDigits:digits,maximumFractionDigits:digits});
const raw=n=>n===null?'—':n.toLocaleString('zh-CN',{maximumFractionDigits:4});
const metric=(n,unit)=>n===null?'—':fmt(n)+unit;
const escapeHTML=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const {example,groups,fields,rules,defaults,analyze,crossCheck}=TaxRisk;
const {range,decimal}=RiskFiles;
const sources={demo:'模拟案例 · 综合物流',steady:'模拟案例 · 平稳运营',local:'本地数据'};
let data=example(), bounds=defaults(), notes={}, source='demo', page='home';
let view='all', group='', openId=null, dirty=false, result;
const custom=()=>JSON.stringify(bounds)!==JSON.stringify(defaults());
const anyNotes=()=>Object.values(notes).some(n=>n.text || n.state!=='未复核');
const saved=()=>!dirty || confirm('尚有未应用的修改。放弃这些修改并继续？');
const resetReview=()=>!anyNotes() || confirm('重新计算将清空复核进度和记录。确定继续？');
const keyOf=id=>'r'+String(id).padStart(2,'0');
groups.forEach(g=>$('category').add(new Option(g,g)));

function render(next='home') {
  dirty=false;
  page=next;
  result=analyze(data,bounds);
  $('source').value=source;
  $('period').textContent=`${data.years[2]} 年度　对比 ${data.years[1]} 年${custom()?'　· 自定义区间':''}`;
  document.querySelectorAll('nav button').forEach(btn=>{
    const active=page===btn.dataset.page;
    btn.setAttribute('aria-current',active?'page':'false');
    $(btn.dataset.page).hidden=!active;
    if (active) $('page-title').textContent=btn.textContent;
  });
  $('actions').hidden=!['data','settings'].includes(page);
  $('validation').textContent='更改仅在当前页面有效';
  if (page==='home') overview();
  if (page==='compare') compare();
  if (page==='data') editData();
  if (page==='settings') editLimits();
  window.scrollTo(0,0);
}
function go(next) {if (next!==page && saved()) render(next);}
document.querySelectorAll('nav button').forEach(btn=>btn.onclick=()=>go(btn.dataset.page));
function summary() {
  const reviewed=result.rows.filter(r=>r.alert && notes[r.id]?.state==='已复核').length;
  $('count').textContent=result.alerts;
  $('grade').textContent=result.grade;
  $('grade').className=result.missing?'unknown':result.alerts>=6?'high':result.alerts?'mid':'ok';
  $('meta').innerHTML=`<span>区间内 ${15-result.alerts-result.missing} 项</span><span>待补 ${result.missing} 项</span><span>已复核预警 ${reviewed} 项</span>`;
  $('review').innerHTML=(result.alerts?'查看预警':result.missing?'补充数据':'查看全部指标')+icon('right');
}
function overview() {
  summary();
  $('bars').innerHTML=groups.map((g,i)=>{
    const all=result.rows.filter(r=>r.group===g);
    const n=all.filter(r=>r.alert).length, m=all.filter(r=>r.status==='待补').length;
    return `<button class="bar" data-group="${i}" aria-label="查看${g}，${n} 项预警，${m} 项待补">
      <span>${g}</span><span class="track"><em style="width:${n/all.length*100}%"></em><u style="width:${m/all.length*100}%"></u></span>
      <span><b>${n}</b> / ${all.length}</span></button>`;
  }).join('');
  $('bars').querySelectorAll('button').forEach(b=>b.onclick=()=>filterTo('all',groups[b.dataset.group]));
  table();
}
function filterTo(state,category) {
  view=state;group=category;openId=null;table();
  $('detail').scrollIntoView({block:'start'});
}
$('review').onclick=()=>{
  if (!result.alerts && result.missing) return go('data');
  filterTo(result.alerts?'alert':'all','');
};
$('category').onchange=e=>{group=e.target.value;openId=null;table();};
function position(r) {
  const x=r.current.value;
  if (x===null) return '—';
  // Each scale is local to its row. A one-sided limit gets an open-ended reference band.
  const {lo,hi}=r;
  const span=lo!==null && hi!==null && hi!==lo ? hi-lo : Math.max(Math.abs(hi??lo),1);
  const a=lo??hi-span, b=hi??lo+span;
  const min=a-span*.65, width=b-a+span*1.3;
  const at=n=>Math.min(98,Math.max(2,(n-min)/width*100));
  const left=lo===null?0:at(lo), right=hi===null?100:at(hi);
  return `<span class="scale"><em style="left:${left}%;width:${Math.max(1,right-left)}%"></em>
    <b style="left:${at(x)}%"></b></span>`;
}
function table() {
  const {rows}=result;
  const predicates={all:()=>true,alert:r=>r.alert,missing:r=>r.status==='待补'};
  const list=rows.filter(r=>!group || group===r.group);
  $('category').value=group;
  $('filters').innerHTML=Object.entries({all:'全部',alert:'预警',missing:'待补'}).map(([k,name])=>
    `<button data-view="${k}" aria-pressed="${k===view}">${name} ${list.filter(predicates[k]).length}</button>`).join('');
  $('filters').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    view=b.dataset.view;openId=null;table();$('filters').querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  });
  const selected=list.filter(predicates[view]);
  $('indicators').innerHTML=`<div class="row labels"><span>指标名称</span><span>上期</span><span>本期</span>
      <span>参考区间</span><span title="浅绿色为参考区间，圆点为本期位置，每行独立缩放">区间定位</span><span>状态</span><span></span></div>`+
    (selected.map(r=>{
      const state=notes[r.id]?.state;
      return `<button class="row indicator ${r.alert?'hit':''}" id="${keyOf(r.id)}" data-id="${r.id}" aria-expanded="${r.id===openId}">
        <span><small>${String(r.id).padStart(2,'0')}</small>${r.name}${state && state!=='未复核'?'<small class="done">'+state+'</small>':''}</span>
        <span>${metric(r.previous.value,r.unit)}</span><span>${metric(r.current.value,r.unit)}</span>
        <span>${range(r)}</span><span>${position(r)}</span>
        <span><strong class="badge ${r.status==='待补'?'unknown':''}">${r.status}</strong></span>${icon('down')}</button>
        ${r.id===openId?detail(r):''}`;
    }).join('') || '<p class="empty">此筛选条件下没有指标。</p>');
  $('indicators').querySelectorAll('.indicator').forEach(b=>b.onclick=()=>{
    const id=Number(b.dataset.id);
    openId=openId===id?null:id;
    table();$(keyOf(id)).focus({preventScroll:true});
  });
  if ($('note')) {
    const update=()=>{notes[openId]={state:$('progress').value,text:$('note').value};summary();};
    $('note').oninput=update;
    $('progress').onchange=()=>{update();table();$('progress').focus({preventScroll:true});};
    $('fix').onclick=()=>go('data');
  }
}
function detail(r) {
  const note=notes[r.id]||{state:'未复核',text:''};
  const delta=r.alert?Math.abs(r.current.value-(r.status==='偏低'?r.lo:r.hi)):0;
  const summary=r.current.reason || (r.alert?
    (r.status==='偏低'?'低于下限 ':'高于上限 ')+(delta<.005?'不足 0.005':fmt(delta))+(r.unit==='%'?' 个百分点':' 倍'):'本期在参考区间内');
  return `<div class="expanded"><div>
    <h3>${r.group} · ${summary}</h3>
    <div class="pair"><span>参考区间</span><b>${range(r)}</b></div>
    <p>${r.formula}${r.unit==='%'?' × 100%':''}</p>
    ${r.current.inputs.map(x=>`<div class="pair"><span>${x.label}</span><b>${raw(x.n)} ${x.unit}</b></div>`).join('')}
    <button id="fix" class="link">编辑原始数据 ${icon('right')}</button></div>
    <div><h3>核查建议 · ${r.owner}</h3><p>${r.check}</p><p><b>留存资料</b>　${r.evidence}</p>
    <div class="note"><select aria-label="复核状态" id="progress">${['未复核','跟进中','已复核'].map(s=>
      `<option ${note.state===s?'selected':''}>${s}</option>`).join('')}</select>
    <input type="text" id="note" aria-label="复核记录" maxlength="300" placeholder="记录原因或后续动作，随报告导出" value="${escapeHTML(note.text)}"></div>
    </div></div>`;
}

function compare() {
  const {gap,rates}=crossCheck(data), get=k=>data.values[k][2];
  const peak=Math.max(1,...rates.map(([,v])=>Math.abs(v)));
  const rows=[['营业收入',get('sales')],['加　已解释的口径调整',get('bridge')],
    ['调整后收入',[get('sales'),get('bridge')].includes(null)?null:get('sales')+get('bridge')],['应税销售额',get('taxable')]];
  $('compare').innerHTML=`<div class="summary">
    <article class="panel pad"><h2>收入与申报销售额核对</h2>
    <p>同一年度、同一主体，金额单位为元。</p>
    ${rows.map(([k,n])=>`<div class="pair"><span>${k}</span><b>${fmt(n)}</b></div>`).join('')}
    <div class="pair total"><b>待解释差额</b><b>${gap===null?'数据不足':fmt(gap)}</b></div>
    <p>差额 = 应税销售额 − 调整后收入。${gap===null?'请补充收入、调整额和销售额，确认无调整时填 0。':gap===0?'按录入数据，两者相符。':'先核对收入确认时点、免税项目和跨期冲销，再逐笔检查未匹配的合同与结算单。'}</p></article>
    <article class="panel pad"><h2>收入、成本与业务量同比</h2>
    <p>比较增长方向和幅度，定位需要进一步拆分的项目。</p>
    ${rates.map(([label,v])=>`<div class="bar rate"><span>${label}</span><span class="track"><em style="width:${100*Math.abs(v)/peak}%;background:${v<0?'#d77943':'#158979'}"></em></span><b>${metric(v,'%')}</b></div>`).join('')}
    <p>按绝对变动幅度绘制。上年基数非正或缺少数据时显示「—」。</p></article></div>
    <article class="panel pad"><h2>从账表追到运单</h2>
    <p>以线路和客户为单位，抽取收入与运单量增幅不一致的月份。把合同单价、已签收运单和结算金额放在同一张底稿，区分单价变化、业务组合变化与跨期记录。</p>
    <p>本页用来解释指标变化，不重复计入 15 项预警。调整净额应有逐笔依据，不能直接用账税差额倒填。</p>
    <button id="to-data">核对录入数据 ${icon('right')}</button></article>`;
  $('to-data').onclick=()=>go('data');
}
function box(value,label,attr='') {
  return `<input type="text" inputmode="decimal" autocomplete="off" ${attr} aria-label="${label}" value="${value??''}" placeholder="—">`;
}
function editData() {
  $('year').value=data.years[2];
  $('input-list').innerHTML=[...new Set(fields.map(f=>f.section))].map(section=>
    `<div class="form-grid form-head"><b>${section}</b><span>基期</span><span>上期</span><span>本期</span></div>`+
    fields.filter(f=>f.section===section).map(f=>
      `<div class="form-grid"><span>${f.label} <small>${f.unit}</small></span>${data.values[f.key].map((n,i)=>
        !i&&!f.base?'<span class="na">—</span>':box(n,f.label+['基期','上期','本期'][i],`id="${f.key}-${i}"`)).join('')}</div>`).join('')
  ).join('');
  $('year').oninput=()=>{
    const y=Number($('year').value);
    document.querySelectorAll('#input-list .form-head').forEach(el=>el.querySelectorAll('span').forEach((span,i)=>{
      span.textContent=['基期','上期','本期'][i]+(y>=1902 && y<=9999?' '+(y-2+i):'');
    }));
  };
  $('year').oninput();
}
function editLimits(values=bounds) {
  $('limits').innerHTML='<div class="form-grid limit form-head"><b>指标</b><span>下限</span><span>上限</span></div>'+
    rules.map((r,i)=>`<div class="form-grid limit"><span>${r.name} <small>${r.unit}</small></span>
      ${values[i].map((n,j)=>box(n,r.name+['下限','上限'][j],`id="limit-${i}-${j}"`)).join('')}</div>`).join('');
}
const changed=()=>{dirty=true;$('validation').textContent='有未应用的修改';};
$('reset').onclick=()=>{editLimits(defaults());changed();};
$('settings').oninput=$('data').oninput=changed;
function read(id) {
  const el=$(id);
  try {return decimal(el.value);}
  catch (e) {el.focus();throw Error(el.getAttribute('aria-label')+' · '+e.message);}
}
function readData() {
  const year=Number($('year').value);
  const values=Object.fromEntries(fields.map(f=>[f.key,[0,1,2].map(i=>!i&&!f.base?null:read(f.key+'-'+i))]));
  return TaxRisk.validate({years:[year-2,year-1,year],values});
}
function replace(d,s,b=bounds) {
  data=d;source=s;bounds=b;notes={};view='all';group='';openId=null;
  render();
}
$('cancel').onclick=()=>render();
$('apply').onclick=()=>{
  try {
    if (!dirty) return render();
    const next=page==='data'?readData():data;
    const limits=page==='settings'?rules.map((r,i)=>[0,1].map(j=>read('limit-'+i+'-'+j))):bounds;
    analyze(next,limits);
    if (resetReview()) replace(next,page==='data'?'local':source,limits);
  } catch(e) {$('validation').textContent=e.message;}
};
function canReplace() {
  if (dirty || source==='local' || anyNotes())
    return confirm('此操作会替换当前数据并清空复核记录。请先导出需要保留的内容。确定继续？');
  return true;
}
$('source').onchange=e=>{
  const s=e.target.value;
  if (!canReplace()) {e.target.value=source;return;}
  replace(example(s),s==='blank'?'local':s);
  if (s==='blank') render('data');
};

function download(name,content) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function modal(title,html) {
  $('modal-title').textContent=title;
  $('modal-content').innerHTML=html;
  $('modal').showModal();
}
$('close').onclick=()=>$('modal').close();
function template() {
  download('物流风控-空白模板.csv',RiskFiles.template({...example('blank'),years:data.years}));
}
$('template').onclick=template;
$('save-data').onclick=()=>{
  try {
    const d=readData();
    download('物流风控-数据-'+d.years[2]+'.csv',RiskFiles.template(d));
  } catch(e) {$('validation').textContent=e.message;}
};
$('import').onclick=()=>{
  modal('导入年度数据',`<p>先下载模板，按连续年度填写汇总数字。保留项目名和单位，另存为 UTF-8 CSV。无需填写企业名称或纳税人识别号。</p>
    <p>只在本机读取，最多 256 KB。导入会沿用当前预警区间。</p>
    <div class="tools"><button id="get-template">下载模板</button><button id="browse" class="primary">选择 CSV 文件</button></div>`);
  $('get-template').onclick=template;
  $('browse').onclick=()=>$('file').click();
};
$('file').onchange=async e=>{
  const file=e.target.files[0];
  if (!file) return;
  e.target.value='';
  try {
    if (!/\.csv$/i.test(file.name)||file.size>262144) throw Error('请使用 256 KB 以内的 CSV 文件。');
    const d=RiskFiles.parse(await file.text());
    if (canReplace()) {replace(d,'local');$('modal').close();}
  } catch(e) {
    const p=document.createElement('p');p.className='error';p.setAttribute('role','alert');
    p.textContent='导入失败 · '+e.message;
    $('modal-content').querySelector('.error')?.remove();
    $('modal-content').prepend(p);
  }
};
function preparePrint() {
  const {rows,grade,alerts,missing}=result,{gap,rates}=crossCheck(data);
  $('print').innerHTML=`<h1>物流企业税收风险复核表 · ${data.years[2]} 年</h1>
    <p>${sources[source]}　${custom()?'自定义区间':'案例区间'}　${grade}　预警 ${alerts} 项　待补 ${missing} 项</p>
    <table><thead><tr><th>指标</th><th>${data.years[1]} 年</th><th>${data.years[2]} 年</th><th>参考区间</th><th>状态</th><th>复核进度</th></tr></thead>
    <tbody>${rows.map(r=>`<tr><td>${r.name}</td><td>${metric(r.previous.value,r.unit)}</td><td>${metric(r.current.value,r.unit)}</td>
      <td>${range(r)}</td><td>${r.status}</td><td>${notes[r.id]?.state||'未复核'}</td></tr>`).join('')}</tbody></table>
    <h2>账表核对</h2><p>应税销售额 − 营业收入 − 口径调整净额 = ${gap===null?'数据不足':fmt(gap)+' 元'}</p>
    <p>同比变化　${rates.map(([name,n])=>name+' '+metric(n,'%')).join('　')}</p>
    <h2>预警、待补与复核记录</h2>
    ${rows.filter(r=>r.alert || r.current.reason || notes[r.id]?.text).map(r=>
      `<article><b>${r.name} · ${r.status} · ${r.owner}</b><p>${r.current.reason||r.check}　${r.evidence}</p>
       ${notes[r.id]?.text?'<p>记录　'+escapeHTML(notes[r.id].text)+'</p>':''}</article>`).join('') || '<p>无待列事项。</p>'}
    <p>预警仅用于初筛，需结合实际业务及所属期政策复核。未触发预警不代表没有风险。</p>`;
}
$('export').onclick=()=>{
  if (dirty) {$('validation').textContent='请先应用或取消修改，再导出报告。';return;}
  modal('导出复核报告',`<p>包含全部指标、账表核对与复核记录。导出后请妥善保管，避免将真实业务数据提交到公开仓库。</p>
    <div class="tools"><button id="print-now">打印 / 保存 PDF</button><button id="csv" class="primary">导出 CSV</button></div>`);
  $('print-now').onclick=()=>{$('modal').close();preparePrint();window.print();};
  $('csv').onclick=()=>{
    download('物流风控-复核表-'+data.years[2]+'.csv',RiskFiles.report(data,bounds,notes,sources[source]));
    $('modal').close();
  };
};
window.onbeforeprint=()=>{
  if (dirty) $('print').textContent='请先应用或取消修改，然后打印复核表。';
  else preparePrint();
};
window.onafterprint=()=>{$('print').innerHTML='';};
render();
