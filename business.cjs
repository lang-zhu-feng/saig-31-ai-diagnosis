const libraries={
 餐饮:[['订餐核对','顾客下单','点菜单','逐项比对菜名、份数和忌口，缺失时向点单员确认','后厨备餐单','漏菜与错份数'],['备料清点','每日打烊','销量和余料台账','按配方归并需求，缺失配方单列','补货候选清单','数量与单位'],['反馈追踪','收到评价','顾客脱敏反馈','分类菜品与服务问题并附原文，退款交经理','跟进草稿','投诉遗漏']],
 制造:[['报修受理','设备报障','设备号与故障记录','提取机型和时间，缺项交调度追问','维修工单草稿','设备号与缺项'],['交班核对','轮班前','未结工单及维修记录','按单号对照修理进度，标出冲突','待办交班表','未结工单遗漏'],['故障复盘','每月末','已结维修单','按设备归并故障次数，附原单号','复盘清单','重复计数']],
 设计:[['创意简报','接到委托','客户需求记录','逐条整理交付尺寸与范围，缺项标出','设计任务书','遗漏要求'],['版本核对','收到修改意见','审稿批注及历史版号','比对版号，按图层归并冲突批注','改稿清单','版本归属'],['交付检查','提交客户前','交付清单和授权说明','对照约定核验文件名、格式与授权期限','待补材料表','缺件和过期项']],
 通用:[['需求受理','收到需求','业务记录','按日期、责任人和诉求建立索引，空项退回','需求卡','诉求与责任人'],['进度核对','团队交接前','任务台账','按编号比对状态，标出冲突','未结任务表','逾期项'],['归档复核','每周结束','办结记录','按类别汇总并列出来源编号','周报草案','遗漏与重复']]
}
const domain=a=>/餐|厨房|烘焙|咖啡|饭店|面馆|茶饮|外卖/.test(a)?'餐饮':/工厂|制造|机械|设备|维修|机修|加工/.test(a)?'制造':/设计|广告|视觉|文创/.test(a)?'设计':'通用'
const rules=require('./validation.js'),{labels,unknown}=rules
const paperOnly=a=>/纸|手写/.test((a[3]||'').replace(/(?:无|没有|不用|不含|非)(?:纸质|纸本|纸|手写)/g,''))
function questions(a){
 const key=domain(a[0]),library=libraries[key],items=library.map(row=>row[0]).join('、')
 const topic=a.length>1?tasks({answers:a},1).jobs[0]:null
 const matched=topic?.matched
 const flow=matched?topic.name.replace('助手',''):'这项工作'
 const input=matched?topic.input:'相关记录'
 return ['请介绍一下企业主营业务。',key+'业务里，'+items+'，哪一项最费时间？也可说其他难点。',flow+'每天或每周要处理多少笔？',input+'目前用什么载体记录？',paperOnly(a)?'纸单由谁获准在本机双录核对？':/群|聊天|微信/.test(a[3])?'能否仅摘录已获授权的脱敏业务字段？':'能否授权导出脱敏的'+input+'？','谁能对'+(matched?topic.output:'试点产物')+'作最后确认？',/不能导出|不许导出|不可导出|禁止导出/.test(a[4])?'既然不能导出，允许在哪台本机用脱敏样本验证？':'资料允许在哪个环境中处理？','能留给试点几个工作日？','试点预算上限是多少元？','核对以上记录，首批'+(matched?topic.output:'试点')+'还要限定什么范围？']
}
function ceilings(a){return {budget:rules.cap(a[8],false),limit:rules.cap(a[7],true)}}
function tasks(s,rate){
 const a=s.answers,key=domain(a[0]),paper=paperOnly(a),noCloud=/不.*云|本机|本地|离线|内网/.test(a.join())
 const restricted=/不得|不允许|不能导出|不可导出|禁止导出|不许导出|不能录入|未授权|拒绝|不授权|不可录入|不准|无权|禁止录入/.test(a.slice(3).join('，'))
 const authorized=!restricted&&!unknown(a[4])&&/已获准|已授权|同意|可授权|允许|获授权|可以导出|可导出|获准/.test(a[4])
 const source=restricted?'受资料限制，暂停导出与录入，仅用合成样本验证。取得书面许可后重新核定范围':paper?'纸本由授权人员在本机双录核对，未经许可不录入':/接口|API/i.test(a[4])&&!/无|没有|不/.test(a[4])?'先用脱敏导出文件，接口只在另获授权和联调后启用':'由经办人手动整理已授权脱敏文件，暂不依赖系统接口'
 const owner=unknown(a[5])?'业务负责人（待核实）':a[5]
 const signals={
  餐饮:[/订餐|遗漏订单|漏单|点单|外卖|错单|接单|出餐|漏菜/,/备料|菜品成本|采购|食材|补货|库存|原料/,/评价|投诉|反馈|售后|差评|客诉|退款/],
  制造:[/报修|派工|派单/,/交接|交班|交付|换班|漏传|接班|未结/,/复盘|统计|月报|频次|汇总|重复故障/],
  设计:[/需求|委托|简报/,/改稿|版本|批注|修改|改版|审稿|旧稿|版号/,/交付|版权|授权|出图|漏发|到期/],
  通用:[/受理|沟通|需求|客服/,/进度|分派|交接/,/归档|资料|整理|周报/]
 }[key]
 const pain=a[1]||''
 const emphasis=pain.split(/主要|最怕|尤其|重点|卡在|最难|最烦|优先/).at(-1)
 const hits=signals.map((re,i)=>({i,match:re.exec(emphasis)})).filter(x=>x.match)
 const focus=hits.at(-1)?.i??signals.findIndex(re=>re.test(pain))
 const risks={
  餐饮:['同菜不同规格或忌口错配，暂停出单并请点单员回查原单','单位混用会误报缺货，库管复核配方与单位后再下单','同一客诉重复跟进，按评价编号去重，退款交经理'],
  制造:['设备编号缺失会派错工位，退回调度补录，禁止自动派工','跨班状态过期，冲突单保留两方记录并由交班人签收','返修可能重复计数，按原工单查重后重算'],
  设计:['需求变更未签认，冻结任务书并请客户确认范围','旧版批注混入新版，隔离无版号文件并由主设计师复核','授权过期或缺件，暂停交付并补齐凭证'],
  通用:['缺少责任人，退回发起人补齐再登记','同一编号状态冲突，保留原记录并由经办人签认','重复记录影响汇总，按来源编号去重并复核']
 }[key]
 const ordered=[...libraries[key]]
 if(focus>0)ordered.unshift(...ordered.splice(focus,1))
 const jobs=ordered.map(([name,trigger,input,action,output,verify],i)=>{
  const family=libraries[key].findIndex(row=>row[0]===name)
  let days=[[1,2],[2+family,4+family],[1,2]]
  if(paper)days[0]=[2,3]
  const low=days.reduce((v,d)=>v+d[0],0),high=days.reduce((v,d)=>v+d[1],0)
  const term=signals[family].exec(pain)?.[0]
  const basis=()=>term?'Q2 提到“'+term+'”，重点检查'+verify:'Q1 行业备选，先核实是否存在'+verify+'问题'
  let risk=risks[family]
  if(key==='餐饮'&&family===0&&/漏单|遗漏订单|接单|外卖/.test(pain)){
   trigger='每个接单批次结束时'
   input='外卖订单与后厨接单记录'
   action='按订单号逐笔勾对，分列无回执、重复和已取消订单，由值班员回查后补录'
   output='漏单待查清单'
   verify='漏单识别与取消单排除'
   risk='取消单可能被当成漏单，先核对平台状态，禁止自动补单'
  }
  if(key==='制造'&&family===1&&term){
   action='按工单号对照上班未结表和本班签收表，标明未签收、状态冲突与待补责任班组'
   verify='未签收工单和状态冲突'
  }
  if(key==='设计'&&family===1&&term){
   action='按稿件号和版号将批注定位到图层，分离旧版与当前版，冲突意见交主设计师裁定'
   output='分版改稿清单'
  }
  const extra=['单笔整理','跨记录核对加 1 人日','汇总与追溯加 2 人日'][family]
  return {name:name+'助手',risk,extra,owner,verify,action,trigger,input,output,matched:i===0&&focus>=0,basis:basis(),steps:trigger+'，经资料方授权后使用'+input+'。'+action+'，生成'+output+'。资料冲突或缺失交'+owner+'复核，签字后再使用。',test:'抽取 10 份已核实样本，人工逐条比对'+verify+'，保留差异记录，未通过先修订再复测。',days,low,high,from:low*rate,to:high*rate}
 })
 const gates=[unknown(a[3])&&'核实资料载体',!authorized&&(restricted?'暂缓取数，重新确认授权':'取得资料授权'),unknown(a[5])&&'指定验收人',unknown(a[6])&&'确认处理环境'].filter(Boolean)
 const mode=noCloud?'仅限授权的本机或内网环境，禁止向云端传输':'默认本地试点，云端权限待另行核实'
 const caps=ceilings(a)
 for(const j of jobs){
  const warnings=[...gates,caps.budget===null?'确认预算上限':j.to>caps.budget?'缩小范围或重议预算':null,caps.limit===null?'确认可用工作日':j.high>caps.limit?'核对排期并安排分期':null,!j.matched&&'复核该项与当前难点的关联'].filter(Boolean)
  j.warnings=warnings
  j.plan=[
   ['第 1 天','确认边界',owner+'核准试点范围、授权与排期。'+(warnings.length?'先处理「'+warnings.join('、')+'」。':'')+'留存范围确认单，未确认前只用合成样本。'],
   ['第 2 天','备齐样本','经办人准备 10 份'+j.input+'，包括一份异常记录。'+source+'。'+mode+'。交付脱敏样本目录，不足则补采。'],
   ['第 3–4 天','人工对照','执行人按“'+j.action+'”试排'+j.output+'，与人工结果对照，登记编号、差异与处置。未完成开发时先手工走查。'],
   ['第 5 天','复核去留',owner+'检查'+j.verify+'。'+j.risk+'。未解决差异先返工，记录继续或暂停的理由，沿用原流程直到验收。']
  ]
 }
 return {key,source,mode,jobs,...caps,restricted,gates}
}
function rangeCheck(lo,hi,cap){
 return cap===null?'待核实':lo>cap?'低估值已超限':hi>cap?'高估值超限':'区间内'
}
function render(s,rate,version,esc,choice){
 const {key,source,mode,jobs,budget,limit}=tasks(s,rate),a=s.answers,first=jobs[choice]
 const actual=t=>esc(t||'待核实')
 const cost=j=>rangeCheck(j.from,j.to,budget)
 const time=j=>rangeCheck(j.low,j.high,limit)
 const cap=budget===null?'待核实':'¥'+budget,deadline=limit===null?'待核实':limit+' 个工作日'
 const issues=first.warnings,missing=rules.missing(a).map(k=>'Q'+(k+1)+' '+labels[k])
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>企业 AI 诊断 · ${key}</title>
 <style>*{box-sizing:border-box;overflow-wrap:anywhere}body{margin:0 auto;padding:3%;max-width:960px;font:16px/1.65 "Microsoft YaHei",sans-serif;color:#202744}header{background:#15384a;padding:23px;color:#fff;border-radius:17px}h1{margin:.35em 0;font-size:clamp(25px,4vw,34px)}h2{font-size:1.26em;margin:1.2em 0 .6em}header strong{color:#d5f399}aside{border-left:4px solid #208776;background:#edf6f3;padding:12px 18px}p{margin:.48em 0}section{border-bottom:1px solid #d2cee4;padding-bottom:12px;break-inside:avoid}section h2,b{color:#12685e}small{font-size:14px}article{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}article div{padding:14px;border:1px solid #dedbee;border-radius:12px}article div.chosen{border-color:#116558;background:#edf8f4}article b{display:block;font-size:18px}li{margin:7px 0}a{color:#12685e}footer{padding:20px 0}h2{break-after:avoid}@media(max-width:630px){article{grid-template-columns:1fr}body{padding:14px}header{padding:16px}ol{padding-left:22px}}@media print{body{font-size:11pt}small{font-size:10pt}article{grid-template-columns:repeat(3,1fr)}header,header strong{background:white;color:#292553}article,aside,ol{break-inside:avoid}}@media screen and (prefers-color-scheme:dark){html{color-scheme:dark;background:#101c24}body{color:#e2efef}section h2,h2,b,a{color:#9ce2cf}aside,article div.chosen{background:#193a3a;color:#effffb}article div,section,li{border-color:#4e6971}article div.chosen{border-color:#84e5c1}}</style>
 <header><small>洞见工坊　 /　 企业诊断 V${version}　 /　 估价规则 3.1</small>
 <h1>${key}业务 · 首选${first.name}</h1>
 <strong>${first.low}–${first.high} 个工作日　·　¥${first.from} 至 ¥${first.to}</strong>
 <p>${actual(a[0])}　/　${actual(a[1])}　/　工作量 ${actual(a[2])}</p>
 <small>${first.basis}。顾问建议待负责人核实，企业决定另见行动单。</small></header>
 <p>待核实　${missing.join('、')||'各项均已填写，请复核授权'}</p><h2>三项试点，先做哪一个？</h2>
 <p>预算上限 ${cap}　·　时间上限 ${deadline}　·　每人日 ¥${rate}</p>
 <article>${jobs.map((j,i)=>`<div class="${choice===i?'chosen':''}"><small>${choice===i?'首选':'备选'}　/　0${i+1}</small><b>${j.name}</b>${j.output}<p>${j.low}–${j.high} 个工作日<br>¥${j.from} 至 ¥${j.to}</p><small>费用 · ${cost(j)}<br>工期 · ${time(j)}</small></div>`).join('')}</article>
 <h2>首周启动清单 · ${first.name}</h2><aside>开工前要核实　${issues.join('、')||'确认输入与授权真实有效，再安排试点'}。</aside>
 <p>补充限制　${actual(a[9])}。首周先验证流程，完整开发以估算工期为准。</p><ol>${first.plan.map(t=>'<li><b>'+t[0]+' · '+t[1]+'</b>　'+esc(t[2])+'</li>').join('')}</ol>
 <h2>执行与验收</h2>
 ${jobs.map((j,i)=>`<section><h2>0${i+1}　${j.name}　${choice===i?'· 首选':''}</h2><small>${j.basis}</small><p>${esc(j.steps)}</p><p><b>风险与处置</b>　${j.risk}</p><p><b>试点验收</b>　${j.test}</p><p>资料整理、开发、联调验收分别为 ${j.days.map(t=>t.join('–')).join(' / ')} 人日（${j.extra}）。</p><b>${j.low}–${j.high} 人日 × ¥${rate}　=　¥${j.from}–${j.to}</b></section>`).join('')}
 <h2>费用从哪里来</h2><aside>团队自拟估价。资料整理 1–2 人日，纸质双录另加 1 人日。基础开发 2–4 人日，跨记录核对和汇总分别多 1、2 人日。联调验收 1–2 人日。单人串行，人日等同计划工作日。未计接口等待、节假日、硬件、模型用量和税费。区间核对仅比较单项，各项独立估价，通用准备已计入，不重复收取共用费。未识别的时间或预算请人工确认。</aside>
 <h2>访谈现状 · 共 ${a.length} 轮</h2>${labels.map((l,i)=>`<p><b>Q${i+1} ${l}</b>　${actual(a[i])}</p>`).join('')}
 <footer>内含完整访谈答复，请核对授权后交接。方案和测算须人工复核。</footer></html>`
}
module.exports=({db,run,one,all,id,check,esc})=>{
 db.exec('create table if not exists sessions(sid text primary key,owner text,started integer,answers text,revision integer);create table if not exists reports(sid text,v integer,revision integer,rate integer,html text,downloads integer default 0,primary key(sid,v));')
 if(!all('pragma table_info(reports)').some(x=>x.name==='choice'))db.exec('ALTER TABLE reports ADD COLUMN choice INTEGER DEFAULT -1')
 if(!all('pragma table_info(reports)').some(x=>x.name==='snapshot'))db.exec('ALTER TABLE reports ADD COLUMN snapshot TEXT')
 const relay=require('./relay.cjs')({db,run,one,all,id,check})
 const collab=require('./pilot.cjs')({db,run,one,all,id,check,esc})
 return (b,guest,token,setToken)=>{
 const auth=collab(b,guest,token,setToken)
 if('response' in auth)return auth.response
 const user=auth.user
 if(auth.relay){b.sid=auth.sid;b.op=b.op==='relayAnswer'?'answer':'get'}
 const get=()=>auth.relay?one('select * from sessions where sid=?',auth.sid):one('select * from sessions where owner=? and sid=?',user,b.sid||'')
 if(b.op==='list')return all('select *, (select max(v) from reports r where r.sid=sessions.sid) as version from sessions where owner=? order by rowid desc',user).map(s=>({sid:s.sid,n:JSON.parse(s.answers).length,pain:JSON.parse(s.answers)[1],version:s.version,label:JSON.parse(s.answers)[0]||'新访谈',started:s.started}))
 if(b.op==='create'){b.sid=id();run("insert into sessions values(?,?,?,'[]',0)",b.sid,user,Date.now())}
 let s=get();check(s,'访谈不存在或无权读取');s.answers=JSON.parse(s.answers)
 const show=()=>auth.relay?{ticket:auth.ticket,revision:s.revision,answers:s.answers,questions:questions(s.answers),started:s.started,reports:[]} : ({...s,relay:relay.get(s.sid),owner:undefined,questions:questions(s.answers),options:s.answers[0]&&s.answers[1]?tasks(s,1):null,reports:all("select v,revision,rate,downloads,choice,snapshot from reports where sid=? order by v desc",s.sid).map(({snapshot,...r})=>({...r,title:JSON.parse(snapshot)?.jobs[r.choice]?.name}))})
 if(!auth.relay&&b.op==='get')run('update relays set by_client=0 where sid=?',s.sid)
 if(['get','create'].includes(b.op))return show()
 if(['open','download'].includes(b.op)){
 let r=one('select * from reports where sid=? and v=?',s.sid,b.v);check(r,'报告不存在')
 if(b.op==='download')run('update reports set downloads=downloads+1 where sid=? and v=?',s.sid,b.v)
 return r
 }
 check(s.revision===b.revision,'内容已变化，请刷新后操作')
 if(b.op==='answer'){
  check(Number.isInteger(b.i)&&b.i>=0&&b.i<10&&b.i<=s.answers.length,'最多十问，按顺序填写')
  const err=rules.answer(b.i,b.answer)
  check(!err,err,'answer')
  if(b.i===0&&s.answers[0]!==b.answer.trim())check(!relay.get(s.sid)&&!one('select 1 from pilots where sid=?',s.sid),'已交接的企业不能更名，请为另一家企业新建访谈')
  s.answers[b.i]=rules.normalized(b.i,b.answer);s.revision++
  run('update sessions set revision=?, answers=? where sid=?',s.revision,JSON.stringify(s.answers),s.sid)
  return show()
 }
 check(b.op==='report'&&s.answers[0]&&s.answers[1],'请先提供主营业务及当前难点')
 const invalid=s.answers.map((x,k)=>rules.answer(k,x)?'Q'+(k+1)+' '+rules.answer(k,x):'').filter(Boolean)
 check(!invalid.length,invalid.join(' '))
 check(Number.isInteger(b.rate)&&b.rate>0&&b.rate<=99999,'请输入 1 至 99999 的整数日费率','rate')
 const choice=b.choice===undefined?0:b.choice
 check(Number.isInteger(choice)&&choice>=0&&choice<3,'请从三项试点中选择')
 let old=one("select * from reports where json_extract(snapshot,'$.schema')=31 and sid=? and rate=? and revision=? and choice=?",s.sid,b.rate,s.revision,choice)
 if(old)return old
 let v=show().reports.length+1,html=render(s,b.rate,v,esc,choice)
 const snapshot=JSON.stringify({schema:31,...tasks(s,b.rate),company:s.answers[0],pain:s.answers[1],volume:s.answers[2],scope:s.answers[9],choice,rate:b.rate})
 run('insert into reports(sid,v,revision,rate,html,choice,snapshot) values(?,?,?,?,?,?,?)',s.sid,v,s.revision,b.rate,html,choice,snapshot)
 return {v,revision:s.revision,rate:b.rate,choice,html}
 }
}
