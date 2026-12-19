'use strict'
let invites=[]
const relayStates={pending:'等待企业接受',editing:'企业填写中',returned:'已交回顾问',expired:'邀请已过期',revoked:'接力已撤回'}
async function refreshInvites(){
 const next=await api('relays')
 if(JSON.stringify(next)===JSON.stringify(invites))return
 invites=next
 renderInvites()
 const watch=$('relayWatch')
 if(watch){
  const r=next.find(x=>x.ticket===s.ticket||x.sid===s.sid&&s.sid)
  if(!r||r.state!==watch.dataset.state||r.revision!==s.revision){
   watch.hidden=false
   watch.querySelector('span').textContent=r?'接力已更新 · '+relayStates[r.state]:'授权已撤回，请返回消息列表。'
  }
 }
}
function renderInvites(){
 if(!$('invitations'))return
 $('invitations').innerHTML=invites.length?'<h2>接力访谈</h2><div class="cards">'+invites.map((r,k)=>
  '<section><span class="tag">'+relayStates[r.state]+'</span><h3>'+esc(r.label||'访谈邀请')+'</h3><p>'+(advisor()?'企业':'顾问')+' · '+esc(r.peer)+'</p>'+
  (['pending','editing'].includes(r.state)?'<small>授权至 '+stamp(r.expires)+'</small>':'')+
  (advisor()||['pending','editing'].includes(r.state)?'<button id="join'+k+'">'+(advisor()?'查看访谈':r.state==='pending'?'接受并填写':'继续填写')+'</button>':'<small>'+(r.state==='expired'?'请顾问重新邀请，已记录的内容保留。':'等待顾问交付报告。')+'</small>')+'</section>').join('')+'</div>':''
 invites.forEach((r,k)=>{if($('join'+k))bind('join'+k,()=>work('正在打开访谈…',async()=>{
  if(advisor())return visit(r.sid)
  s=await api('join',{ticket:r.ticket})
  selection=0;draw(firstGap())
 }))})
}
function firstGap(){
 return validation.missing(s.answers).find(k=>k>=2)??s.answers.length
}
function syncPanel(){
 if(!s.ticket&&!advisor())return ''
 return '<div class="notice" id="relayWatch" data-state="'+(s.ticket?'editing':s.relay?.state||'')+'" hidden><span></span> <button class="soft" id="relaySync">同步访谈</button></div>'
}
function wireRelay(){
 if($('relaySync'))bind('relaySync',async()=>{
  const oldI=i,raw=$('answer')?.value,keep=dirty(),rate=$('rate')?.value
  await work('正在同步…',async()=>{
   s=s.ticket?await api('relayGet',{ticket:s.ticket}):await api('get',{sid:s.sid})
   draw(keep?oldI:s.answers.length,rate,keep?'已同步，下面保留未提交文字，请与最新答复对照。':'已同步最新答复。')
   if(keep)$('answer').value=raw
  })
 })
 if(s.ticket){
  bind('handback',async()=>{
   if(dirty())return requireValid({answer:'当前答复还未提交。请先记录或清空文字。'})
   await work('正在交回…',async()=>{await api('handback',{ticket:s.ticket,revision:s.revision})})
   await inbox()
  })
  return
 }
 if(!$('relayBox'))return
 const r=s.relay
 $('relayBox').innerHTML=r?'<div class="row between"><b>'+esc(r.peer)+' · '+relayStates[r.state]+'</b><button class="soft" id="renewInvite">重新邀请</button></div>'+
  (['pending','editing'].includes(r.state)?'<small>有效至 '+stamp(r.expires)+'，重新邀请会使旧邀请失效。</small><button id="cancelInvite" class="quiet">撤回接力</button>':''):
  '<details><summary id="inviteOpen">邀请企业接力填写</summary><p>对方接受后可查看本访谈十问并补充第 3–10 问。邀请有效期 24 小时，首次邀请后本访谈绑定该企业。报告另行交接。</p><label>企业接收码<input id="inviteCode" autocomplete="off" placeholder="由企业负责人在试点消息页提供"></label><button class="soft" id="resolve">核对企业</button><div id="recipientCard"></div></details>'
 const send=async(op,data)=>{
  if(dirty())return requireValid({answer:'请先记录当前答复，再管理邀请。'})
  const rate=$('rate').value
  await work('正在更新邀请…',async()=>{
   s.relay=await api(op,{sid:s.sid,ticket:r?.ticket,revision:s.revision,...data})
   draw(i,rate,op==='invite'?'邀请已发给 '+s.relay.peer+'，对方可在试点消息中接力。':'已撤回填写权限。')
  })
 }
 if(r){
  bind('renewInvite',()=>send('invite',{renew:true}))
  if($('cancelInvite'))bind('cancelInvite',()=>send('cancelInvite',{}))
 }else{
  watchField('inviteCode',()=>validation.address($('inviteCode').value))
  $('inviteCode').oninput=()=>{$('recipientCard').innerHTML=''}
  bind('resolve',async()=>{
   const address=$('inviteCode').value.trim()
   requireValid({inviteCode:validation.address(address)})
   let recipient
   try{recipient=(await api('recipient',{address})).name}
   catch(e){if(e.fields) e.fields={inviteCode:e.message};throw e}
   if(!$('inviteCode')||$('inviteCode').value.trim()!==address)return
   $('recipientCard').innerHTML='<p>仅授权 '+esc(recipient)+' 查看和补充本份访谈。</p><button id="invite">确认邀请</button>'
   bind('invite',()=>send('invite',{address,recipient}))
  })
 }
}
