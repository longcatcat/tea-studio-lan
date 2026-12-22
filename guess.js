// Private game paper. Only the game channel reads or writes these surfaces.
function guessPaper(canvas,send,ready){
 const backup=document.createElement('canvas'),w=canvas.width,h=canvas.height
 backup.width=w;backup.height=h
 const committed=backup.getContext('2d'),front=canvas.getContext('2d')
 let version=-1,count=0,stroke,frame,seq=0,color='#243e51',erase=false
 const pending=new Map()
 let history=[],playback=0
 function stopReplay(){
  if(playback)cancelAnimationFrame(playback)
  playback=0
  $('gReplay').textContent='回放'
  paint()
 }
 function replay(){
  if(playback)return stopReplay()
  if(!history.length)return
  const begin=performance.now(),duration=Math.max(1500,Math.min(9500,history.length*16))
  let at=0
  $('gReplay').textContent='停止'
  blank(front)
  function animate(t){
   const upto=Math.min(history.length,Math.ceil((t-begin)*history.length/duration))
   while(at<upto)path(front,history[at++])
   if(at===history.length)stopReplay()
   else playback=requestAnimationFrame(animate)
  }
  playback=requestAnimationFrame(animate)
 }
 const brushWidth=rub=>Math.min(64,+$('gSize').value*(rub?2:1))
 const cursor=makeArtCursor(canvas.parentElement,canvas,()=>{
  if(!ready())return null
  const rub=stroke?stroke.color==='#ffffff':erase
  return {kind:rub?'erase':'pen',size:stroke?.width??brushWidth(rub),matrix:{a:canvas.clientWidth/w,b:0}}
 })
 const palette=['#243e51','#8395a1','#e74b5e','#ff8739','#f9c52e','#46ae5c','#008a82','#2780e5','#8653c8','#f780af']
 function blank(c){c.fillStyle='#fff';c.fillRect(0,0,w,h)}
 function path(c,{color,width,pts}){
  c.strokeStyle=c.fillStyle=color
  c.lineCap=c.lineJoin='round';c.lineWidth=width
  if(pts.length===2||pts.length===4&&pts[0]===pts[2]&&pts[1]===pts[3]){
   c.beginPath();c.arc(pts[0],pts[1],width/2,0,Math.PI*2);c.fill()
   return
  }
  c.beginPath();c.moveTo(pts[0],pts[1])
  for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
  c.stroke()
 }
 function paint(){
  front.drawImage(backup,0,0)
  for(const part of pending.values())path(front,part)
  if(stroke?.dirty)path(front,stroke)
 }
 function mode(){
  $('gEraser').setAttribute('aria-pressed',String(erase))
  for(const btn of $('gColors').children)btn.setAttribute('aria-pressed',String(!erase&&btn.dataset.ink===color))
  $('gNib').style.backgroundColor=erase?'#fff':color
  cursor.refresh()
 }
 for(const [i,hex] of palette.entries()){
  const b=el('button','','')
  b.title=['墨黑','浅灰','红色','橙色','黄色','绿色','青色','蓝色','紫色','粉色'][i]
  b.setAttribute('aria-label',b.title);b.dataset.ink=hex;b.style.setProperty('--ink',hex)
  b.onclick=()=>{erase=false;color=hex;mode()}
  $('gColors').append(b)
 }
 $('gEraser').onclick=()=>{erase=!erase;mode()}
 $('gColor').oninput=e=>{erase=false;color=e.target.value;mode()}
 $('gSize').oninput=()=>{
  cursor.refresh()
  $('gSizeVal').value=$('gSize').value
  $('gNib').style.width=Math.min(24,Math.max(4,+$('gSize').value*.65))+'px'
 }
 $('gSize').oninput();mode()
 for(const [name,op] of [['gUndo','undo'],['gRedo','redo'],['gClear','clear']]){
  $(name).onclick=()=>{
   if(!ready()||stroke)return
   if(op!=='clear'||confirm('清空本题画板？清空后无法撤销，原来的合绘会保留。'))send(op)
  }
 }
 function xy(e){
  const r=canvas.getBoundingClientRect()
  return [Math.max(0,Math.min(w,Math.round((e.clientX-r.left)*w/r.width))),
          Math.max(0,Math.min(h,Math.round((e.clientY-r.top)*h/r.height)))]
 }
 function flush(){
  if(frame)cancelAnimationFrame(frame)
  frame=null
  if(!stroke?.dirty)return
  const {start,pts,width,color}=stroke
  const part={start,pts,width,color,seq:++seq}
  if(ready()&&send('ink',part))pending.set(seq,part)
  stroke.start=stroke.dirty=false;stroke.pts=pts.slice(-2)
 }
 function end(){
  if(stroke)flush()
  stroke=null
 }
 function cancel(){
  if(frame)cancelAnimationFrame(frame)
  frame=null;stroke=null;pending.clear();paint()
 }
 canvas.onpointerdown=e=>{
  if(!ready()||stroke||e.button!==0&&e.button!==5)return
  e.preventDefault();canvas.setPointerCapture(e.pointerId)
  const rub=erase||e.button===5||!!(e.buttons&32)
  stroke={pointer:e.pointerId,start:true,dirty:true,color:rub?'#ffffff':color,
   width:brushWidth(rub),pts:xy(e)}
  cursor.refresh()
  path(front,stroke);frame=requestAnimationFrame(flush)
 }
 canvas.onpointermove=e=>{
  if(!stroke||e.pointerId!==stroke.pointer||!ready())return
  const events=e.type==='pointermove'?e.getCoalescedEvents?.():null
  for(const event of events?.length?events:[e]){
   const [x,y]=xy(event),pts=stroke.pts
   if(x===pts.at(-2)&&y===pts.at(-1))continue
   pts.push(x,y);stroke.dirty=true
   path(front,{...stroke,pts:pts.slice(-4)})
   if(pts.length>=512)flush()
  }
  if(!frame&&stroke.dirty)frame=requestAnimationFrame(flush)
 }
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(!stroke||e.pointerId!==stroke.pointer)return
  if(e.type==='pointerup')canvas.onpointermove(e)
  end()
 }
 function sync(paper){
  if(playback)stopReplay()
  if(paper.version!==version)pending.clear()
  if(paper.version!==version||paper.at===0){
   blank(committed);count=0;version=paper.version;history=[]
   if(paper.at===0&&!paper.parts.length)pending.clear()
  }
  if(paper.at!==count){version=-1;return}
  for(const part of paper.parts){
   path(committed,part);pending.delete(part.seq);count++;history.push(part)
  }
  $('gUndo').disabled=$('gClear').disabled=!paper.undo
  $('gRedo').disabled=!paper.redo
  paint()
 }
 function reset(){
  if(playback)stopReplay()
  version=-1;count=0;history=[];blank(committed);cancel();cursor.clear();erase=false;mode()
 }
 function key(e){
  if(!ready()||stroke||e.isComposing||e.target.matches('input,select,textarea'))return
  const k=e.key.toLowerCase()
  if(e.metaKey||e.ctrlKey){
   if(k!=='z'&&k!=='y')return
   e.preventDefault();$(k==='y'||e.shiftKey?'gRedo':'gUndo').click()
  }else if(!e.altKey&&(k==='['||k===']')){
   $('gSize').value=+$('gSize').value+(k==='['?-2:2);$('gSize').oninput()
  }else if(!e.altKey&&(k==='b'||k==='e')){erase=k==='e';mode()}
 }
 canvas.closest('dialog').addEventListener('keydown',key)
 reset()
 return {sync,end,cancel,reset,stopReplay,replay,path,ink:()=>history.length>0,pen(){erase=false;mode();cursor.clear()},cursor:()=>({version,count})}
}

