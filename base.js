'use strict'
const $=id=>document.getElementById(id), main=$('main'), nav=$('nav')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const info=(text='')=>{$('msg').textContent=text}
const api=async(op,body={})=>{
 let res
 try{res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,op,identity:window.currentAccount}),signal:AbortSignal.timeout(12000)})}
 catch{throw Error('连接中断，请检查本地服务。恢复后可重试。')}
 let json
 try{json=await res.json()}catch{throw Error('服务响应不完整，请检查本机版本后重试。')}
 if(!res.ok){
  if(json.reauth&&window.currentAccount)renewSession()
  throw Object.assign(Error(json.error),{fields:json.fields})
 }
 return json
}
const bind=(id,fn)=>{$(id).onclick=async e=>{
 const el=e.currentTarget
 el.disabled=true
 try{info();await fn(e)}catch(e){displayError(e)}finally{el.disabled=false}
}}
const download=(data,type,name)=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
window.addEventListener('unhandledrejection',e=>info(e.reason.message||'操作失败，请重试'))

function field(id,message){
 const input=$(id)
 if(!input)return
 let node=$(id+'Issue')
 if(!message){node?.remove();input.removeAttribute('aria-invalid');input.removeAttribute('aria-errormessage');return}
 if(!node){
  node=document.createElement('small');node.className='error';node.id=id+'Issue';node.role='alert'
  ;(input.type==='checkbox'?input.closest('label'):input).after(node)
 }
 node.textContent=message
 input.setAttribute('aria-invalid','true');input.setAttribute('aria-errormessage',node.id)
}
function displayError(e){
 if(!e.fields||!Object.keys(e.fields).some(id=>$(id))){info(e.message);return}
 for(const [id,message] of Object.entries(e.fields))field(id,message)
 const first=$(Object.keys(e.fields).find(id=>$(id)))
 first?.focus({preventScroll:true});first?.scrollIntoView({block:'center'})
}
function requireValid(fields){
 const errors=Object.fromEntries(Object.entries(fields).filter(([,v])=>!!v))
 if(Object.keys(errors).length)throw Object.assign(Error('请修正标出的内容。'),{fields:errors})
}
function watchField(id,validate){
 const node=$(id)
 if(!node)return
 node.addEventListener('input',()=>{
  info()
  if(node.hasAttribute('aria-invalid'))field(id,validate()||'')
 })
}
function renewSession(){
 if($('renew'))return
 const dialog=document.createElement('dialog')
 dialog.id='renew'
 dialog.innerHTML='<h2>登录已过期</h2><p>重新验证 '+esc(window.currentAccount)+' 的身份，继续当前操作。</p><label>密码<input type="password" id="renewPassword" autocomplete="current-password"></label><div class="row"><button id="renewSubmit">重新登录</button><button id="renewClose" class="soft">稍后处理</button></div>'
 document.body.append(dialog)
 dialog.onclose=()=>dialog.remove()
 bind('renewClose',()=>dialog.close())
 watchField('renewPassword',()=>'')
 bind('renewSubmit',async()=>{
  try{
   await api('login',{name:window.currentAccount,password:$('renewPassword').value})
   dialog.close();info('已重新登录。当前文字已保留，请重新提交。')
  }catch(e){$('renewPassword').value='';field('renewPassword',e.message);$('renewPassword').focus()}
 })
 $('renewPassword').onkeydown=e=>{if(e.key==='Enter')$('renewSubmit').click()}
 dialog.showModal()
}
