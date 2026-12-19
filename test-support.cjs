'use strict'
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite'),{spawn}=require('node:child_process')
const url='http://127.0.0.1:28131/'
const click=(p,id)=>p.locator('#'+id).click(),fill=(p,id,t)=>p.locator('#'+id).fill(t)
const api=(p,op,data={})=>p.evaluate(async body=>(await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).json(),{op,...data})
const wait=(p,id)=>p.waitForSelector('#'+id)
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function run(fn){
 fs.mkdirSync('tmp',{recursive:true})
 const dir=fs.mkdtempSync(path.resolve('tmp','r3-')),db=path.join(dir,'data.sqlite')
 let server,browser
 const stop=async()=>{if(server&&server.exitCode===null&&!server.killed)await new Promise(resolve=>{server.once('exit',resolve);server.kill()})}
 const start=async()=>{
  await stop()
  await new Promise((resolve,reject)=>{
   server=spawn(process.execPath,['launch.cjs'],{windowsHide:true,env:{...process.env,DB:db,PORT:'28131',SAIG_HEADLESS:'1',BIND:'127.0.0.1'}})
   server.stderr.on('data',x=>console.error(String(x)));server.stdout.on('data',x=>{if(String(x).includes('READY'))resolve()})
   server.once('exit',()=>reject(Error('测试服务未启动，请检查 28131')))
  })
 }
 try{
  await start()
  browser=await chromium.launch({channel:'msedge',headless:true})
  const page=async(width=1280,colorScheme='light')=>{
   const p=await browser.newPage({viewport:{width,height:width>500?720:844},colorScheme})
   p.setDefaultTimeout(6000)
   p.on('pageerror',e=>console.error(e.message))
   await p.goto(url);await wait(p,'start');return p
  }
  await fn({page,browser,dir,db,start,DatabaseSync,click,fill,api,wait,pause,url,assert,fs,path})
 }finally{
  if(browser)await browser.close()
  await stop()
  if(fs.existsSync(db))fs.unlinkSync(db)
  if(!fs.readdirSync(dir).length)fs.rmdirSync(dir)
 }
}
module.exports=fn=>run(fn).catch(e=>{console.error(e);process.exitCode=1})