function saveGuessImage(img,name){
 const a=el('a','','')
 a.download='茶绘-'+name+'.png'
 a.href=img.toDataURL('image/png');a.click()
}

function saveGuessStory(pages,path){
 const img=document.createElement('canvas'),c=img.getContext('2d')
 const chain=pages[0].chain
 img.width=1320;img.height=231+pages.length*957
 const text=(s,x,y,size,width,color='#174953',align='left')=>{
  c.font='bold '+size+'px "Microsoft YaHei", sans-serif'
  c.fillStyle=color;c.textAlign=align;c.fillText(s,x,y,width)
 }
 const card=(x,y,w,h,r,fill)=>{
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill()
 }
 c.fillStyle='#e5f6ef';c.fillRect(0,0,img.width,img.height)
 for(let y=15;y<img.height;y+=30)for(let x=15;x<img.width;x+=30)card(x,y,3,3,1.5,'#b9e1d1')
 text('画猜接龙',62,85,52,460)
 text('第 '+chain+' 条   /   '+pages.length+' 棒',1256,78,28,420,'#087568','right')
 text('从「'+pages[0].word+'」到「'+(pages.at(-1).guess||'未作答')+'」',64,138,28,1190,'#40736e')
 for(const [i,entry] of pages.entries()){
  const top=170+i*957
  card(37,top,1246,927,27,'#fff')
  card(64,top+22,135,53,26,'#ffedcf')
  text('第 '+entry.round+' 棒',87,top+58,26,96,'#91521e')
  text(entry.author+' 画「'+entry.word+'」',220,top+60,31,1008)
  c.save();c.translate(60,top+88)
  c.beginPath();c.rect(0,0,1200,750);c.clip()
  for(const part of entry.parts)path(c,part)
  c.restore()
  card(64,top+843,1192,63,17,'#edf7f5')
  text(entry.guess?entry.guesser+' 猜「'+entry.guess+'」':'这一棒没有写下猜词',85,top+885,30,1144,'#087568')
 }
 text('黑骑舞动漫社   /   茶绘',1252,img.height-37,23,620,'#47736d','right')
 saveGuessImage(img,'画猜接龙-第'+chain+'条')
}

