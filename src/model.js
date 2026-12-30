'use strict';

// Rules are independent of the UI. Each indicator keeps its units, bounds and review steps together.
const TaxRisk = (() => {
  const groups = ['税负与发票', '经营与定价', '成本与利润', '运单管理', '土地与合同'];
  // key, label, input section, unit, requires a base year, previous, current, optional base
  const fields = [
    ['sales','营业收入','财务报表','元',false,10800000,12000000],
    ['main','主营业务收入','财务报表','元',false,10500000,11500000],
    ['warehouse','仓储业务收入','财务报表','元',false,420000,480000],
    ['profit','主营业务利润','财务报表','元',false,540000,648000],
    ['cost','营业成本','财务报表','元',true,9200000,10028000,8900000],
    ['labor','人工成本','财务报表','元',false,4104000,3960000],
    ['selling','销售费用','财务报表','元',false,180000,210000],
    ['admin','管理费用','财务报表','元',false,610000,680000],
    ['research','研发费用','财务报表','元',false,210000,300000],
    ['finance','财务费用','财务报表','元',false,80000,70000],
    ['cit','实际应纳所得税额','纳税申报','元',false,259200,192000],
    ['vat','应纳增值税额合计','纳税申报','元',false,594000,624000],
    ['taxable','增值税应税销售额','纳税申报','元',false,10800000,11800000],
    ['bridge','账税口径调整净额','纳税申报','元',false,0,-150000],
    ['land','城镇土地使用税额','纳税申报','元',true,50000,51500,48000],
    ['stamp','印花税额','纳税申报','元',true,20000,21200,19500],
    ['input','进项发票总金额','发票与定价','元',false,6400000,7200000],
    ['third','第三方开具进项发票金额','发票与定价','元',false,768000,1296000],
    ['output','销项发票总金额','发票与定价','元',false,10800000,11800000],
    ['franchise','加盟点自开销项发票金额','发票与定价','元',false,0,0],
    ['related','关联方可比单价','发票与定价','元/单',false,100,125],
    ['market','非关联方可比单价','发票与定价','元/单',false,97,120],
    ['invest','总投入','运营台账','元',false,8200000,9000000],
    ['orders','全年运单量','运营台账','单',true,120000,130000,110000],
    ['late','补录运单量','运营台账','单',false,16800,30550],
    ['area','仓储面积','运营台账','㎡',true,15000,16500,13800]
  ].map(([key,label,section,unit,base,previous,current,old]) =>
    ({key,label,section,unit,base,sample:[old ?? null,previous,current]}));
  const byKey = Object.fromEntries(fields.map(f => [f.key, f]));
  const expense = ['selling','admin','research','finance'];
  const signed = ['profit','finance','bridge'];
  const parts = {third:'input',franchise:'output',warehouse:'main',main:'sales',late:'orders'};
  const ratio = (a,b) => v => v(a) / v(b);
  const growth = (v,k) => (v(k) - v(k,1)) / v(k,1);
  const total = (v,keys) => keys.reduce((n,k) => n+v(k),0);
  const rules = [
    [0,'企业所得税税负率',2,3,'实际应纳所得税额 ÷ 营业收入',ratio('cit','sales'),
      '税务会计','按项目拆分会计利润、纳税调整和减免影响。核对年度申报主表与优惠明细，单列预缴税款，避免把补退税额当作全年税额。','年度申报主表、纳税调整表、利润表'],
    [0,'增值税税负率',5,6.5,'应纳增值税额合计 ÷ 增值税应税销售额',ratio('vat','taxable'),
      '税务会计','分开抽取运输和装卸合同，把履约内容与销售明细逐项比对。检查大额购车进项、跨期抵扣对当期税负的影响。','增值税主表、销售明细、进项台账'],
    [0,'第三方开票占比',null,15,'第三方开具进项发票金额 ÷ 进项发票总金额',ratio('third','input'),
      '采购与结算岗','按承运商汇总第三方开票金额，优先抽取大额线路。用运单号串联合同、实际承运方、开票方与收款方，记录委托结算依据。','分包合同、运单、发票、付款回单'],
    [0,'加盟点自开票占比',null,0,'加盟点自开销项发票金额 ÷ 销项发票总金额',ratio('franchise','output'),
      '网点管理岗','先确认合同约定的开票主体。若加盟点独立结算，按相同模式重设上限，再排查总部与网点重复开票。','加盟协议、结算清单、销项明细'],
    [1,'投入产出率',1.2,1.5,'营业收入 ÷ 总投入',ratio('sales','invest'),
      '运营分析岗','按线路拆分燃油、通行及外包投入，结合空驶率与吨公里单价复算收入。检查投入与收入是否来自相同期间和业务范围。','线路成本表、车辆轨迹、结算单'],
    [1,'仓储收入占比',3,null,'仓储业务收入 ÷ 主营业务收入',ratio('warehouse','main'),
      '仓储结算岗','抽取库位与在库天数，按合同单价复核结算。对比打包报价中仓储、运输和装卸收入的分摊方式。','租赁合同、出入库记录、对账单'],
    [1,'人工成本占收入比',35,45,'人工成本 ÷ 营业收入',ratio('labor','sales'),
      '人力与财务岗','分开核对自有司机和外包司机。按车队比对排班、工资计提与结算，先解释外包比例变化，再检查重复列支。','排班表、薪酬汇总、外包结算单'],
    [1,'关联交易价格差异率',0,5,'（关联方单价 − 非关联方单价）÷ 关联方单价',v => (v('related') - v('market')) / v('related'),
      '定价管理岗','匹配线路、车型、时段、装载率与账期，分别计算可比加权单价。记录关联交易定价理由和审批依据。','报价单、可比交易样本、定价审批单'],
    [2,'营业成本变动率',0,5,'（本年营业成本 − 上年营业成本）÷ 上年营业成本',v => growth(v,'cost'),
      '成本会计','对照收入和运单量的增幅，把成本变动拆成业务量与单价影响。核查油价、过路费和分包成本的归属期间。','成本明细账、加油记录、分包对账单'],
    [2,'主营利润率',4,6,'主营业务利润 ÷ 营业收入',ratio('profit','sales'),
      '财务分析岗','分别复算运输和仓储利润，核对收入确认时点与业务成本结转月份。关注高毛利线路占比变化。','分部损益表、运单签收记录、成本结转表'],
    [3,'运单量增长率',5,12,'（本年运单量 − 上年运单量）÷ 上年运单量',v => growth(v,'orders'),
      '运输调度岗','对新旧系统中的运单按业务主键去重，剔除撤单和测试单。与车辆班次、签收量及结算收入交叉核对。','调度记录、签收单、运单导出表'],
    [3,'运单补录率',null,20,'补录运单量 ÷ 全年运单量',ratio('late','orders'),
      '平台运营岗','按创建时间和发车时间找出集中补录批次。先排除系统迁移，再抽查车辆轨迹、通行记录和回单是否支持该趟运输。','平台操作日志、车辆轨迹、通行记录'],
    [2,'期间费用率',8,15,'（销售费用 + 管理费用 + 研发费用 + 财务费用）÷ 营业收入',v => total(v,expense) / v('sales'),
      '费用会计','定位变动最大的费用项目，抽取研发工时与运维工单，复核日常维护和开发项目的归集边界。','费用明细、项目立项书、工时与运维记录'],
    [4,'土地税与仓储面积弹性',0.4,0.6,'城镇土地使用税额同比变动率 ÷ 仓储面积同比变动率',v => growth(v,'land') / growth(v,'area'),
      '资产管理岗','按地块和启用月份比对面积、用途及税额。先区分建筑面积与土地面积，再检查租赁变更和减免资料。','地块清册、仓储平面图、税源明细'],
    [4,'印花税变动率',-10,10,'（本年印花税额 − 上年印花税额）÷ 上年印花税额',v => growth(v,'stamp'),
      '合同管理岗','按运输、仓储及租赁业务汇总合同，追踪增补、终止和跨期结算。抽查合同台账与申报明细能否双向对应。','合同台账、补充协议、税源明细']
  ].map(([group,name,lo,hi,formula,calc,owner,check,evidence],i) => ({
    id:i+1,group:groups[group],name,lo,hi,formula,calc,owner,check,evidence,
    unit:[5,14].includes(i+1) ? '倍' : '%'
  }));

  function example(mode='demo') {
    const values = Object.fromEntries(fields.map(f => [f.key,mode==='blank' ? [null,null,null] : f.sample.slice()]));
    if (mode==='steady') {
      for (const [k,n] of Object.entries({cit:288000,third:864000,labor:4560000,cost:9568000,
        late:15600,land:52500,bridge:-200000})) values[k][2]=n;
    }
    return {years:[2023,2024,2025],values};
  }
  function validate(data) {
    if (!Array.isArray(data.years) || data.years.length!==3 ||
      data.years.some((y,i) => !Number.isInteger(y) || y<1900 || y>9999 || (i && y!==data.years[i-1]+1)))
      throw Error('请提供三个连续年度，按从早到晚排列。');
    for (const f of fields) {
      const a=data.values[f.key];
      if (!Array.isArray(a) || a.length!==3) throw Error('缺少行「'+f.label+'」。');
      for (const [i,n] of a.entries()) {
        if (n===null) continue;
        const prefix=data.years[i]+' 年「'+f.label+'」';
        if (!i && !f.base) throw Error(prefix+'无需基期值，请留空。');
        if (!Number.isFinite(n) || Math.abs(n)>1e13 || (n<0 && !signed.includes(f.key)))
          throw Error(prefix+'超出允许范围。');
        if (f.unit==='单' && !Number.isInteger(n)) throw Error(prefix+'应为整数。');
        const parent=parts[f.key];
        if (parent && data.values[parent]?.[i]!=null && n>data.values[parent][i])
          throw Error(prefix+'不能大于「'+byKey[parent].label+'」。');
      }
    }
    return data;
  }
  const defaults=()=>rules.map(r=>[r.lo,r.hi]);
  function measure(rule,data,i) {
    const inputs=new Map();
    const read=(k,lag=0)=>{
      const n=data.values[k][i-lag],f=byKey[k];
      inputs.set(k+lag,{label:data.years[i-lag]+' 年'+f.label,unit:f.unit,n});
      return n===null ? NaN : n;
    };
    const raw=rule.calc(read)*(rule.unit==='%'?100:1);
    const list=[...inputs.values()], missing=list.filter(x=>x.n===null);
    let reason=missing.length ? '缺少'+missing.map(x=>x.label).join('、') : '';
    if (!reason && !Number.isFinite(raw)) reason='分母为零，无法计算';
    if (!reason && rule.id===14 && (data.values.area[i-1]===0 || data.values.land[i-1]===0))
      reason='上年面积或土地税额为零，无法计算同比';
    return {value:reason ? null : Number(raw.toFixed(8)),reason,inputs:list};
  }
  function grade(count,missing=0) {
    if (missing) return '暂不评级';
    return count>=6 ? '高关注' : count>=3 ? '中关注' : count ? '低关注' : '未触发';
  }
  function analyze(data,bounds=defaults()) {
    validate(data);
    const rows=rules.map((rule,i)=>{
      const [lo,hi]=bounds[i];
      if ((lo===null && hi===null) || [lo,hi].some(x=>x!==null && !Number.isFinite(x)) ||
        (lo!==null && hi!==null && lo>hi)) throw Error('请检查「'+rule.name+'」上下限。');
      const current=measure(rule,data,2), previous=measure(rule,data,1), n=current.value;
      const status=n===null ? '待补' : lo!==null && n<lo ? '偏低' : hi!==null && n>hi ? '偏高' : '区间内';
      return {...rule,lo,hi,current,previous,status,alert:['偏高','偏低'].includes(status)};
    });
    const alerts=rows.filter(r=>r.alert).length, missing=rows.filter(r=>r.status==='待补').length;
    return {rows,alerts,missing,grade:grade(alerts,missing)};
  }
  function crossCheck(data) {
    validate(data);
    const v=(k,lag=0)=>data.values[k][2-lag] ?? NaN;
    const safe=n=>Number.isFinite(n) ? Number(n.toFixed(8)) : null;
    const before=total(k=>v(k,1),expense);
    return {
      gap:safe(Number((v('taxable')-v('sales')-v('bridge')).toFixed(4))),
      rates:[['营业收入',growth(v,'sales')],['营业成本',growth(v,'cost')],
        ['主营业务利润',v('profit',1)>0 ? growth(v,'profit') : NaN],
        ['期间费用',before>0 ? (total(v,expense)-before)/before : NaN],
        ['全年运单量',growth(v,'orders')]].map(([label,x])=>[label,safe(x*100)])
    };
  }
  return {groups,fields,rules,example,validate,defaults,grade,analyze,crossCheck};
})();
if (typeof module!=='undefined') module.exports=TaxRisk;
