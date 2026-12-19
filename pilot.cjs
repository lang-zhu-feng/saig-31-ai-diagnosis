'use strict'
const rules=require('./validation.js')
const validate=fields=>{
 if(Object.keys(fields).length)throw Object.assign(Error(Object.values(fields).join(' ')),{public:true,fields})
}
const crypto=require('node:crypto')
const digest=t=>crypto.createHash('sha256').update(t).digest('hex')
const states={waiting:'待企业取舍',active:'试点进行中',blocked:'遇阻待处理',returned:'请顾问调整',done:'首周已复核',archive:'旧版已归档',revoked:'已撤回'}
module.exports=({db,run,one,all,id,check,esc,checkText})=>{
 db.exec(`
 CREATE TABLE IF NOT EXISTS people(uid TEXT PRIMARY KEY, name TEXT UNIQUE, role TEXT, salt TEXT, hash BLOB, address TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS logins(token TEXT PRIMARY KEY, uid TEXT REFERENCES people, expires INTEGER);
 CREATE TABLE IF NOT EXISTS pilots(pid TEXT PRIMARY KEY, sid TEXT, v INTEGER, advisor TEXT REFERENCES people, client TEXT REFERENCES people,
  phase TEXT, choice INTEGER, step INTEGER, seq INTEGER, updated INTEGER, FOREIGN KEY(sid,v) REFERENCES reports(sid,v));
 CREATE TABLE IF NOT EXISTS events(pid TEXT REFERENCES pilots,seq INTEGER,actor TEXT REFERENCES people,kind TEXT,note TEXT,at INTEGER,seen INTEGER DEFAULT 0,PRIMARY KEY(pid,seq));
 CREATE TABLE IF NOT EXISTS sheet_exports(pid TEXT REFERENCES pilots,seq INTEGER,actor TEXT REFERENCES people,at INTEGER);
 CREATE INDEX IF NOT EXISTS client_work ON pilots(client,updated);
 CREATE INDEX IF NOT EXISTS advisor_work ON pilots(advisor,updated);
 `)
 const relay=require('./relay.cjs')({db,run,one,all,id,check})
 const account='请登录对应的本题账号'
 return (b,guest,token,setToken)=>{
  const now=Date.now(),send=response=>({response})
  const me=token&&one('select p.uid,name,role,address from people p join logins l on p.uid=l.uid where l.token=? and expires>?',digest(token),now)
  if(b.op==='logout'){
   if(token)run('delete from logins where token=?',digest(token))
   setToken('');return send({ok:true})
  }
  if(b.op==='login'||b.op==='register'){
   check(!me,'请先退出当前账号')
   const name=String(b.name||'').trim().toLowerCase()
   validate(rules.account(b))
   let person=one('select * from people where name=?',name)
   if(b.op==='register'){
    check(!person,'账号已注册。请登录已有账号，或更换账号。','name')
    check(['advisor','client'].includes(b.role),'请选择身份')
    const uid=id(),salt=id(),address=b.role==='client'?id().slice(0,12).toUpperCase():null
    run('insert into people values(?,?,?,?,?,?)',uid,name,b.role,salt,crypto.scryptSync(b.password,salt,64),address)
    person={uid}
   }else{
    const test=crypto.scryptSync(b.password,person?.salt||'local',64)
    check(person&&crypto.timingSafeEqual(test,person.hash),'账号或密码有误，请核对账号后重新输入密码。','password')
   }
   const value=id()
   run('delete from logins where expires<=?',now)
   run('insert into logins values(?,?,?)',digest(value),person.uid,now+604800000)
   setToken(value);return send({ok:true})
  }
  if(b.op==='who'){
   if(!me&&token)setToken('')
   return send(me?{name:me.name,role:me.role,address:me.address}:{role:'guest',expired:!!token})
  }
  if(!me&&(token||b.identity))throw Object.assign(Error('登录已失效，请重新登录后重试。'),{public:true,reauth:true})

  if(b.identity!==undefined)check(b.identity===(me?.name||''),'账号已变化，请刷新页面')
  if(['list','get','create','report','open','download','answer'].includes(b.op)){
   check(!me||me.role==='advisor','企业端只读获授权的试点')
   return {user:me?.uid||guest}
  }
  check(me,account)
  if(['relays','invite','cancelInvite','join','handback','relayGet','relayAnswer'].includes(b.op))return relay.process(b,me)
  const advisor=me.role==='advisor',uid=me.uid
  const view=p=>{
   const data=JSON.parse(one('select snapshot from reports where sid=? and v=?',p.sid,p.v).snapshot)
   const peer=one('select name from people where uid=?',advisor?p.client:p.advisor).name
   const unread=one('select count(*) n from events where pid=? and actor<>? and seen=0',p.pid,uid).n
   const row={pid:p.pid,v:p.v,phase:p.phase,status:states[p.phase],choice:p.choice,step:p.step,seq:p.seq,updated:p.updated,peer,unread,company:data.company,job:data.jobs[p.choice].name}
   if(advisor)row.sid=p.sid
   return {row,data}
  }
  if(b.op==='inbox')return send(all(advisor?'select * from pilots where advisor=? order by updated desc':"select * from pilots where client=? and phase<>'revoked' order by updated desc",uid).map(p=>view(p).row))
  const event=(p,kind,note)=>{
   p.seq++;p.updated=now
   run('update pilots set phase=?,choice=?,step=?,seq=?,updated=? where pid=?',p.phase,p.choice,p.step,p.seq,now,p.pid)
   run('insert into events(pid,seq,actor,kind,note,at) values(?,?,?,?,?,?)',p.pid,p.seq,uid,kind,note,now)
  }
  if(b.op==='recipient'||b.op==='share'){
   check(advisor,'仅访谈顾问可交接')
   check(!rules.address(b.address),rules.address(b.address),'address')
   const client=one("select uid,name from people where role='client' and address=?",String(b.address||'').trim().toUpperCase())
   check(client,'接收码无效。请核对企业工作台中的接收码。','address')
   if(b.op==='recipient')return send({name:client.name})
   check(client.name===b.recipient,'请再次核对接收人')
   const r=one('select r.* from reports r join sessions s using(sid) where s.owner=? and r.sid=? and r.v=? and s.revision=r.revision',uid,b.sid,b.v)
   check(r?.snapshot,'请用当前答复重新生成可交接的报告')
   check(!one('select 1 from relays where sid=? and client<>?',r.sid,client.uid),'本次接力已绑定其他企业，请新建访谈。','address')
   const prior=all("select * from pilots where sid=?",b.sid)
   for(const old of prior){
    check(old.client===client.uid,'这份访谈已经关联其他企业，请新建独立访谈')
    if(old.phase==='revoked')continue
    if(old.v===r.v&&old.phase!=='archive')return send({pid:old.pid})
    check(old.v<r.v,'已交接更新版本，旧版仅可回看')
    if(old.phase!=='archive'){old.phase='archive';event(old,'已换版','请查看 V'+r.v+'，本版仅供回看。')}
   }
   const pid=id(),p={pid,phase:'waiting',choice:r.choice,step:0,seq:0}
   run('insert into pilots values(?,?,?,?,?,?,?,?,?,?)',pid,b.sid,r.v,uid,client.uid,p.phase,p.choice,0,0,now)
   event(p,'顾问提交 V'+r.v,'请比较三项建议，确认优先项或说明需要调整的地方。')
   return send({pid})
  }
  let p=one("select * from pilots where pid=? and (advisor=? or (client=? and phase<>'revoked'))",b.pid||'',uid,uid)
  check(p,'试点不可用或授权已撤回')
  const {data}=view(p)
  const details=()=>({...view(p).row,data,events:all('select seq,actor=? as mine,actor=? as advisor,kind,note,at,seen from events where pid=? order by seq desc',uid,p.advisor,p.pid)})
  if(b.op==='pilot'){
   if(b.read)run('update events set seen=1 where pid=? and actor<>?',p.pid,uid)
   return send(details())
  }
  if(b.op==='sheet'){
   check(p.phase!=='revoked','授权已撤回')
   check(b.seq===undefined||b.seq===p.seq,'动态已更新，请同步后再下载')
   run('insert into sheet_exports values(?,?,?,?)',p.pid,p.seq,uid,now)
   return send({html:sheet(details(),esc)})
  }
  check(b.op==='act'&&p.seq===b.seq,'进度已变化，请重新读取后再提交')
  if(b.action==='revoke'){
   check(advisor&&p.phase!=='revoked','仅顾问可撤回')
   p.phase='revoked';event(p,'已撤回','企业端访问已关闭。')
   return send(details())
  }
  check(!['revoked','archive','done'].includes(p.phase),'本版已关闭')
  validate(rules.note(b.note,b.action==='finish'&&p.step===0?b.confirmed===true:undefined))
  const note=b.note.trim()
  check(note.length>=2,'请填写取舍原因、处理意见或检查结果')
  const job=data.jobs[p.choice]
  let kind
  switch(b.action){
   case 'accept':
   case 'return':
    check(!advisor&&['waiting','returned'].includes(p.phase),'请由企业负责人在试点前决定')
    check(Number.isInteger(b.choice)&&b.choice>=0&&b.choice<3,'请选择优先项')
    p.choice=b.choice
    p.phase=b.action==='accept'?'active':'returned'
    kind=(p.phase==='active'?'选择试点 · ':'请调整 · ')+data.jobs[p.choice].name
    break
   case 'reply':
    if(advisor&&p.phase==='returned')p.phase='waiting'
    kind=advisor?'顾问回复':'企业补充';break
   case 'block':
    check(p.phase==='active','当前不能标记遇阻')
    p.phase='blocked';kind=job.plan[p.step][1]+' · 遇阻';break
   case 'resume':
    check(p.phase==='blocked','当前没有阻塞')
    p.phase='active';kind='已处理，继续'+job.plan[p.step][1];break
   case 'finish':
    check(p.phase==='active'&&p.step<4,'请先处理阻塞或等待企业取舍')
    check(!advisor||![0,3].includes(p.step),'范围与最终复核须由企业负责人确认')
    check(p.step!==0||b.confirmed===true,'请先核对授权和边界')
    kind=job.plan[p.step][1]+' · 已记录'
    if(++p.step===4)p.phase='done'
    break
   default:check(false,'不支持的操作')
  }
  event(p,kind,note)
  return send(details())
 }
}

