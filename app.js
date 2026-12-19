let s,i,busy=false,selection=0
const hints=['例如「主营外卖和堂食」','例如「晚餐高峰漏单，店员要逐笔核对」','例如「每天 80 笔」','例如「手写纸单和表格」','例如「经理可导出脱敏表格」','例如「由值班店长确认」','例如「只能在店内电脑处理」','例如「8 个工作日」','例如「试点预算 3 万元以内」','例如「试点先不接收银系统」']
const dirty=()=>$('pilotPanel')?.dataset.draft==='1'||!!$('noteText')?.value||!!$('answer')&&$('answer').value!==(s.answers[i]||'')
const leave=()=>!dirty()||confirm('还有未提交的内容，离开会丢失这段文字。确定离开吗？')
const resetFocus=id=>{if($(id))$(id).focus({preventScroll:true});window.scrollTo(0,0)}
window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=''}})
async function work(message,job){
 if(busy)return
 busy=true
 main.setAttribute('aria-busy','true')
 const current=[...document.querySelectorAll('button:not(:disabled),textarea,input,select')]
 current.forEach(x=>x.disabled=true)
 const notice=setTimeout(()=>info(message),300)
 try{await job();info()}finally{
  clearTimeout(notice);main.removeAttribute('aria-busy');current.forEach(x=>x.disabled=false);busy=false
 }
}
async function startVisit(){
 if(leave())await work('正在建立访谈…',async()=>{s=await api('create');selection=0;draw()})
}
async function visit(sid){
 s=await api('get',{sid})
 selection=s.reports.find(r=>r.revision===s.revision&&r.choice>=0)?.choice??0
 draw()
}
async function list(){
 await work('正在读取访谈簿…',async()=>{
 const a=await api('list')
 main.innerHTML=`<div class="grid"><div class="cover hero"><div><span class="tag">${identity.role==='guest'?'匿名访谈 · 本浏览器私有':'访谈顾问 · 工作台'}</span>
 <h1>企业 AI 快速诊断</h1><p>从最费时的环节问起，选出本周先试的方案。</p>
 <div class="row"><button class="hot" id="start">开始访谈　→</button><button id="deskStart" class="glass">${identity.role==='guest'?'企业主入口':'查看试点动态'}</button></div></div>
 <div class="route"><b>01　访谈定位</b><small>最多十问，前两问后即可出报告</small><b>02　比较三项</b><small>按输入、风险、工期和价格取舍</small><b>03　首周试点</b><small>离线带走，或邀请企业负责人跟进</small></div></div>
 <div class="row between"><h2>访谈簿　<small class="inline">${a.length} 份</small></h2><small>仅填写脱敏业务信息 · 已提交内容自动保存</small></div>
 <div class="cards">${a.map((v,k)=>`<section><div class="row between"><small>${new Date(v.started).toLocaleDateString()}</small><span class="tag">${v.n} / 10 问</span></div><h2>${esc(v.label)}</h2><p>${esc(v.pain||'待确定业务难点')}</p><button class="soft" id="s${k}">${v.version?'查阅 V'+v.version+' 或继续访谈':'继续访谈'} →</button></section>`).join('')||'<section class="empty"><h3>还没有访谈</h3><p>开始后可随时回来纠正答复、查看旧版和重新下载。</p></section>'}</div></div>`
 bind('start',startVisit)
 bind('deskStart',()=>identity.role==='guest'?loginView('client'):inbox())
 a.forEach((v,k)=>bind('s'+k,()=>work('正在打开…',()=>visit(v.sid))))
 resetFocus('main')
 })
}
function elapsed(){
 if(!$('time'))return
 const seconds=Math.max(0,Math.floor((Date.now()-s.started)/1000))
 $('time').textContent=Math.floor(seconds/60)+' 分 '+seconds%60+' 秒 · '+(seconds>=1200?'已过 20 分钟':seconds>=900?'建议先出报告':'目标 20 分钟')
}
setInterval(elapsed,1000)
function comparisons(){
 const o=s.options
 if(!o||!$('choices'))return
 const rate=Number($('rate').value),valid=Number.isInteger(rate)&&rate>0&&rate<100000
 const test=(lo,hi,cap)=>cap==null?'待核实':lo>cap?'低估值已超限':hi>cap?'高估值超限':'区间内'
 $('choices').innerHTML='<h3>企业负责人 · 选择先试的一项</h3><small>点击改选。单人串行，1 人日对应 1 工作日。</small>'+
 o.jobs.map((j,k)=>'<button id="pick'+k+'" class="pick" aria-pressed="'+(selection===k)+'"><b>'+(selection===k?'✓ 首选　':'备选　')+j.name+'</b><span>'+j.low+'–'+j.high+' 人日　'+(valid?'¥'+j.low*rate+' 至 ¥'+j.high*rate:'待填费率')+'</span><small>'+j.input+' → '+j.output+'</small><small>验收 · '+esc(j.owner)+'　/　'+j.extra+'</small><small>风险 · '+j.risk+'</small><small>预算 '+(valid?test(j.low*rate,j.high*rate,o.budget):'待核实')+'　·　工期 '+test(j.low,j.high,o.limit)+'</small></button>').join('')+
 '<div class="note"><b>'+o.jobs[selection].basis+'</b><p>'+o.jobs[selection].test+'</p><small>整理 / 开发 / 联调验收　'+o.jobs[selection].days.map(x=>x.join('–')).join(' / ')+' 人日</small><small>工期上限 '+(o.limit===null?'待核实':o.limit+' 工作日')+'　·　预算上限 '+(o.budget===null?'待核实':'¥'+o.budget)+'</small></div>'
 o.jobs.forEach((j,k)=>{$('pick'+k).onclick=()=>{if(busy)return;selection=k;comparisons();$('takeaway').querySelector('h2').textContent=j.name;$('takeaway').querySelector('p').textContent=j.basis;$('pick'+k).focus({preventScroll:true})}})
}
function draw(index=s.answers.length,rate=s.reports[0]?.rate??1200,note=''){
 i=index
 const n=s.answers.length,editing=i<n,ok=n>=2
 const resume=s.reports[0]
 const gaps=validation.missing(s.answers),many=10-gaps.length
 const reasons=['判断业务类型，选择适合的流程。','定位具体瓶颈，决定优先比较哪一项。','确认处理频次，安排首批样本。','区分电子与纸本，判断是否需要双录。','授权决定能否取数，未确认前不接入。','指定谁对产物负责，避免自动执行。','判断资料是否必须留在本机或内网。','用可用工作日核对三个方案的排期。','比较费用上下界，提前识别预算风险。','限定首批范围，写入首周行动清单。']
 const followUp=s.questions[i]
 main.innerHTML=`<div class="split ${i===10?'complete':''}"><div class="grid">${syncPanel()}<div class="cover"><div class="row between"><span class="tag">${editing?'修改第 '+(i+1)+' 问':i===10?'已问完 10 项':'访谈 '+(i+1)+' / 10'}</span><span id="time"></span></div>
 <div class="meter" aria-hidden="true">${Array.from({length:10},(_,k)=>'<span class="'+(k===i?'here':k<n?s.answers[k]?'done':'later':'')+'"></span>').join('')}</div>
 <h1 tabindex="-1" id="question">${esc(followUp||(s.ticket?'核对答复，交回顾问':'比较三项，选出第一步'))}</h1>
 ${i<10?`<small class="why">${validation.labels[i]}　·　${reasons[i]}</small>`:""}
 ${note?`<p role="status" class="update">${esc(note)}</p>`:''}
 ${i<10?`<label>企业答复 · ${i<2?'必填':'可选'}<textarea id="answer" aria-describedby="hint" rows="3" maxlength="180" placeholder="${esc(i===1?s.questions[1].split('，')[1]+'…':i===3&&s.options?s.options.jobs[0].input+'，现存于…':hints[i])}">${esc(s.answers[i])}</textarea></label>
 <small id="hint">Ctrl + Enter 记录。请勿填写个人信息或收益承诺。</small>
 <div class="row"><button class="hot" id="send">${editing?'更新答复':'记录答复 →'}</button>${i>=2?'<button id="skip" class="soft">暂不确定</button>':''}${editing?'<button class="soft" id="resume">返回当前进度</button>':''}</div>`:'<p>'+(s.ticket?'可点待核实项继续补充，也可交回顾问。':'核实费率后生成报告。更正或重算会保留旧版。')+'</p>'}</div>
 ${s.ticket?'<section><b>企业接力 · 仅填写第 3–10 问</b><p>每次记录后顾问可查看。交回后结束编辑。</p><button id="handback">交回顾问</button></section>':''}
 ${!s.ticket&&advisor()&&ok?'<section id="relayBox"></section>':''}
 ${s.ticket?'':`
 <section><div class="row between"><h2>试点测算</h2><span class="tag">${many} 项已答 / ${10-many} 项待核实</span></div>
 <label>自拟费率（元 / 人日）<input id="rate" type="number" min="1" max="99999" step="1" value="${esc(rate)}"></label>
 <small id="basis">${ok?'只使用已记录的答复。现在可以先生成报告，未问事项将标为待核实。':'先记录前两问，便可提前出报告。'} 费用按自拟人日测算，需另行复核。</small>
 <div id="choices"></div>
 <button id="make" aria-describedby="basis" ${ok?'':'disabled'}>生成诊断报告 →</button>
 ${resume?`<div class="line"><h3>历史报告</h3><small>打开已生成版本，核对内容或重新下载。</small><div class="row">${s.reports.map(r=>`<button class="soft" id="v${r.v}">V${r.v} · ${r.title?r.title+' · ':''}¥${r.rate} / 人日 · ${r.revision===s.revision?'当前答复':'旧答复'}</button>`).join('')}</div></div>`:''}</section>`}</div>
 <section><div id="gaps"><div class="row between"><b>待核实 · ${gaps.length} 项</b><small>已填 ${many} / 10</small></div>${gaps.map(k=>'<button id="gap'+k+'" class="soft" '+(k>n||s.ticket&&k<2?'disabled':'')+'>Q'+(k+1)+' '+validation.labels[k]+'</button>').join('')||'<p>已全部填写，请复核。</p>'}</div>${s.options?'<div class="takeaway" id="takeaway"><small>当前方向　/　'+s.options.key+'</small><h2>'+s.options.jobs[selection].name+'</h2><p>'+s.options.jobs[selection].basis+'</p><small>'+s.options.source+'</small><small>'+s.options.mode+'</small></div>':''}<div class="eyebrow">企业核对　/　访谈依据</div><h2>已记录 ${n} 问</h2>
 ${s.answers.map((a,k)=>`<div class="line"><small>Q${k+1}　${esc(s.questions[k])}</small><div class="row between"><p>${esc(a||'待核实')}</p><button ${s.ticket&&k<2?'disabled':''} class="soft" id="edit${k}" aria-label="纠正第 ${k+1} 问">纠正</button></div></div>`).join('')||'<p>先记录主营业务和最费时的环节。后续可跳过不确定的项目，或逐问纠正。</p>'}</section></div>`
 wireRelay()
 gaps.forEach(k=>bind('gap'+k,()=>leave()&&draw(k,$('rate')?.value)))
 if($('rate')){
  comparisons();$('rate').oninput=comparisons
  watchField('rate',()=>validation.rate($('rate').value))
 }
 elapsed();resetFocus('question')
 const submit=async answer=>{
  requireValid({answer:validation.answer(i,answer)})
  const rate=$('rate')?.value
  await work('正在保存本问…',async()=>{
   s=await api(s.ticket?'relayAnswer':'answer',{sid:s.sid,ticket:s.ticket,i,answer,revision:s.revision})
   if(i<2)selection=0
   const remind=editing&&[0,1,3].includes(i)?' 请同时复核后续回答。':''
   draw(s.answers.length,rate,'第 '+(i+1)+' 问'+(answer.trim()?'已记录。':'标为待核实。')+remind)
  })
 }
 if(i<10){
  watchField('answer',()=>validation.answer(i,$('answer').value))
  bind('send',()=>submit($('answer').value))
  $('answer').onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing){e.preventDefault();$('send').click()}}
 }
 if($('skip'))bind('skip',()=>{if(!$('answer').value||confirm('这会把此题的现有内容替换为“待核实”。确定继续吗？'))return submit('')})
 if($('resume'))bind('resume',()=>leave()&&draw(n,$('rate')?.value))
 if($('make'))bind('make',()=>show('report'))
 s.answers.forEach((a,k)=>bind('edit'+k,()=>leave()&&draw(k,$('rate')?.value)))
 s.reports.forEach(r=>bind('v'+r.v,()=>show('open',r.v)))
}
async function show(op,v){
 const rate=Number($('rate').value)
 requireValid({answer:dirty()?(validation.answer(i,$('answer').value)||'这段答复还没有记录。请先记录后再查看报告。'):'',rate:op==='report'?validation.rate($('rate').value):''})
 await work('正在准备三项建议…',async()=>{
 let r=await api(op,{sid:s.sid,revision:s.revision,rate,v,choice:selection})
 const old=op==='open'&&r.revision!==s.revision
 main.innerHTML=`<div class="grid"><section><div class="row between"><button class="soft" id="back">← 返回访谈</button><div><b>诊断报告 V${r.v}</b><small>${old?'历史答复快照':'访谈答复快照'} · ¥${r.rate} / 人日</small></div><button id="down">下载 HTML 报告</button></div>
 <p id="downloadStatus" role="status">请企业负责人核对试点、工期和费用。下载文件包含访谈原文，交接前请核查资料授权。</p><div id="sharePanel"></div></section>
 <iframe title="诊断报告" sandbox="allow-same-origin" style="border:0;border-radius:1rem;width:100%;height:78vh;background:white"></iframe></div>`
 offerShare(r,old);document.querySelector('iframe').srcdoc=r.html;resetFocus('main')
 bind('back',()=>work('正在读取访谈…',async()=>{s=await api('get',{sid:s.sid});draw(s.answers.length,rate||r.rate)}))
 bind('down',async()=>{
  const f=await api('download',{sid:s.sid,v:r.v})
  download(f.html,'text/html;charset=utf-8','诊断报告-'+s.sid.slice(0,6)+'-V'+f.v+'.html')
  $('downloadStatus').textContent='已请求下载 V'+f.v+'，请在浏览器下载列表中打开 HTML 文件，可离线阅读或打印。'
 })
 })
}
boot().catch(e=>{info(e.message);main.innerHTML='<button id="retry">重新连接</button>';bind('retry',()=>location.reload())})
