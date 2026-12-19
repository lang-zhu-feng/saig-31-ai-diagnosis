'use strict'
require('./test-support.cjs')(async({page,db,start,DatabaseSync,click,fill,api,wait,pause,assert,fs,path})=>{
 const root=path.resolve('09-验收',new Date().toISOString().replace(/[:.]/g,'-'))
 fs.mkdirSync(root,{recursive:true});console.log(root)
 const log={node:process.version,port:28131,checks:[],screens:[]}
 const errors=[]
 const open=async(...args)=>{const p=await page(...args);p.on('pageerror',e=>errors.push(e.message));return p}
 const ok=x=>{log.checks.push(x);console.log(x)}
 const shot=async(p,name)=>{
  await pause(100)
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+name)
  await p.screenshot({path:path.join(root,name+'.png'),fullPage:true,mask:[p.locator('#code'),p.locator('input[type=password]'),p.locator('#address'),p.locator('#inviteCode')]})
  log.screens.push(name)
 }
 const pass=require('node:crypto').randomBytes(12).toString('hex')
 const reg=async(p,name,role)=>{
  await click(p,role==='client'?'deskStart':'auth')
  if(role==='advisor'){
   await fill(p,'name','1');await fill(p,'password','xx');await click(p,'register')
   await wait(p,'nameIssue');await wait(p,'passwordIssue')
   assert.equal(await p.evaluate(()=>document.activeElement.id),'name')
   await shot(p,'01-注册纠错')
  }
  await fill(p,'name',name);await fill(p,'password',pass);await click(p,'register')
  await wait(p,'logout')
 }
 const send=async(p,t,k)=>{
  await fill(p,'answer',t);await p.locator('#answer').press('Control+Enter')
  await p.getByText('已记录 '+k+' 问',{exact:true}).waitFor()
 }
 const invalid=async(p,t)=>{
  await fill(p,'answer',t);await click(p,'send');await wait(p,'answerIssue')
  assert.equal(await p.inputValue('#answer'),t)
 }
 const a=await open(1280,'light'),b=await open(320,'dark'),c=await open(390,'light')
 await reg(a,'顾问甲','advisor');await reg(b,'企业甲','client');await reg(c,'企业乙','client')
 await shot(a,'02-桌面首次使用')
 ok('首用空记录、账号与密码同时提示、首错焦点、三独立账号注册')
 const address=await b.innerText('#code')
 await click(a,'start');await send(a,'辰光制造工厂',1);await send(a,'报修后交班遗漏',2)
 await click(a,'inviteOpen');await fill(a,'inviteCode','BAD');await click(a,'resolve');await wait(a,'inviteCodeIssue')
 await fill(a,'inviteCode',address);await click(a,'resolve');await click(a,'invite');await wait(a,'renewInvite')
 const sid=(await api(a,'list'))[0].sid
 const ticket=(await api(b,'relays'))[0].ticket
 assert((await api(c,'join',{ticket})).error)
 const sql=q=>{const conn=new DatabaseSync(db);try{return conn.prepare(q).all()}finally{conn.close()}}
 sql("update relays set expires=0")
 assert((await api(b,'join',{ticket})).error)
 await click(a,'renewInvite');await a.getByText(/邀请已发给/).waitFor()
 await b.reload();await click(b,'join0');await wait(b,'answer')
 assert((await api(b,'join',{ticket})).error)
 const current=(await api(b,'relays'))[0].ticket
 assert((await api(b,'relayAnswer',{ticket:current,i:1,answer:'改写',revision:2})).error)
 await invalid(b,'每天-4笔');await shot(b,'03-接力工作量纠错320深色')
 await send(b,'每天 12 笔',3);await send(b,'纸质台账',4)
 await b.reload();await click(b,'join0');await wait(b,'answer')
 await send(b,'班长已授权双录',5);await send(b,'值班班长',6);await send(b,'仅内网',7)
 await invalid(b,'-2天');await send(b,'9',8);await invalid(b,'-500元')
 await send(b,'1.1万',9);await send(b,'先试一台设备',10)
 await click(b,'handback');await b.getByText('已交回顾问',{exact:true}).waitFor()
 assert((await api(b,'relayGet',{ticket:current})).error)
 ok('失效重邀、过期与跨企业拒绝、接力重进、工作量工期预算改正、交回锁定')
 await a.reload();await click(a,'s0');await wait(a,'pick1')
 assert.match(await a.innerText('#choices'),/11000/)
 await fill(a,'rate','0');await click(a,'make');await wait(a,'rateIssue')
 await fill(a,'rate','1200');await click(a,'pick1');await shot(a,'04-三项比较')
 await click(a,'make');await wait(a,'down')
 const content=await a.getAttribute('iframe','srcdoc')
 assert.match(content,/首选报修受理助手/);assert.match(content,/11000/);assert.match(content,/9 个工作日/)
 const dl=a.waitForEvent('download');await click(a,'down');assert.equal(fs.readFileSync(await (await dl).path(),'utf8'),content)
 assert((await api(c,'download',{sid,v:1})).error)
 await click(a,'handoff');await fill(a,'address',address);await click(a,'lookup');await click(a,'share')
 await wait(a,'pilotPanel');await click(b,'case0');await wait(b,'option0')
 await click(b,'option0');assert(await b.isDisabled('#sheet'));await fill(b,'noteText','优先解决跨班遗漏')
 await click(b,'accept');await wait(b,'confirmed');await click(b,'finish');await wait(b,'confirmedIssue');await wait(b,'noteTextIssue')
 await b.check('#confirmed');await fill(b,'noteText','仅核对脱敏的交接单');await click(b,'finish')
 await b.locator('#pilotPanel[data-seq="3"]').waitFor();await a.locator('#pilotPanel[data-seq="3"]').waitFor()
 const pid=await a.getAttribute('#pilotPanel','data-id')
 assert((await api(c,'sheet',{pid})).error);assert((await api(c,'act',{pid,seq:3,action:'reply',note:'其他'})).error)
 assert.match((await api(b,'sheet',{pid})).html,/辰光制造工厂 · 交班核对助手/)
 await shot(b,'05-企业进度320深色')
 ok('改选三方案，顾问预览等于下载，企业改选后行动单一致，另一端收到进度，跨企业操作和下载被拒')
 await start();await a.reload();await click(a,'s0');await click(a,'v1');await wait(a,'down');assert.equal(await a.getAttribute('iframe','srcdoc'),content)
 await click(a,'back');await click(a,'edit9');await fill(a,'answer','先试两台设备')
 sql("update logins set expires=0 where uid=(select uid from people where role='advisor')")
 await click(a,'send');await wait(a,'renewPassword');await fill(a,'renewPassword',pass);await click(a,'renewSubmit')
 await a.locator('#renew').waitFor({state:'detached'});assert.equal(await a.inputValue('#answer'),'先试两台设备')
 await click(a,'send');await wait(a,'pick1')
 ok('服务重启后 V1 原样恢复，登录过期保留输入并重新验证、保存')
 await click(a,'logout');await wait(a,'auth');await click(a,'auth');await fill(a,'name','顾问甲');await fill(a,'password',pass);await click(a,'login');await wait(a,'s0')
 log.database={interviews:sql('select revision from sessions'),pilots:sql('select phase,step,seq from pilots'),events:sql('select kind from events order by seq')}
 for(const [width,color] of [[320,'light'],[320,'dark'],[390,'light'],[390,'dark'],[1280,'light'],[1280,'dark']]){
  const p=await open(width,color)
  await click(p,'start');await send(p,'晴川设计工作室',1);await send(p,'改稿版本混乱',2)
  assert((await api(p,'get',{sid})).error)
  if(width===320&&color==='light'){
   await fill(p,'answer','每周12项');await p.context().setOffline(true);await click(p,'send')
   await p.getByText(/连接中断/).waitFor();assert.equal(await p.inputValue('#answer'),'每周12项')
   await p.context().setOffline(false);await click(p,'send');await p.getByText('已记录 3 问',{exact:true}).waitFor()
  }
  await shot(p,width+'-'+color+'-访谈')
  await click(p,'pick1');await click(p,'make');await wait(p,'down')
  const frame=p.frames()[1];await frame.locator('h1').waitFor()
  assert(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await shot(p,width+'-'+color+'-报告');await p.close()
 }
 ok('登录重进、匿名跨会话拒绝、断网保留重试、320/390/1280 浅深两色访谈至报告，无横向溢出')
 assert.deepEqual(errors,[])
 fs.writeFileSync(path.join(root,'结果.json'),JSON.stringify(log,null,2))
})
