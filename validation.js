'use strict'
// Used by both the page and the API. Only normalized facts enter a new report.
const validation=(()=>{
 const labels=['主营业务','当前难点','工作量','资料载体','取数授权','人工验收','部署边界','工期限制','预算上限','补充范围']
 const unknown=t=>!t?.trim()||/^(待核实|待定|未知|未定|不确定|不知道|暂无|待确认|不清楚|暂不确定)$/.test(t.trim())
 const clean=v=>String(v??'').normalize('NFKC').replace(/\s/g,'')
 function account({name,password,role,op}){
  const errors={}
  if(typeof name!=='string'||!/^[a-zA-Z\p{Script=Han}][a-zA-Z0-9_\p{Script=Han}-]{1,23}$/u.test(name.trim())||/\d{7}/.test(name))
   errors.name='账号用 2–24 个汉字、字母、数字、下划线或短横线，以汉字或字母开头，勿用连续 7 位数字。'
  if(typeof password!=='string'||password.trim().length<8||password.length>96)errors.password='请输入 8–96 位密码，首尾空格不计入最少长度。'
  if(op==='register'&&!['advisor','client'].includes(role))errors.role='请选择企业负责人或访谈顾问。'
  return errors
 }
 function cap(v,days){
  const t=clean(v).replace(/^(?:试点|项目|预算|工期|上限|最多|不超过|限期|约定|可用|为|共|¥|￥|人民币|:)+/,'').replace(/(?:以内|内|封顶|为限)?[。.]?$/,'')
  const m=days?/^(\d+)(?:个?工作日)?$/.exec(t):/^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(万元|万|元)?$/.exec(t)
  if(!m)return null
  const n=Number(m[1].replaceAll(',','')+'.'+(m[2]||'0'))*(m[3]?.startsWith('万')?10000:1)
  return n>0&&n<=(days?36500:1e12)?Math.round(n*100)/100:null
 }
 function text(v){
  if(typeof v!=='string'||v.length>180)return '最多填写 180 个字符。'
  if(/[<>]/.test(clean(v)))return '请去掉尖括号和网页标记。'
  if(/收益|回报|利润|节省|增收|回本|承诺|赚|保证|保底|增幅|可省|减少成本|节约|提升|降低|翻倍|降本|提效|增利|盈利|ROI|创收|百分之|增长|省下|省钱|创利|减支|增产|多卖|营收|%|(?:省|降|增|涨|减|翻|提高|减少|缩短|增加)[约达至到近了]*[零一二三四五六七八九十百千万两0-9]/i.test(clean(v).replace(/[\p{Cf}·，,。_—-]/gu,'')))return '只记录业务事实，请去掉回报承诺、收益数字和百分比。'
  if(/(?:^|\D)1[3-9]\d{9}(?!\d)|[\w.+-]+@[\w.-]+\.\w+/.test(clean(v)))return '请删除电话或邮箱，仅保留业务信息与岗位。'
  return ''
 }
 function answer(i,v){
  const err=text(v)
  if(err)return err
  if(unknown(v))return i<2?'请填写'+labels[i]+'，这是确定试点方向的依据。':''
  if(i===2){
   const m=/^(?:(?:每天|每日|一天|每周|一周|每星期|日均|周均|每月|月均|每班|每个工作日|每工作日|每小时|平均每天|平均每周|约|大约|处理|有|共|接到|接收|接单|需要|要|为|平均|计|高峰期|大概|左右|单日|:))*(\d+)(万)?(笔|次|张|项|条|份|单|个|件|台|起|工单|宗|批|人次|套|笔订单)?(?:左右|上下|\/天|\/日|\/周|\/月|每天|每周)?$/.exec(clean(v))
   if(!m||Number(m[1])<1||Number(m[1])*(m[2]?10000:1)>1e9)return '工作量请填 1–10 亿的整数并注明周期，如每天 80 笔、每周 15 项。未统计可选暂不确定。'
   if(!/[天日周月班星期时]/.test(clean(v)))return '请注明统计周期，如每天 80 笔或每周 15 项。'
  }
  if(i===7&&cap(v,true)===null)return '工期请填 1–36500 的整数工作日，如 8 个工作日。只有日期或区间时可选暂不确定。'
  if(i===8&&cap(v,false)===null)return '预算请填大于 0 且不超过 1 万亿元的单个金额，最多两位小数，如 9500 元或 1.2 万元。'
  return ''
 }
 function normalized(i,v){
  if(unknown(v))return ''
  if(i===7)return cap(v,true)+' 个工作日'
  if(i===8)return cap(v,false)+' 元'
  return v.trim()
 }
 function missing(a){return labels.map((_,i)=>i).filter(i=>unknown(a[i])||answer(i,a[i]))}
 function note(v,confirm){
  const errors={}
  if(confirm===false)errors.confirmed='请先核对试点范围、预算与授权，再勾选确认。'
  const err=text(v)
  if(err||v.trim().length<2)errors.noteText=err||'请填写至少 2 个字，说明原因或处理结果。'
  return errors
 }
 function rate(v){return !/^\d+$/.test(String(v))||+v<1||+v>99999?'请填写 1 至 99999 的整数日费率。':''}
 function address(v){return /^[A-F0-9]{12}$/i.test(String(v||'').trim())?'':'请填企业工作台中的 12 位接收码，仅含数字和字母 A–F。'}
 return {labels,unknown,account,answer,normalized,cap,missing,text,note,rate,address}
})()
if(typeof module!=='undefined')module.exports=validation
