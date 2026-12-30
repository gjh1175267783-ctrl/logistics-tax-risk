'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {analyze,defaults,grade,crossCheck,example}=require('../src/model');
const {decimal,parse,template,report}=require('../src/csv');

test('综合物流 · 15 个指标逐项复算，定位全部 6 项预警',()=>{
  const {rows,alerts,missing}=analyze(example());
  assert.deepEqual(rows.map(r=>r.current.value),[
    1.6,5.28813559,18,0,1.33333333,4.17391304,33,4,9,5.4,8.33333333,23.5,10.5,0.3,6
  ]);
  assert.deepEqual(rows.filter(r=>r.alert).map(r=>r.id),[1,3,7,9,12,14]);
  assert.equal(alerts,6);
  assert.equal(missing,0);
  assert.equal(rows[8].previous.value,3.37078652);
  assert.equal(rows[13].previous.value,0.47916667);
});
test('分级边界与覆盖率',()=>{
  assert.deepEqual([0,1,2,3,5,6,15].map(n=>grade(n)),
    ['未触发','低关注','低关注','中关注','中关注','高关注','高关注']);
  assert.equal(grade(7,1),'暂不评级');
  assert.equal(analyze(example('steady')).alerts,0);
  assert.equal(analyze(example('blank')).missing,15);
});
test('空白与零区分，没有基期只影响上期同比',()=>{
  const data=example();
  data.values.stamp[0]=null;
  data.values.cit[2]=null;
  let a=analyze(data);
  assert.equal(a.missing,1);
  assert.equal(a.grade,'暂不评级');
  assert.equal(a.rows[14].previous.value,null);
  assert.equal(a.rows[14].current.value,6);
  assert.match(a.rows[0].current.reason,/实际应纳所得税额/);
  data.values.cit[2]=0;
  assert.equal(analyze(data).rows[0].status,'偏低');
});
test('零分母与面积不变时不输出伪零值或无穷大',()=>{
  for (const [key,i,n,id] of [['vat',2,0,2],['area',2,15000,14],['area',1,0,14],
    ['land',1,0,14],['related',2,0,8],['stamp',1,0,15],['invest',2,0,5]]) {
    const d=example();d.values[key][i]=n;
    const r=analyze(d).rows[id-1];
    if (key==='vat') assert.equal(r.current.value,0);
    else {assert.equal(r.status,'待补');assert.match(r.current.reason,/零/);}
  }
});
test('阈值含边界，可覆盖、可单侧设置，不接受倒置或双空',()=>{
  const b=defaults();
  b[0]=[1.6,1.6];b[2]=[null,18];b[13]=[0.3,null];
  assert.equal(analyze(example(),b).alerts,3);
  assert.equal(analyze(example()).alerts,6);
  for (const interval of [[2,1],[null,null],[NaN,1]]) {
    b[0]=interval;assert.throws(()=>analyze(example(),b),/上下限/);
  }
});
test('印花税从 2 万降至 1.8 万，变动率为 −10%，恰好在下限',()=>{
  const d=example();d.values.stamp[2]=18000;
  const r=analyze(d).rows[14];
  assert.equal(r.current.value,-10);assert.equal(r.alert,false);
});
test('账表差额独立于评级，缺调整项不推定为零',()=>{
  const d=example(), c=crossCheck(d);
  assert.equal(c.gap,-50000);
  assert.deepEqual(c.rates.map(x=>x[1]),[11.11111111,9,20,16.66666667,8.33333333]);
  assert.equal(crossCheck(example('steady')).gap,0);
  d.values.bridge[2]=null;
  assert.equal(crossCheck(d).gap,null);
  assert.equal(analyze(d).alerts,6);
});
test('金额组成、运单总数、非负字段和年度顺序检查',()=>{
  for (const [key,n] of [['late',130001],['orders',123456.5],['third',7300000],['cit',-1],['warehouse',12000000]]) {
    const d=example();d.values[key][2]=n;assert.throws(()=>analyze(d));
  }
  const d=example();d.years[2]=2026;
  assert.throws(()=>analyze(d),/连续年度/);
});
test('仓库样例、空模板和带引号数值均可回读',()=>{
  assert.deepEqual(parse(readFileSync(join(__dirname,'../examples/demo.csv'),'utf8')),example());
  for (const name of ['demo','blank','steady']) {
    const d=example(name);
    assert.deepEqual(parse(template(d).replace('12000000','"12000000"')),d);
  }
});
test('错误项目、单位、列数、重复、缺行和表格表达式被拒绝',()=>{
  const t=template(example());
  for (const bad of [t.replace('营业收入','其他'),t.replace('元','万元'),t.replace('10800000','10,800,000'),
    t.replace('主营业务收入','营业收入'),t.replace('12000000','=1+1'),t.trim().split('\n').slice(0,-1).join('\n')])
    assert.throws(()=>parse(bad));
  for (const s of ['-','1e2','Infinity','2.12345','+1','10%']) assert.throws(()=>decimal(s));
});
test('报告含调整额核对、原始精度、复核备注转义与公式前缀防护',()=>{
  const s=report(example(),defaults(),{3:{state:'跟进中',text:' =SUM(1,2)"'}},'测试');
  assert.match(s,/-50000/);
  assert.ok(s.includes('5.28813559'));
  assert.ok(s.includes("跟进中,\"' =SUM(1,2)\"\"\""));
});
