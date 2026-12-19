'use strict'
const http=require('node:http'),fs=require('node:fs'),crypto=require('node:crypto')
const id=()=>crypto.randomBytes(18).toString('hex'),check=(ok,msg='请检查输入内容',field)=>{if(!ok)throw Object.assign(Error(msg),{public:true,fields:field?{[field]:msg}:undefined})}
const {db,one,all,run}=require('./storage.cjs')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const host=process.env.BIND||'127.0.0.1',port=Number(process.env.PORT||8631)
const api=require('./business.cjs')({id,db,one,all,run,esc,check,host,port})
const types={'/validation.js':'text/javascript','/relay.js':'text/javascript','/':'text/html','/app.js':'text/javascript','/desk.js':'text/javascript','/base.js':'text/javascript','/style.css':'text/css'}
const server=http.createServer(async(req,res)=>{
 const path=req.url.split('?')[0]
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Diagnosis-Revision','31.4')
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'; object-src 'none'")
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Content-Type-Options','nosniff')
 try {
  if(Object.hasOwn(types,path)&&req.method==='GET'){
   res.setHeader('Content-Type',types[path]+';charset=utf-8')
   return res.end(fs.readFileSync(require('node:path').join(__dirname,path==='/'?'index.html':path.slice(1))))
  }
  check(req.method==='POST'&&path==='/api'&&req.headers['content-type']==='application/json','仅限本站请求')
  if(req.headers.origin)check(new URL(req.headers.origin).host===req.headers.host,'请从本站发起')
  let size=0,chunks=[]
  for await (const c of req){size+=c.length;check(size<=65536,'内容过长');chunks.push(c)}
  let body=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  let user=(req.headers.cookie||'').match(/(?:^|; )saig31=([a-f0-9]{36})(?:;|$)/)?.[1]
  if(!user){user=id();res.setHeader('Set-Cookie','saig31='+user+'; HttpOnly; Path=/; SameSite=Strict; Max-Age=2592000'+(req.headers.origin?.startsWith('https:')?'; Secure':''))}
  db.exec('begin immediate')
  try {
   const token=(req.headers.cookie||'').match(/(?:^|; *)diag31auth=([a-f0-9]{36})(?:;|$)/)?.[1]
   const result=api(body,user,token,value=>res.appendHeader('Set-Cookie','diag31auth='+value+'; HttpOnly; Path=/; SameSite=Strict; Max-Age='+(value?604800:0)+(req.headers.origin?.startsWith('https:')?'; Secure':'')))
   db.exec('commit')
   res.setHeader('Content-Type','application/json;charset=utf-8')
   res.end(JSON.stringify(result))
  }catch(e){db.exec('rollback');throw e}
 }catch(e){res.writeHead(400,{'Content-Type':'application/json;charset=utf-8'});res.end(JSON.stringify({error:e.public?e.message:'服务无法处理本次请求，请检查输入，确认本机服务与数据目录可用后重试。',fields:e.fields,reauth:e.reauth}))}
})
server.listen(port,host,()=>{
 console.log('READY http://127.0.0.1:'+port+'/')
 if(process.argv.includes('--open')&&process.platform==='win32'&&!process.env.SAIG_HEADLESS)
  require('node:child_process').execFile('rundll32.exe',['url.dll,FileProtocolHandler','http://127.0.0.1:'+port+'/'],{windowsHide:true})
})
