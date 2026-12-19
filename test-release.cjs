'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawn,spawnSync}=require('node:child_process')
const files=['index.html','app.js','base.js','desk.js','relay.js','validation.js','style.css','launch.cjs','server.cjs','business.cjs','storage.cjs','pilot.cjs','relay.cjs','启动.cmd']
fs.mkdirSync('tmp',{recursive:true})
const cwd=fs.mkdtempSync(path.resolve('tmp','independent-'))
for(const f of files)fs.copyFileSync(f,path.join(cwd,f))
const env={...process.env,PORT:'28131',SAIG31_PORT:'28131',SAIG_HEADLESS:'1',DATA_DIR:path.join(cwd,'store'),BIND:'127.0.0.1'}
delete env.DB;delete env.NODE_PATH
const service=spawn(process.execPath,['launch.cjs'],{cwd,env,windowsHide:true})
service.stderr.on('data',b=>console.error(b.toString()))
;(async()=>{
 try{
  await new Promise((resolve,reject)=>{service.stdout.on('data',x=>{if(String(x).includes('READY'))resolve()});service.on('exit',()=>reject(Error('未能监听独立端口')))})
  const base='http://127.0.0.1:28131/'
  for(const f of ['',...files.filter(f=>/\.(css|js)$/.test(f))]){
   const r=await fetch(base+f);assert(r.ok)
   assert(!/8611|统一入口|演示|演练|SAIG:collaboration|虚构昵称/.test(await r.text()),f)
  }
  const api=async body=>{const response=await fetch(base+'api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return response.json()}
  assert.deepEqual(await api({op:'list'}),[])
  const r=await api({op:'register',name:'1',password:'xx',role:'unknown'})
  assert.equal(Object.keys(r.fields).length,3)
  assert(fs.existsSync(path.join(env.DATA_DIR,'data.sqlite')))
  const entries=[]
  for(const f of files.filter(f=>f.endsWith('.cmd'))){
   const check=spawnSync('cmd.exe',['/d','/c',f],{cwd,env,windowsHide:true,timeout:8000,encoding:'utf8'})
   assert.match(check.stdout,/Already running.*28131/);entries.push(f)
  }
  fs.mkdirSync('09-验收',{recursive:true})
  const out=path.join('09-验收','独立启动-'+Date.now()+'.json')
  fs.writeFileSync(out,JSON.stringify({files,entries,node:process.version,port:28131,checks:'独立目录无 node_modules 和 NODE_PATH，静态资源可读，空访谈簿，注册三错，DATA_DIR 自动建库，本机 cmd 识别服务。'},null,2));console.log(out)
 }finally{if(service.exitCode===null)service.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
