'use strict'
let identity,rows=[],polling=false
const advisor=()=>identity.role==='advisor'
const stamp=ms=>new Date(ms).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
async function boot(){
 identity=await api('who')
 window.currentAccount=identity.name||''
 const guest=identity.role==='guest'
 nav.innerHTML=(identity.role!=='client'?'<button class="quiet" id="history">访谈簿</button><button id="new">新访谈 ＋</button>':'')+
 (guest?'<button id="auth" class="soft">登录 / 注册</button>':'<button class="soft" id="inbox">试点消息</button><span class="user">'+(advisor()?'顾问':'企业')+' · '+esc(identity.name)+'</span><button class="quiet" id="logout">退出</button>')
 if($('new')){bind('new',startVisit);bind('history',()=>leave()&&list())}
 if(guest)bind('auth',()=>leave()&&loginView('advisor'))
 else{
  bind('logout',async()=>{if(leave()){await api('logout');location.reload()}})
  bind('inbox',()=>leave()&&inbox())
  await refreshInbox()
  setInterval(()=>refreshInbox().catch(()=>{$('inbox').textContent='消息 · 待重连'}),2500)
 }
 if(identity.role==='client')await inbox()
 else await list()
 if(identity.expired)info('登录已过期，请点登录 / 注册重新进入。')
}
function loginView(role){
 main.innerHTML=`<section class="auth grid"><span class="eyebrow">独立账号 · 本机保存</span><h1>进入协作工作台</h1>
 <small>首次使用请选身份并注册。已有账号直接登录，无需再选身份。匿名记录独立留在原浏览器。</small>
 <label>账号<input id="name" autocomplete="username" placeholder="汉字或字母开头，2–24 位" maxlength="24"></label>
 <label>密码<input id="password" autocomplete="current-password" type="password" placeholder="至少 8 位，请勿复用其他密码" maxlength="96"></label>

 <div class="line"><label>新账号身份<select id="role"><option value="advisor">访谈顾问</option><option value="client">企业负责人</option></select></label>
 <p id="roleHelp"></p><div class="row"><button id="register">注册并进入</button><button class="soft" id="login">登录已有账号</button></div></div></section>`
 $('role').value=role
 const data=op=>({op,name:$('name').value,password:$('password').value,role:$('role').value})
 $('role').onchange=()=>{$('roleHelp').textContent=$('role').value==='client'?'企业负责人可接收邀请、补充答案和确认试点。':'顾问可新建访谈、邀请企业补充资料和交付报告。'}
 $('role').onchange()
 for(const id of ['name','password','role'])watchField(id,()=>validation.account(data('register'))[id])
 for(const op of ['register','login'])bind(op,async()=>{
  const values=data(op)
  requireValid(validation.account(values))
  await work('正在验证…',async()=>{
   try{
    await api(op,values)
    $('password').value=''
    const person=await api('who')
    if(!person.name)throw Error('账号已验证，但浏览器未保留登录状态。允许本机 Cookie 后请点登录已有账号。')
    location.reload()
   }catch(e){$('password').value='';throw e}
  })
 })
 $('password').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('login').click()}
 resetFocus('name')
}
function offerShare(r,old){
 const panel=$('sharePanel')
 if(!advisor()){
  panel.innerHTML='<small>匿名报告仅供本机下载。如需企业在线反馈，请登录顾问账号后新建访谈。</small>'
  return
 }
 if(old||!r.snapshot&&r.downloads!==undefined){
  panel.innerHTML='<small>历史报告可下载，按当前答复重新生成后可交接。</small>';return
 }
 panel.innerHTML='<details><summary id="handoff">交给企业负责人跟进</summary><small>只共享此版本的企业与难点、工作量、范围、估算、三项建议及后续动态，不发送完整问答。新版交接后旧版转为只读。</small><div class="row"><input id="address" aria-label="企业接收码" placeholder="输入对方工作台的接收码" maxlength="12"><button id="lookup" class="soft">核对接收人</button></div><div id="receiver"></div></details>'
 watchField('address',()=>validation.address($('address').value))
 $('address').oninput=()=>{$('receiver').innerHTML=''}
 bind('lookup',async()=>{
  const address=$('address').value
  requireValid({address:validation.address(address)})
  const {name}=await api('recipient',{address})
  if(!$('address')||address!==$('address').value)return
  $('receiver').innerHTML='<p>交接给企业账号 <b>'+esc(name)+'</b> · '+esc(s.answers[0])+' V'+r.v+'</p><button id="share">确认交接本版</button>'
  bind('share',()=>work('正在交接…',async()=>{
   const {pid}=await api('share',{address,recipient:name,sid:s.sid,v:r.v})
   await openPilot(pid)
  }))
 })
}
function cards(){
 return rows.map((r,k)=>`<button class="case" id="case${k}"><span class="row between"><span class="tag">${r.status} · V${r.v}</span>${r.unread?'<b class="unread">'+r.unread+' 条未读</b>':''}</span>
 <b>${esc(r.company)}</b><span>${r.job}　·　${r.step} / 4</span>
 <small>${advisor()?'企业':'顾问'} ${esc(r.peer)}　·　${stamp(r.updated)}</small></button>`).join('')||'<section class="empty">'+(advisor()?'在报告页展开“交给企业负责人跟进”，核对接收码后交接。':'等待顾问交接。收到试点后，点击卡片比较方案并反馈。')+'</section>'
}
function renderCards(){
 $('caseList').innerHTML=cards()
 rows.forEach((r,k)=>bind('case'+k,()=>work('正在读取…',()=>openPilot(r.pid))))
}
function updateBadge(){
 const count=invites.filter(r=>r.unread).length+rows.reduce((n,r)=>n+r.unread,0)
 $('inbox').textContent='试点消息'+(count?' · '+count:'')
}
async function refreshInbox(){
 if(polling)return
 polling=true
 try{
  await refreshInvites()
  const next=await api('inbox'),changed=JSON.stringify(rows)!==JSON.stringify(next)
  rows=next
  updateBadge()
  if(changed&&$('caseList'))renderCards()
  const panel=$('pilotPanel')
  if(panel){
   const latest=rows.find(r=>r.pid===panel.dataset.id)
   if(!latest){main.innerHTML='<section>此版本授权已撤回，请返回试点消息。</section>';return}
   if(latest.seq>Number(panel.dataset.seq)){
    $('sync').hidden=false
    if(!dirty()&&!busy&&panel.dataset.draft!=='1')await openPilot(latest.pid,true)
   }
  }
 }finally{polling=false}
}
async function inbox(){
 await work('正在同步试点…',async()=>{
  await refreshInbox()
  main.innerHTML=`<div class="grid"><div class="cover row between"><div><span class="tag">${advisor()?'顾问':'企业负责人'} · ${esc(identity.name)}</span><h1>首周试点</h1>
  <p>${advisor()?'从反馈回到原访谈，核对企业取舍与执行记录。':'将接收码提供给顾问，接力填写访谈或接收试点报告。'}</p></div>
  ${advisor()?'<button class="hot" id="again">打开访谈簿</button>':'<div class="address"><small>企业接收码 · 仅告知对应顾问</small><b id="code">'+identity.address+'</b></div>'}</div>
  <div id="invitations" class="grid"></div><div class="row between"><h2>试点消息</h2><button id="refresh" class="soft">刷新</button></div>
  <div class="cards" id="caseList"></div></div>`
  if($('again'))bind('again',list)
  bind('refresh',inbox);renderInvites();renderCards();resetFocus('main')
 })
}
async function openPilot(pid,preserve){
 const p=await api('pilot',{pid,read:true})
 if(preserve&&(busy||!$('pilotPanel')||$('pilotPanel').dataset.id!==pid||dirty()||$('pilotPanel').dataset.draft==='1'))return
 const item=rows.find(r=>r.pid===pid)
 if(item&&item.seq<=p.seq){item.unread=0;updateBadge()}
 renderPilot(p)
}
function renderPilot(p,choice=p.choice){
 const d=p.data,j=d.jobs[choice],review=['waiting','returned'].includes(p.phase),decide=!advisor()&&review
 const active=p.phase==='active',closed=['archive','revoked','done'].includes(p.phase)
 const change=(action,label,soft=false)=>'<button class="'+(soft?'soft':'')+'" id="'+action+'" data-action="'+action+'">'+label+'</button>'
 const canFinish=active&&(!advisor()||![0,3].includes(p.step))
 const next=closed?p.status:review?(decide?'选定首项或请顾问调整':p.phase==='returned'?'处理企业意见':'等待企业确认'):p.phase==='blocked'?'处理阻塞后继续':(canFinish?'下一步 · ':'等待企业 · ')+j.plan[p.step][1]
 const cap=(lo,hi,max)=>max===null?'待核实':lo>max?'超限':hi>max?'上界超限':'区间内'
 const table=d.jobs.map((x,k)=>`<button id="option${k}" class="option" aria-pressed="${choice===k}" ${decide?'':'disabled'}>
  <span class="eyebrow">${choice===k?'✓ 当前优先':'备选 0'+(k+1)}${d.choice===k?'　·　顾问建议':''}</span><b>${x.name}</b>
  <span>${x.input} → ${x.output}</span><strong>${x.low}–${x.high} 天　¥${x.from}–${x.to}</strong>
  <small>预算 ${cap(x.from,x.to,d.budget)}　/　工期 ${cap(x.low,x.high,d.limit)}</small>
  <small>验收 · ${esc(x.owner)}　·　${x.extra}</small><small>风险 · ${x.risk}</small></button>`).join('')
 const feedback=closed?'':`<section id="feedback"><h2>${next}</h2><p>${review?decide?'当前选择“'+j.name+'”。说明原因、暂缓的方案或需要改动的条件。':'可先补充建议，企业负责人决定第一项。':p.phase==='blocked'?'说明解决方式，仍有问题可继续留言。':esc(j.plan[p.step][2])}</p>
 ${canFinish&&p.step===0?'<label><input id="confirmed" type="checkbox"> 已核对范围、预算与授权。未获许可只用合成样本</label>':''}
 <label>${review&&decide?'企业取舍':'跟进记录'}<textarea id="noteText" maxlength="180" rows="3" placeholder="${review?'说明原因、条件或待处理的事项':'记录结果、异常或待协助的事项'}"></textarea></label>
 <div class="row">${decide?change('accept','确认首选并试点')+change('return','请顾问调整',true):''}
 ${canFinish?change('finish',p.step===3?'完成首周复核':'记录完成，进入下一步'):''}
 ${active?change('block','遇阻求助',true):p.phase==='blocked'?change('resume','解除阻塞'):''}
 ${change('reply',advisor()?'回复企业':'补充留言',true)}</div></section>`
 main.innerHTML=`<div id="pilotPanel" data-id="${p.pid}" data-seq="${p.seq}" class="grid">
 <div class="row between"><button class="soft" id="allCases">← 试点消息</button><div class="row">${advisor()?'<button id="source" class="soft">回到原访谈</button>':''}${p.phase!=='revoked'?'<button id="sheet">下载离线行动单</button>':''}</div></div>
 <div class="cover compact"><div class="row between"><span class="tag">V${p.v}　·　${p.status}</span><span>${advisor()?'企业':'顾问'} · ${esc(p.peer)}</span></div>
 <h1>${esc(d.company)}　/　${j.name}</h1><p>${esc(d.pain)}　·　${esc(d.volume||'工作量待核实')}　·　${esc(d.scope||'范围待核实')}</p>
 <div class="meter">${j.plan.map((t,i)=>'<span class="'+(i<p.step?'done':'')+'"></span>').join('')}</div>
 <div class="row between"><b>${next}</b><span>首周 ${p.step} / 4</span></div></div>
 <div id="sync" class="note" hidden>对方更新了记录。<button id="reread">同步并保留文字</button></div>
 <div class="notice row between"><div><b>${p.events[0].advisor?'顾问':'企业'} · ${esc(p.events[0].kind)}</b>　${esc(p.events[0].note)}</div>${review?'<button class="soft" id="jump">'+(decide?'写下取舍 ↓':'去回复 ↓')+'</button>':''}</div>
 <details class="compare" ${review?'open':''}><summary>${decide?'比较三项，点击改选':'查看三项与估算依据'}</summary>
 <p>预算 ${d.budget===null?'待核实':'¥'+d.budget}　/　工期 ${d.limit===null?'待核实':d.limit+' 工作日'}　/　单人串行 · 自拟 ¥${d.rate} 每人日</p><div class="options">${table}</div>
 <small class="note">${j.basis}。首选整理、开发、联调验收 ${j.days.map(x=>x.join('–')).join(' / ')} 人日。如需纸本双录，估算已加 1 人日。等待、硬件、税费与模型用量另计。<br>${esc(d.source)}。${esc(d.mode)}。</small></details>
 <div class="split"><div class="grid">${feedback}<section><h2>双方动态</h2>${p.events.map(e=>'<div class="line"><small>'+(e.advisor?'顾问':'企业')+' · '+stamp(e.at)+(e.mine?e.seen?' · 对方已读':' · 已送达':'')+'</small><b>'+esc(e.kind)+'</b><p>'+esc(e.note)+'</p></div>').join('')}</section></div>
 <section><h2>首周行动 · ${j.name}</h2><small>验收人　${esc(j.owner)}</small><div class="notice">${esc(j.warnings.join('、')||'复核授权与样本后开始')}</div>
 ${j.plan.map(([when,name,task],k)=>'<div class="line"><b>'+(k<p.step?'✓ ':k===p.step?'→ ':'')+when+' · '+name+'</b><small>'+esc(task)+'</small></div>').join('')}
 ${advisor()&&p.phase!=='revoked'?'<button id="revoke" class="quiet">撤回此版本授权</button>':''}</section></div></div>`
 if($('jump'))bind('jump',()=>{$('noteText').focus({preventScroll:true});$('feedback').scrollIntoView({block:'start'})})
 bind('allCases',()=>leave()&&inbox())
 if($('source'))bind('source',()=>leave()&&work('正在打开…',()=>visit(p.sid)))
 if($('sheet'))bind('sheet',async()=>{const r=await api('sheet',{pid:p.pid,seq:p.seq});download(r.html,'text/html;charset=utf-8','行动单-V'+p.v+'-'+p.seq+'.html')})
 bind('reread',async()=>{
  const note=$('noteText')?.value
  await openPilot(p.pid)
  if(note&&$('noteText'))$('noteText').value=note
  else if(note){const copy=document.createElement('p');copy.textContent='未提交的记录 · '+note;main.prepend(copy)}
 })
 if(decide)d.jobs.forEach((x,k)=>bind('option'+k,()=>{
  const note=$('noteText').value,y=scrollY
  renderPilot(p,k);$('noteText').value=note;$('pilotPanel').dataset.draft=p.choice===k?'0':'1';$('option'+k).focus({preventScroll:true});window.scrollTo(0,y)
 }))
 watchField('noteText',()=>validation.note($('noteText').value).noteText)
 watchField('confirmed',()=>$('confirmed').checked?'':'请先核对授权和边界。')
 if(choice!==p.choice&&$('sheet')){$('sheet').disabled=true;$('sheet').textContent='提交选择后可下载'}
 const submit=action=>work('正在保存…',async()=>{
  if(action!=='revoke')requireValid(validation.note($('noteText').value,action==='finish'&&$('confirmed')?$('confirmed').checked:undefined))
  const result=await api('act',{pid:p.pid,seq:p.seq,action,choice,note:$('noteText')?.value,confirmed:!!$('confirmed')?.checked})
  renderPilot(result)
  refreshInbox().catch(()=>{})
 })
 main.querySelectorAll('[data-action]').forEach(btn=>bind(btn.id,()=>submit(btn.dataset.action)))
 if($('revoke'))bind('revoke',()=>confirm('企业端将无法再打开本版。已下载的离线副本无法收回。确认撤回？')&&submit('revoke'))
 resetFocus('main')
}
