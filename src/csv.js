'use strict';

const RiskFiles = ((model) => {
  // Only fixed labels and decimal numbers are accepted. Never execute spreadsheet formulas.
  function decimal(s) {
    const value=String(s).trim();
    if (!value) return null;
    if (!/^-?\d+(?:\.\d{1,4})?$/.test(value) || Math.abs(Number(value))>1e13)
      throw Error('请输入普通数字，最多四位小数，绝对值不超过 10 万亿。');
    return Number(value);
  }
  function encode(rows) {
    return '\uFEFF'+rows.map(row => row.map(value => {
      const s=String(value ?? '');
      const safe=typeof value==='string' && /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(s) ? "'"+s : s;
      return /[",\r\n]/.test(safe) ? '"'+safe.replaceAll('"','""')+'"' : safe;
    }).join(',')).join('\r\n')+'\r\n';
  }
  function template(data) {
    return encode([['项目','单位',...data.years],...model.fields.map(f=>[f.label,f.unit,...data.values[f.key]])]);
  }
  function parse(text) {
    const lines=text.replace(/^\uFEFF/,'').trimEnd().split(/\r\n?|\n/);
    const rows=lines.map((line,i)=>{
      const cells=line.split(',').map(v=>v.trim().replace(/^"([^"]*)"$/,'$1').trim());
      if (cells.length!==5) throw Error('第 '+(i+1)+' 行应有五列。请用模板，并关闭数字千分位。');
      return cells;
    });
    const [title,unit,...years]=rows.shift();
    if (title!=='项目' || unit!=='单位' || years.some(y=>!/^\d{4}$/.test(y)))
      throw Error('表头应为「项目,单位,基期年份,上期年份,本期年份」。请用 UTF-8 CSV。');
    const values={};
    rows.forEach(([name,u,...cells],i)=>{
      const f=model.fields.find(field=>field.label===name);
      if (!f) throw Error('第 '+(i+2)+' 行项目名称无法识别，请对照模板。');
      if (f.unit!==u) throw Error('「'+name+'」的单位应为 '+f.unit+'。');
      if (values[f.key]) throw Error('「'+name+'」重复出现。');
      values[f.key]=cells.map((cell,j)=>{
        try {return decimal(cell);}
        catch(e) {throw Error(years[j]+' 年「'+name+'」'+e.message);}
      });
    });
    return model.validate({years:years.map(Number),values});
  }
  function range({lo,hi,unit}) {
    return lo===null ? '≤ '+hi+unit : hi===null ? '≥ '+lo+unit :
      lo===hi ? lo+unit : lo+unit+' – '+hi+unit;
  }
  function report(data,bounds,notes,source) {
    const {rows,grade,alerts,missing}=model.analyze(data,bounds);
    const {gap,rates}=model.crossCheck(data);
    const [_,prev,now]=data.years;
    return encode([
      ['物流企业税收风险复核表',now+' 年',source,grade,alerts+' 项预警',missing+' 项待补'],
      ['示例区间仅供教学，预警需结合业务凭据核实。'],
      ['编号','环节','指标',prev+' 年',now+' 年','单位','参考区间','状态','原因','计算口径','建议复核岗','核查步骤','取证清单','进度','复核记录'],
      ...rows.map(r=>[r.id,r.group,r.name,r.previous.value,r.current.value,r.unit,range(r),r.status,
        r.current.reason,r.formula,r.owner,r.check,r.evidence,notes[r.id]?.state||'未复核',notes[r.id]?.text||'']),
      [],['账表核对','应税销售额 − 营业收入 − 口径调整净额',gap??'待补','元'],
      ...rates.map(([label,value])=>[label+'同比',value??'待补','%'])
    ]);
  }
  return {decimal,template,parse,range,report};
})(typeof module==='undefined' ? TaxRisk : require('./model.js'));
if (typeof module!=='undefined') module.exports=RiskFiles;
