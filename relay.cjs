'use strict'
const rules=require('./validation.js')
module.exports=({db,run,one,all,id,check})=>{
 db.exec(`CREATE TABLE IF NOT EXISTS relays(
   sid TEXT PRIMARY KEY REFERENCES sessions, client TEXT REFERENCES people,
   ticket TEXT UNIQUE, state TEXT NOT NULL, expires INTEGER, changed INTEGER, by_client INTEGER DEFAULT 0);
 CREATE INDEX IF NOT EXISTS relay_recipient ON relays(client);`)
 const status=r=>r&&['pending','editing'].includes(r.state)&&r.expires<=Date.now()?'expired':r?.state
 const row=sid=>one('select r.*,p.name from relays r join people p on p.uid=r.client where sid=?',sid)
 const get=sid=>{
  const r=row(sid)
  if(r)return {ticket:r.ticket,peer:r.name,state:status(r),expires:r.expires,changed:r.changed}
 }
 function process(b,me){
  const user=me.uid,advisor=me.role==='advisor',now=Date.now()
  if(b.op==='relays'){
   const query=`select r.*,s.owner,s.answers,s.revision,a.name as advisorName,c.name as clientName
   from relays r join sessions s using(sid) join people a on a.uid=s.owner join people c on c.uid=r.client
   where ${advisor?'s.owner=?':"r.client=? and r.state<>'revoked'"} order by r.changed desc`
   return {response:all(query,user).map(r=>({ticket:r.ticket,state:status(r),expires:r.expires,revision:r.revision,
    peer:advisor?r.clientName:r.advisorName,sid:advisor?r.sid:undefined,
    label:advisor||status(r)==='editing'?JSON.parse(r.answers)[0]:undefined,
    unread:advisor?!!r.by_client:status(r)==='pending'}))}
  }
  if(b.op==='invite'||b.op==='cancelInvite'){
   check(advisor,'仅顾问可管理接力邀请')
   const s=one('select * from sessions where owner=? and sid=?',user,b.sid)
   check(s&&s.revision===b.revision,'访谈已变化，请同步后重试')
   check(JSON.parse(s.answers).length>=2,'先记录主营业务和难点')
   const old=row(s.sid)
   if(b.op==='cancelInvite'){
    check(old&&old.ticket===b.ticket,'邀请已更新，请同步后重试')
    run("update relays set state='revoked',changed=?,by_client=0 where sid=?",now,s.sid)
   }else{
    let client
    if(b.renew){
     check(old&&old.ticket===b.ticket,'请从当前访谈重新邀请')
     client={uid:old.client,name:old.name}
    }else{
     check(!rules.address(b.address),rules.address(b.address),'address')
     client=one("select uid,name from people where role='client' and address=?",b.address.trim().toUpperCase())
     check(client&&client.name===b.recipient,'未找到该企业，请重新核对接收码和账号。','address')
    }
    check(!old||old.client===client.uid,'访谈已绑定其他企业，请新建访谈。','address')
    check(!one('select 1 from pilots where sid=? and client<>?',s.sid,client.uid),'该访谈的报告已交给其他企业，请新建访谈。','address')
    run(`insert into relays(sid,client,ticket,state,expires,changed) values(?,?,?,'pending',?,?)
     on conflict(sid) do update set ticket=excluded.ticket,state='pending',expires=excluded.expires,changed=excluded.changed,by_client=0`,
     s.sid,client.uid,id(),now+86400000,now)
   }
   return {response:get(s.sid)}
  }
  check(!advisor,'仅被邀请的企业可填写')
  const r=one('select * from relays where client=? and ticket=?',user,b.ticket||'')
  check(r&&r.state!=='revoked','邀请不可用或已撤回，请联系顾问重新邀请。')
  check(status(r)!=='expired','邀请已过期，请让顾问重新邀请。已提交答复仍保留。')
  if(b.op==='join'){
   check(['pending','editing'].includes(r.state),'本次接力已结束，请让顾问重新邀请。')
   run("update relays set state='editing',changed=?,by_client=1 where sid=?",now,r.sid)
  }else check(r.state==='editing','请先接受有效邀请，或请顾问重新邀请。')
  if(b.op==='handback'){
   const current=one('select revision from sessions where sid=?',r.sid)
   check(current.revision===b.revision,'内容已变化，请同步后再交回。')
   run("update relays set state='returned',changed=?,by_client=1 where sid=?",now,r.sid)
   return {response:{ok:true}}
  }
  if(b.op==='relayAnswer'){
   check(Number.isInteger(b.i)&&b.i>=2&&b.i<10,'企业只能补充第 3 至 10 问。')
   run('update relays set changed=?,by_client=1 where sid=?',now,r.sid)
  }
  return {relay:true,sid:r.sid,ticket:r.ticket}
 }
 return {process,get}
}