function guessUI({root,nav,local,send,story}){
 const launch=el('button','','你画我猜')
 launch.id='teaGuess';launch.disabled=true;launch.setAttribute('aria-haspopup','dialog');nav.append(launch)
 const invite=el('div','guessInvite','<button></button><button aria-label="收起游戏提示">×</button>')
 invite.hidden=true;root.querySelector('.liveWork').append(invite)
 const icon=`<svg viewBox="0 0 44 44" width="36" height="36" aria-hidden="true" fill="none" stroke="#194c50" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">
  <path d="M7 5h29a4 4 0 0 1 4 4v19a4 4 0 0 1-4 4H21L11 40v-8H7a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4Z" fill="#d8f4e9"/>
  <path d="m12 25 2-7L26 6l5 5-12 12Z" fill="#ffc667"/><path d="m14 18 5 5m4-14 5 5m-4 11h8"/></svg>`
 const dialog=el('dialog','guessDialog',`
  <div class="gHeader"><div class="gBrand">${icon}<h2 id="gTitle">你画我猜</h2></div><b id="gPhase"></b>
   <div class="gActions"><button id="gQuit"></button><button id="gBack">回画室</button></div>
  </div>
  <div id="gNotice" role="status" hidden></div>
  ${guessLobbyMarkup}
  <div id="gArena" hidden>
   <div class="gPlay">
    <div class="gTurn"><div><span id="gRole"></span><strong id="gPrompt"></strong></div>
     <b id="gClock" role="timer"></b><div class="gTrack"><i id="gProgress"></i></div></div>
    <div class="gStage"><canvas id="gCanvas" width="1200" height="750" aria-label="你画我猜专用画板"></canvas>
     <div id="gStrips" hidden aria-hidden="true"><i>1</i><i>2</i><i>3</i></div>
     <div id="gPick" hidden><strong id="gPickTitle"></strong><div id="gChoices"></div><div class="gPickLine"><span id="gPickHint"></span><button id="gSwap">换一组</button></div></div>
    </div>
    <div id="gTools" hidden>
     <div class="gPalette"><div id="gColors"></div><input type="color" id="gColor" title="自选颜色" aria-label="自选画笔颜色" value="#087568"></div>
     <div class="gToolsRow"><label><span><i id="gNib"></i></span><input type="range" id="gSize" min="2" max="44" value="9" aria-label="笔刷粗细"><output id="gSizeVal"></output></label>
     <button id="gEraser">橡皮</button><button id="gUndo">撤销</button><button id="gRedo">重做</button><button id="gClear">清空</button></div>
    </div>
    <div class="gReview" hidden id="gReview"><button id="gPrevPage" aria-label="上一幅">‹</button><b id="gPage"></b><button id="gNextPage" aria-label="下一幅">›</button>
     <button id="gReplay">回放</button><button id="gSave">保存 PNG</button></div>
    <div class="gFoot"><span id="gFeedback"></span><button class="gMain" id="gCommit" hidden>交画</button><button id="gPass">跳过</button><button id="gNext">下一题</button><button class="gMain" id="gAgain">再来一局</button></div>
   </div>
   <div class="gTalk">
    <div class="gHeading"><h3 id="gRanking">积分榜</h3><button id="gPoster" hidden>保存整条长图</button><span id="gCount"></span></div><div id="gScores"></div>
    <div id="gFeed" role="log" aria-label="本题猜词记录"></div>
    <div id="gVotes" hidden></div>
    <div id="gPages" hidden></div>
    <form id="gAnswerForm" hidden><input autocomplete="off" id="gAnswer" aria-label="输入猜测的词" placeholder="我猜是…" maxlength="64" required><button class="gMain">猜！</button></form>
    <div id="gReadOnly"></div>
   </div>
  </div>`)
 dialog.id='guessGame';dialog.setAttribute('aria-labelledby','gTitle')
 dialog.classList.toggle('gHost',local)
 root.append(dialog)
 let state=null,want,ends=0,offline=false,silenced=null,notification,composing=false
 const meIn=()=>state?.players.find(p=>p.id===me&&!p.left)
 const name=id=>state?.players.find(p=>p.id===id)?.name||'画友'
 const relay=()=>state?.mode==='relay'
 const comic=()=>state?.mode==='comic'
 const artist=()=>relay()?!!meIn()&&state.phase==='paint':state?.drawer===me
 const active=()=>['paint','caption'].includes(state?.phase)&&!state.paused&&!offline&&!!meIn()
 const mayDraw=()=>active()&&artist()&&dialog.open&&(!relay()||!meIn().ready)
 function notice(text){
  clearTimeout(notification);$('gNotice').hidden=false;$('gNotice').textContent=text
  if(!offline)notification=setTimeout(()=>$('gNotice').hidden=true,3500)
 }
 function emit(op,data={}){
  if(!state||offline||!send({op,stage:state.stage,...data})){notice('连接中断，请检查画室连接');return false}
  return true
 }
 const canvas=$('gCanvas'),paper=guessPaper(canvas,emit,mayDraw)
 const pad=canvas.parentElement
 function fit(){
  const width=Math.max(1,Math.min(pad.clientWidth-12,(pad.clientHeight-12)*1.6))
  canvas.style.width=$('gStrips').style.width=width+'px'
  canvas.style.height=$('gStrips').style.height=width/1.6+'px'
 }
 new ResizeObserver(fit).observe(pad)
 function viewport(){
  if(!dialog.open)return
  const v=window.visualViewport
  dialog.style.setProperty('--gHeight',(v?v.height:innerHeight)+'px')
  dialog.style.setProperty('--gTop',(v?v.offsetTop:0)+'px')
  dialog.classList.toggle('gShort',(v?v.height:innerHeight)<530)
 }
 window.visualViewport?.addEventListener('resize',viewport)
 window.visualViewport?.addEventListener('scroll',viewport)
 window.addEventListener('resize',viewport)
 function updateInvite(){
  if(!state)return
  const {phase,stage,canPlay}=state
  const ongoing=phase!=='idle'&&phase!=='end'
  launch.classList.toggle('hasGame',ongoing)
  invite.hidden=!ongoing||dialog.open||silenced===stage||silenced==='spectator'&&!meIn()
  invite.firstChild.textContent=phase==='lobby'?'你画我猜开桌了 · '+(meIn()?'回到候场区':canPlay?'去加入':'去看看'):
   artist()&&phase!=='reveal'?'轮到你画了 · 回到游戏':'你画我猜 · '+(meIn()?'回到游戏':'观战')
 }
 function show(){
  dialog.showModal();viewport();updateInvite();fit();clock()
  $('gFeed').scrollTop=$('gFeed').scrollHeight
 }
 launch.onclick=invite.firstChild.onclick=show
 invite.lastChild.onclick=()=>{silenced=meIn()?state?.stage:'spectator';invite.hidden=true}
 $('gBack').onclick=()=>dialog.close()
 dialog.onclose=()=>{paper.end();paper.stopReplay();table.hide();updateInvite()}
 $('gInvite').onclick=()=>$('lanShare')?.click()
 $('gQuit').onclick=()=>{
  if(!state)return
  if(local){
   const active=['paint','pick','caption','reveal'].includes(state.phase)
   if(!active||confirm(relay()?'提前结束接龙并查看已完成的部分？':'提前结束本局并结算当前积分？'))emit(active?'stop':'close')
  }else if(state.phase==='lobby'||confirm('退出本局后只能观战，到下一局可以再加入。确定退出？'))emit('leave')
 }
 const table=guessLobby({local,emit,meIn,person})
 $('gSwap').onclick=()=>emit('swap')
 $('gCommit').onclick=()=>{paper.end();emit(relay()?'done':'publish')}
 $('gPass').onclick=()=>{if(confirm('跳过这道题并向大家揭晓答案？'))emit('skip')}
 $('gNext').onclick=()=>emit('next')
 $('gAgain').onclick=()=>emit('open')
 const answer=$('gAnswer')
 answer.oncompositionstart=()=>composing=true
 answer.oncompositionend=()=>composing=false
 answer.onkeydown=e=>{if(e.key==='Enter'&&(composing||e.isComposing||e.keyCode===229))e.stopPropagation()}
 $('gAnswerForm').onsubmit=e=>{
  e.preventDefault()
  if(composing||!active()||artist()||meIn()?.ready||!answer.value.trim())return
  if(emit(relay()?'caption':'guess',{text:answer.value.trim()}))answer.value=''
  answer.focus({preventScroll:true})
 }
 function person(p,rank){
  const box=el('div','gPerson','<i></i><b></b><span></span><strong></strong>')
  const [icon,n,tag,score]=box.children
  icon.textContent=rank&&!relay()?rank:Array.from(p.name)[0]
  n.textContent=p.name+(p.id===me?'（我）':'')
  n.title=p.name
  tag.textContent=p.left?'离开':!rank?'已就位':state.phase==='end'?'':relay()?(p.ready?'已完成':'进行中'):
   p.id===state.drawer?'画手':p.solved?'猜中':p.ready?'已提交':''
  if(rank&&!relay())score.textContent=p.score
  box.classList.toggle('gArtist',!!rank&&p.id===state.drawer&&state.phase!=='end')
  box.classList.toggle('gFirst',!relay()&&rank===1&&!p.left)
  box.classList.toggle('gRight',!!rank&&(p.solved||relay()&&p.ready))
  return box
 }
 function scores(){
  const sorted=[...state.players].sort((a,b)=>Number(a.left)-Number(b.left)||b.score-a.score)
  const scroll=$('gScores').scrollLeft
  let rank=0
  $('gScores').replaceChildren(...sorted.map((p,i)=>{
   if(!i||p.score!==sorted[i-1].score||p.left!==sorted[i-1].left)rank=i+1
   return person(p,rank)
  }))
  $('gScores').scrollLeft=scroll
  $('gRanking').textContent=relay()?(state.phase==='end'?'接龙回顾':'接龙进度'):state.phase==='end'?'本局排名':'积分榜'
  $('gCount').textContent=state.phase==='end'?'得分':state.players.filter(p=>p.solved&&!p.left).length+' 人猜中'
  if(relay()||comic()&&state.phase==='paint')$('gCount').textContent=state.phase==='end'?state.album.length+' 幅':state.players.filter(p=>p.ready&&!p.left).length+' 人完成'
  const log=$('gFeed')
  log.replaceChildren()
  if(relay()&&state.phase!=='end'){
   const flow=el('div','gFlow','<b>本局进度</b>')
   const now=state.phase==='pick'?0:(state.turn-1)*2+(state.phase==='paint'?1:2)
   const steps=['选词']
   for(let i=1;i<=state.total;i++)steps.push('画 '+i,'猜 '+i)
   steps.push('回顾')
   for(const [i,name] of steps.entries()){
    const label=el('span',i===now?'gStep':i<now?'gPast':'',name)
    if(i===now)label.setAttribute('aria-current','step')
    flow.append(label)
   }
   log.append(flow,el('div','gEmpty',meIn()?'每人只看上一棒的画或词。全员交卷或时间到后自动传递。':'接龙中的画暂时保密，结束后可查看全部作品。'))
  }else if(comic()&&state.phase==='paint'&&state.voting){
   const voters=state.players.filter(p=>!p.left&&p.id!==state.drawer)
   const count=voters.filter(p=>p.ready).length
   const tally=el('div','gTally','<b></b><progress></progress><div class="gEmpty">全部选好或时间到后，一起揭晓答案。</div>')
   tally.firstChild.textContent='已交卷 '+count+' / '+voters.length
   const progress=tally.querySelector('progress');progress.max=voters.length;progress.value=count
   log.append(tally)
  }else if(!state.log.length)log.append(el('div','gEmpty',
   state.phase==='pick'?'画手正在选题…':comic()?(state.phase==='paint'?'画手从左到右讲故事，开猜后选择最贴切的标题。':'这题还没有人交卷。'):'大家的猜测会出现在这里'))
  for(const item of state.log){
   const entry=el('div',item.points?'gHit':'gGuess','<b></b>')
   entry.firstChild.textContent=name(item.id)
   const line=item.choice?' 选了「'+item.choice+'」'+(item.points?' +'+item.points:''):
    item.points?' 猜中了！ +'+item.points:' '+item.text
   entry.append(document.createTextNode(line));log.append(entry)
  }
  log.scrollTop=state.log.length?log.scrollHeight:0
  const first=sorted[0]
  return sorted.filter(p=>!p.left&&p.score===first?.score&&p.score>0).map(p=>p.name).join('、')
 }

 function browse(index){
  if(!state?.album?.[index]||state.page===index)return
  paper.stopReplay();want=index
 }
 $('gPrevPage').onclick=()=>browse(state.page-1)
 $('gNextPage').onclick=()=>browse(state.page+1)
 $('gReplay').onclick=paper.replay
 $('gPoster').onclick=async()=>{
  const chain=state?.album?.[state.page]?.chain
  if(!chain)return
  $('gPoster').disabled=true
  try{
   const {pages}=await story(state.stage,chain)
   saveGuessStory(pages,paper.path)
  }catch(err){notice(typeof err==='string'?err:'暂时无法生成长图，请检查连接后重试。')}
  finally{$('gPoster').disabled=false}
 }
 $('gSave').onclick=()=>{
  const page=state.album?.[state.page]
  if(!page)return
  paper.stopReplay()
  const img=document.createElement('canvas'),c=img.getContext('2d')
  img.width=1264;img.height=930
  c.fillStyle='#ebf7f2';c.fillRect(0,0,img.width,img.height)
  c.drawImage(canvas,32,96)
  if(comic()){
   c.fillStyle='#234a53'
   for(const x of [430,830])c.fillRect(x,96,5,750)
  }
  c.fillStyle='#154b4b';c.font='bold 35px "Microsoft YaHei", sans-serif'
  c.fillText(page.word,36,63,920)
  c.font='bold 23px "Microsoft YaHei", sans-serif';c.textAlign='right'
  c.fillText('你画我猜  /  '+guessModes[state.mode].name,1225,60)
  c.textAlign='left';c.font='24px "Microsoft YaHei", sans-serif'
  c.fillText(page.author+' 绘'+(relay()&&page.guess?'   →   '+page.guesser+' 猜「'+page.guess+'」':''),36,899,1000)
  c.textAlign='right';c.fillText('黑骑舞动漫社',1225,899)
  saveGuessImage(img,guessModes[state.mode].name+'-'+(state.page+1))
 }
 function album(){
  const {page,album=[]}=state,entry=album[page]
  $('gPoster').hidden=!entry||!relay()
  $('gReview').hidden=$('gPages').hidden=!entry
  $('gPages').replaceChildren()
  if(!entry)return
  $('gPrevPage').disabled=!page
  $('gNextPage').disabled=page===album.length-1
  $('gReplay').disabled=!paper.ink()
  $('gPage').textContent=(page+1)+' / '+album.length
  for(const [i,item] of album.entries()){
   const b=el('button','','<small></small><b></b>')
   b.firstChild.textContent=(relay()?'第 '+item.chain+' 条 · 第 '+item.round+' 棒':'第 '+item.round+' 题')+' · '+item.author+' 画'
   b.lastChild.textContent=item.word+(relay()?' → '+(item.guess||'未作答'):'')
   b.setAttribute('aria-pressed',String(i===page));b.onclick=()=>browse(i)
   $('gPages').append(b)
  }
  const sel=$('gPages').children[page]
  $('gPages').scrollTop=sel.offsetTop-$('gPages').offsetTop
 }
 function votes(){
  const box=$('gVotes')
  box.hidden=!state.ballot||offline||state.paused
  box.replaceChildren()
  if(box.hidden)return
  state.ballot.forEach((word,index)=>{
   const b=el('button','','<i></i><span></span>')
   b.firstChild.textContent='ABCD'[index];b.lastChild.textContent=word
   b.setAttribute('aria-pressed',String(state.vote===index))
   b.disabled=state.vote!=null
   b.onclick=()=>emit('vote',{index})
   box.append(b)
  })
 }
 function arena(){
  const {phase,paused,choices,reason,answer:word,theme,length,drawer,turn,total,caption}=state
  const pick=phase==='pick',draw=phase==='paint',show=phase==='reveal',end=phase==='end',writing=phase==='caption'
  const player=meIn(),mine=artist(),champions=scores(),ready=player?.ready
  const canGuess=active()&&!mine&&!ready&&!comic()&&(!relay()||writing)
  const canPaint=draw&&mine&&!paused&&!offline&&(!relay()||!ready)
  const entry=state.album?.[state.page]
  const waiting=relay()&&(ready||!player)
  const picking=pick&&(mine||relay()&&player)
  const watch=!player&&relay()&&!end
  let role,prompt,feedback,info
  if(end){
   role=entry?(relay()?'第 '+entry.chain+' 条 · 第 '+entry.round+' 棒':entry.author+' 画'):'本局结束'
   if(!['接龙完成','全部轮次完成'].includes(reason))role=reason
   prompt=entry?entry.word:reason
   feedback=relay()?(entry?entry.author+' 画  →  '+(entry.guess?entry.guesser+' 猜「'+entry.guess+'」':'未作答'):reason):
    (champions?'第一名 · '+champions:reason)+(entry?'  ·  '+entry.hits.length+' 人猜中':'')
  }else if(show){
   role=reason;prompt='答案 · '+word
   feedback=(player?.gain?'本题 +'+player.gain+' 分':'本题结束')+' · '+(turn===total?'即将结算':'准备下一题')
  }else if(pick){
   role=relay()?'同时选词':mine?'轮到你画':name(drawer)+' 正在选题'
   prompt=word||(!picking?'等画手选题':comic()?'选一个故事':'三选一')
   feedback=ready?'已选好，等大家开始':('选题时间 '+state.limit/1000+' 秒')
  }else if(relay()){
   role=watch?'观战中':writing?'轮到你猜':turn===1?'起笔词':'上一棒的猜词'
   prompt=watch?'接龙进行中':writing?(ready?'已交卷':'这幅画是什么？'):word
   feedback=watch?'接龙结束后可以看全部画作。':ready?'已提交，等其他画友完成。':writing?(turn===total?'写下最后的猜测，交卷后一起回顾。':'写下你猜的词，它会传给下一棒。'):'画好后点「交画」，时间到自动提交。'
   info=caption?'你写的是「'+caption+'」':ready?'等大家完成后自动传递。':'只给下一位看，结算后公开。'
  }else{
   role=mine?'轮到你画':name(drawer)+' 正在画'
   prompt=mine?word+' · 仅你可见':comic()?'猜漫画标题':theme+' · '+length+' 个字'+(state.hint?'　'+state.hint:'')
   feedback=mine?'用图画提示大家，请勿写出题目。':!player?'你在观战，下一局可以加入。':ready?'猜对啦！本题 +'+player.gain+' 分':'越早猜中，得分越高。'
   info=!player?'观战中':mine?'每有一人猜中，你得 5 分。':'已经猜中，请为画友保密。'
   if(comic()){
    if(state.voting)prompt=mine?word+' · 漫画题目':'猜漫画标题'
    feedback=mine?(state.voting?'大家正在选标题，你还可以继续画。':'从左往右画三格，画完可以提前开猜。'):!player?'观战中，交卷后揭晓标题。':ready?'已提交，等待揭晓。':state.voting?'只能选一次，仔细看画哦。':'稍后会出现四个标题。'
    info=mine?(state.voting?'已开猜，可以继续补画。':'准备好后可以提前开猜。'):ready?'已选 '+('ABCD'[state.vote])+'，等待揭晓。':player?'选择最贴切的标题。':'观战中'
   }
  }
  $('gRole').textContent=role
  $('gPrompt').textContent=prompt
  $('gPrompt').classList.toggle('gLong',prompt.length>16)
  $('gTools').hidden=!canPaint
  canvas.classList.toggle('gDrawing',canPaint)
  $('gStrips').hidden=!comic()||pick||end&&!entry
  $('gPick').hidden=!pick&&!paused&&!offline&&!watch
  $('gPickTitle').textContent=offline?'连接中断':paused?'画室暂停中':watch?'接龙正在秘密传递':picking?(ready?'已经选好':comic()?'想画哪个故事？':'这次想画什么？'):'等 '+name(drawer)+' 选一个题目'
  $('gPickHint').textContent=offline?'恢复连接后会自动同步':paused?'房主恢复绘画后继续':watch?'结束后一起揭晓':waiting?'等待其他画友就位':picking?'到时自动选第一个':'选好后，画板会自动打开'
  $('gSwap').hidden=!pick||!state.canSwap||paused||offline
  $('gChoices').replaceChildren()
  if(pick&&choices&&!paused&&!offline)choices.forEach(([text,type],i)=>{
   const b=el('button','','<small></small><b></b>')
   b.firstChild.textContent=type;b.lastChild.textContent=text
   b.classList.toggle('gLong',text.length>8)
   b.onclick=()=>emit('pick',{index:i,swapped:state.swapped})
   $('gChoices').append(b)
  })
  $('gCommit').hidden=!canPaint||!relay()&&(!comic()||state.voting)
  $('gCommit').textContent=relay()?'交画':'提前开猜'
  $('gPass').hidden=relay()||!draw||paused||!(mine||local)
  $('gNext').hidden=!show||!local||paused
  $('gNext').textContent=turn===total?'查看排名':'下一题'
  $('gAgain').hidden=!end||!local
  $('gFeedback').textContent=paused?'计时已暂停':feedback
  $('gAnswerForm').hidden=!canGuess
  answer.placeholder=writing?'写下你的猜测…':'我猜是…'
  $('gAnswerForm').lastChild.textContent=writing?'交卷':'猜！'
  if(!canGuess&&document.activeElement===answer)answer.blur()
  $('gReadOnly').hidden=!!canGuess||!draw&&!writing||paused||watch
  $('gReadOnly').textContent=info||''
  $('gFeed').hidden=end||!!state.ballot
  $('gScores').hidden=end&&relay()&&!!entry
  $('gClock').hidden=end
  dialog.classList.toggle('gResult',end)
  dialog.classList.toggle('gIsDrawer',canPaint)
  dialog.classList.toggle('gIsVoting',!!state.ballot)
  dialog.classList.toggle('gIsPick',pick)
  votes();album();clock()
 }
 function clock(){
  if(!state||!dialog.open||!['pick','paint','caption','reveal'].includes(state.phase))return
  const left=state.paused?state.left:Math.max(0,ends-performance.now())
  const max=state.limit
  if(comic()&&state.phase==='paint'&&!state.voting&&!state.paused&&meIn()){
   const seconds=Math.max(0,Math.ceil((state.unlock-state.left+left)/1000))
   $('gReadOnly').textContent=seconds+' 秒后开放四选一'
  }
  $('gClock').textContent=state.paused?'已暂停':Math.ceil(left/1000)+' 秒'
  $('gProgress').style.width=Math.min(100,100*left/max)+'%'
  dialog.classList.toggle('gHurry',left<=10000&&state.phase==='paint'&&!state.paused)
 }
 setInterval(clock,150)
 function render(){
  const {phase,turn,total}=state,waiting=phase==='idle'||phase==='lobby'
  $('gLobby').hidden=!waiting;$('gArena').hidden=waiting
  dialog.classList.toggle('gWaiting',waiting)
  $('gPhase').textContent=waiting?(phase==='lobby'?'候场中':'茶会小游戏'):phase==='end'?'回顾':'第 '+turn+' / '+total+(relay()?' 轮':' 题')
  $('gTitle').textContent=waiting?'你画我猜':guessModes[state.mode].name
  $('gQuit').hidden=phase==='idle'||!local&&(!meIn()||phase==='end')
  $('gQuit').textContent=local?(phase==='lobby'?'取消开桌':phase==='end'?'关闭游戏':'结束本局'):phase==='lobby'?'取消加入':'退出本局'
  if(waiting)table.render(state,offline)
  else{table.hide();arena()}
  updateInvite()
 }
 function sync(data){
  if(!data)return
  const reconnect=offline
  offline=false
  if(data.state){
   if(data.state.stage!==state?.stage){
    paper.stopReplay();paper.cancel();answer.value='';composing=false;want=undefined
    if(data.state.phase==='idle'&&state)table.reset()
    if(data.state.phase==='lobby')silenced=null
    if(data.state.phase==='pick'||data.state.phase==='paint')paper.pen()
    $('gNotice').hidden=true
   }
   state=data.state;ends=performance.now()+state.left
   if(state.paused)paper.cancel()
  }
  if(data.paper)paper.sync(data.paper)
  if(data.error){paper.cancel();notice(data.error)}
  if(reconnect&&!data.error)$('gNotice').hidden=true
  if(state&&(data.state||reconnect))render()
 }
 function leave(){
  state=null;silenced=null;offline=false;table.reset();want=undefined
  clearTimeout(notification);dialog.close();invite.hidden=true;launch.classList.remove('hasGame')
  paper.reset();answer.value=''
  for(const id of ['gChoices','gPrompt','gPlayers','gScores','gFeed','gRole','gFeedback','gVotes','gPages','gReadOnly'])$(id).replaceChildren()
  $('gNotice').hidden=true;launch.disabled=true
 }
 return {leave,sync(data){sync(data);launch.disabled=!state},cursor:()=>offline?{}:{rev:state?.rev,canPlay:state?.canPlay,paused:state?.paused,page:state?.page,want,...paper.cursor()},
  offline(){offline=true;paper.cancel();if(state)render();notice('连接中断，请检查画室连接')}}
}