// Standalone customer copy contains only the explicitly shared fields.
function sheet(p,esc){
 const d=p.data,j=d.jobs[p.choice]
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>试点行动单 · ${esc(d.company)}</title>
 <style>*{box-sizing:border-box;overflow-wrap:anywhere}body{max-width:900px;margin:auto;padding:20px;color:#172e3c;font:16px/1.7 "Microsoft YaHei",sans-serif}header{background:#162e40;color:white;border-radius:16px;padding:22px}h1{font-size:1.7em;margin:8px 0}h2{color:#12675c;font-size:1.2em;margin-top:24px}section,li{border-bottom:1px solid #d9e1e4;padding:10px 0;break-inside:avoid}ol{padding-left:20px}aside{padding:14px;background:#fff5de}p{margin:.4em 0}small{font-size:.88em} @media print{header{color:#132d40;background:white;padding:0}h2{break-after:avoid}}@media screen and (prefers-color-scheme:dark){html{color-scheme:dark;background:#101c24}body{color:#e2efef}section h2,h2,b,a{color:#9ce2cf}aside,article div.chosen{background:#193a3a;color:#effffb}article div,section,li{border-color:#4e6971}article div.chosen{border-color:#84e5c1}}</style>
 <header>企业试点行动单　/　V${p.v} · 第 ${p.seq} 条动态　/　${p.status}
 <h1>${esc(d.company)} · ${j.name}</h1>
 ${esc(d.pain)}　·　${esc(d.volume||'工作量待核实')}<p>${j.low}–${j.high} 工作日　¥${j.from}–${j.to}　·　验收人 ${esc(j.owner)}</p>
 <small>顾问建议 ${d.jobs[d.choice].name}　·　${p.phase==='waiting'||p.phase==='returned'?'待企业确认':'请以动态中的决定为准'}</small></header>
 <h2>第一周 · 已记录 ${p.step} / 4</h2>
 <aside>范围　${esc(d.scope||'待核实')}。原估算待办　${esc(j.warnings.join('、')||'复核授权与样本')}。首周以走查为主，完成复核不代表上线。</aside>
 <ol>${j.plan.map(([when,name,task],i)=>'<li><b>'+(i<p.step?'已记录 · ':'')+when+'　'+name+'</b><br>'+esc(task)+'</li>').join('')}</ol>
 <h2>双方决定与检查记录</h2>${p.events.map(e=>'<p><b>'+new Date(e.at).toISOString().slice(0,16).replace('T',' ')+' UTC · '+(e.advisor?'顾问':'企业')+' · '+esc(e.kind)+'</b><br>'+esc(e.note)+'</p>').join('')}
 <h2>三项试点与估价依据</h2><p>预算上限 ${d.budget===null?'待核实':'¥'+d.budget}　工期上限 ${d.limit===null?'待核实':d.limit+' 工作日'}。整理、开发、联调验收按单人串行计，自拟费率 ¥${d.rate} / 人日。如需纸本双录，估算已加 1 人日。等待、硬件、税费与外部用量另计。</p>
 ${d.jobs.map((x,k)=>'<section><b>'+(p.choice===k?'当前优先 · ':'')+x.name+'</b>　'+x.basis+'<p>'+esc(x.steps)+'</p><p>风险　'+x.risk+'。'+x.test+'</p>'+x.days.map(a=>a.join('–')).join(' + ')+' 人日（'+x.extra+'） · '+x.low+'–'+x.high+' 工作日 · ¥'+x.from+'–'+x.to+'</section>').join('')}
 <p>请核实试点授权。离线副本不会自动更新，反馈请回试点工作台记录。</p></html>`
}
