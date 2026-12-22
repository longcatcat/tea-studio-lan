// 本机活动。房间设置沿用现有权限，作品快照与投票独立保存。
function clubEvents({root,exportBoard,paper,surface,ordered,nick,say,post,changeRoom,room,busy,setView,snapshot}){
 const host=()=>room()?.owner===me
 const launch=el('button','festivalBtn','✦ 社团活动')
 launch.id='festival';$('livePNG').before(launch)
 const hub=el('dialog','festival',`
 <div class="festHero"><img src="club-mascot.jpeg" alt="社团设娘"><div><small>黑骑舞动漫社　/　社团活动</small><strong id="festTitle"></strong><span id="festTime"></span></div><button id="festClose" aria-label="关闭">×</button></div>
 <div class="festBody">
 <section id="festHost"><h3>活动日程</h3>
 <input id="festName" maxlength="26" placeholder="活动名称，例如冬日茶会" aria-label="活动名称">
 <div class="festRow"><label>开始<input id="festStart" type="datetime-local"></label><label>结束<input id="festEnd" type="datetime-local"></label></div>
 <button id="festSave" class="primary">保存日程</button> <button id="festClear">取消日程</button><small>倒计时按本机时间显示，到点不锁画布。</small></section>
 <h3>绘画教学</h3><button id="festTeach"></button><small id="festHelp"></small>
 <section id="festMuse"><h3>设娘互动</h3><button id="festIdea">一起抽题</button> <button id="festClap">给大家打气</button> <button id="festTea">发一轮下午茶</button><small>全房共享消息，跟随大厅的设娘互动开关。</small></section>
 <h3>合绘纪念</h3><div id="festNames"></div>
 <button id="festPoster" class="primary">下载署名海报</button> <button id="festPublish">发布到作品展</button>
 <small>按可见且有记录的图层自动署名。作品展仅保存在本机此浏览器，发布后可在大厅撤展。</small>
 <p role="status" id="festNote"></p></div>`)
 root.append(hub)
 const shelf=el('div','festShelf','<div id="festDates"></div><div class="festTop"><strong>✦ 活动作品展</strong><button id="showFest">查看作品</button></div>')
 $('roomList').after(shelf)
 const gallery=el('dialog','festival festGallery','<div class="festTop"><strong>黑骑舞动漫社 · 活动作品展</strong><button id="closeFest">关闭 ×</button></div><small>同一浏览器内展示 · 每个本地账号每幅可投一票，可撤票</small><div id="festCards"></div>')
 document.body.append(gallery)
 const ticker=el('button','festTicker','')
 ticker.id='festTicker';$('liveSave').before(ticker)
 const followBtn=el('button','festivalBtn','')
 followBtn.id='stopFollow';launch.after(followBtn);followBtn.hidden=true
 const fmt=t=>new Date(t).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
 function countdown(a){
  if(!a)return '尚未安排日程'
  const t=Date.now(),start=t<a.start
  if(t>=a.end)return '已结束 · '+fmt(a.end)
  const n=Math.ceil(((start?a.start:a.end)-t)/1000)
  return (start?'距开始 ':'距结束 ')+(n>=86400?Math.floor(n/86400)+'天 ':'')+
   [Math.floor(n/3600)%24,Math.floor(n/60)%60,n%60].map(i=>String(i).padStart(2,'0')).join(':')
 }
 let dates=[]
 function schedule(){
  dates=[];$('festDates').replaceChildren()
  for(const key of keys(roomsKey)){
   const r=read(key)
   if(!r?.festival)continue
   const b=el('button','','');b.onclick=()=>roomDialog('join',r.id)
   $('festDates').append(b);dates.push({r,b})
  }
  tick()
 }
 function tick(){
  const r=room()
  if(!r){for(const {b,r} of dates)b.textContent='✦ '+r.festival.name+' · '+countdown(r.festival)+'　进入 '+r.id;return}
  const a=r.festival
  ticker.hidden=!a
  if(a)ticker.textContent=a.name+' · '+countdown(a)
  $('festTitle').textContent=a?.name||r.name
  $('festTime').textContent=countdown(a)+(a?'　'+fmt(a.start)+' 至 '+fmt(a.end):'')
 }
 setInterval(tick,1000)
 window.addEventListener('storage',e=>{if(e.key?.startsWith(roomsKey))schedule()})
 new MutationObserver(schedule).observe($('roomList'),{childList:true})
 schedule()
 const dateInput=t=>new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,16)
 const note=t=>$('festNote').textContent=t
 launch.onclick=ticker.onclick=()=>{
  if(busy())return
  const a=room().festival
  $('festName').value=a?.name||room().name
  $('festStart').value=dateInput(a?.start||Date.now())
  $('festEnd').value=dateInput(a?.end||Date.now()+3600000)
  try{$('festNames').textContent='合绘署名　'+snapshot().join('、')}catch(e){$('festNames').textContent=e.message}
  note('');refresh();hub.showModal()
 }
 $('festClose').onclick=()=>hub.close()
 $('festSave').onclick=()=>{
  const name=$('festName').value.trim(),start=new Date($('festStart').value).getTime(),end=new Date($('festEnd').value).getTime()
  if(!name||!(start<end))return note('请填写活动名称，结束时间应晚于开始。')
  changeRoom(r=>r.festival={name,start,end})
  note(room().festival?.end===end?'日程已同步到大厅和房间':'日程未保存')
 }
 $('festClear').onclick=()=>{changeRoom(r=>delete r.festival);note('已取消倒计时')}
 // 教学视角传送画布中心偏移，适配不同窗口比例。
 let previousView
 function releaseView(){
  following=false
  if(previousView&&room())setView(previousView)
  previousView=null
 }
 let teaching=false,following=false,available=false,view,last,frame,owner
 function refresh(){
  if(!room())return
  if(owner!==room().owner){reset();owner=room().owner}
  tick()
  $('festHost').hidden=$('festPublish').hidden=!host()
  $('festMuse').hidden=!document.body.classList.contains('guideOn')
  $('festTeach').textContent=host()?(teaching?'结束教学':'开启教学'):(following?'退出跟随':available?'跟随房主视角':'等待房主开启教学')
  $('festTeach').disabled=!host()&&!available
  $('festHelp').textContent=host()?'共享缩放、旋转和拖动。可在顶部暂停社员绘画，配合聊天讲解。':'跟随期间可看房主示范和聊天，退出跟随后可继续绘画。'
  followBtn.hidden=!(following||teaching)
  followBtn.textContent=teaching?'结束教学':'退出跟随'
  root.classList.toggle('festFollowing',following)
 }
 function reset(){
  teaching=available=false;releaseView();last=null;cancelAnimationFrame(frame);frame=0
  root.classList.remove('festFollowing')
 }
 function broadcast(){if(teaching&&host()&&view)post('lesson',{view})}
 function changed(v){
  view=v
  if(teaching&&!frame)frame=requestAnimationFrame(()=>{frame=0;broadcast()})
 }
 $('festTeach').onclick=followBtn.onclick=()=>{
  if(busy())return
  if(host()){
   teaching=!teaching
   if(teaching)broadcast();else post('lesson',{view:null})
  }else if(available){
   if(following)releaseView()
   else{previousView=view;following=true;setView(last)}
  }
  refresh();hub.close()
 }
 function offline(id){if(id===owner){reset();refresh()}}
 const toast=el('div','festToast','<img src="club-mascot.jpeg" alt=""><span></span>')
 toast.hidden=true;surface.append(toast)
 let timer
 function muse(id,line){
  if(!document.body.classList.contains('guideOn'))return
  const t='设娘 · '+nick(id)+'　'+line
  say(t);toast.lastChild.textContent=t;toast.hidden=false
  clearTimeout(timer);timer=setTimeout(()=>toast.hidden=true,4200)
 }
 const prompts=['一起画一场樱花雨吧！','每人画一只不同口味的猫团子！','试试只用三种颜色画星空。','给我设计一套茶会礼服吧！','拼一条藏着小秘密的海底街道！']
 function cheer(line){muse(me,line);post('muse',{line});hub.close()}
 $('festIdea').onclick=()=>cheer(prompts[Math.floor(Math.random()*prompts.length)])
 $('festClap').onclick=()=>cheer('✦ 大家的笔触都在发光，继续加油！')
 $('festTea').onclick=()=>cheer('给每位画手递上一杯热茶，休息一下吧！')
 function receive(m){
  if(m.kind==='hello')broadcast()
  if(m.kind==='muse'&&typeof m.line==='string')muse(m.user,m.line.slice(0,80))
  if(m.kind!=='lesson'||m.user!==room().owner)return
  const v=m.view
  if(v&&(![v.x,v.y,v.zoom,v.angle].every(Number.isFinite)||v.zoom<.25||v.zoom>10))return
  const transitioned=available!==!!v
  if(transitioned)say(v?'房主开启了教学，点击「社团活动」跟随视角。':'本次教学已结束')
  last=v;available=!!v
  if(!v)releaseView()
  if(following)setView(v)
  if(transitioned)refresh()
 }
 // 分区配置与导入共用同一套边界检查。
 const custom=el('label','festCustom','<input type="checkbox" id="festCustom"> 自定义位置和大小（画布 1440 × 900）')
 $('gridMode').after(custom)
 const preview=el('div','festPreview','');$('zoneFields').after(preview)
 function position(cell,[x,y,w,h]){
  Object.assign(cell.style,{position:'absolute',left:x/14.4+'%',top:y/9+'%',width:w/14.4+'%',height:h/9+'%'})
 }
 function valid(rects,n){
  return !!n&&Array.isArray(rects)&&rects.length===n&&rects.every((a,i)=>{
   if(!Array.isArray(a)||a.length!==4||!a.every(Number.isInteger))return false
   const [x,y,w,h]=a
   return x>=0&&y>=0&&w>0&&h>0&&x+w<=1440&&y+h<=900&&
    rects.slice(0,i).every(([u,v,b,d])=>x+w<=u||y+h<=v||u+b<=x||v+d<=y)
  })
 }
 function rectangles(){
  if(!custom.hidden&&$('festCustom').checked)return [...$('zoneFields').children].map(label=>[...label.querySelectorAll('input')].map(e=>e.valueAsNumber))
 }
 function zones(box,n){
  const saved=room().rects?.length===n?room().rects:null
  custom.hidden=!n;$('festCustom').checked=!!saved
  const cols=n===2?2:n/2,w=1440/cols,h=n===2?900:450
  ;[...box.children].forEach((label,i)=>{
   const row=el('div','festCoords','')
   const a=saved?.[i]||[i%cols*w,Math.floor(i/cols)*h,w,h]
   for(const [j,name] of ['左','上','宽','高'].entries()){
    const input=document.createElement('input');input.type='number';input.value=a[j]
    input.setAttribute('aria-label',(i+1)+'区'+name);row.append(name,input)
   }
   label.append(row)
  })
  function draw(){
   const data=rectangles();preview.hidden=!data;box.classList.toggle('customGrid',!!data)
   preview.replaceChildren()
   if(!data)return
   preview.classList.toggle('invalid',!valid(data,n))
   data.forEach((a,i)=>{const cell=el('span','',String(i+1));position(cell,a);preview.append(cell)})
  }
  box.oninput=$('festCustom').onchange=draw;draw()
 }
 // 从合成画布取快照，避开光标、参考图和分区标识。
 function capture(image=exportBoard()){
  const artists=snapshot(),r=room()
  return {id:window.teaLAN?r.live:crypto.randomUUID(),name:r.festival?.name||r.name,room:r.name,artists,owner:me,time:Date.now(),image:image.toDataURL(),votes:[]}
 }
 function poster(work,img){
  const c=document.createElement('canvas'),g=c.getContext('2d')
  c.width=1560
  const font=' "Microsoft YaHei",sans-serif'
  g.font='32px'+font
  const lines=['']
  for(const name of work.artists){
   const line=lines.at(-1)
   if(g.measureText(line+'　'+name).width>1420)lines.push(name)
   else lines[lines.length-1]=line?line+'　'+name:name
  }
  c.height=1290+lines.length*52
  const gradient=g.createLinearGradient(0,0,c.width,c.height)
  gradient.addColorStop(0,'#d1f4ef');gradient.addColorStop(.55,'#fff9e9');gradient.addColorStop(1,'#ffe2dd')
  g.fillStyle=gradient;g.fillRect(0,0,c.width,c.height)
  g.fillStyle='#087871';g.font='bold 34px'+font;g.fillText('✦  黑骑舞动漫社    /    合绘作品展',60,80)
  g.textAlign='right';g.fillText(new Date(work.time).toLocaleDateString('zh-CN'),1500,80)
  g.textAlign='left';g.fillStyle='#213e56';g.font='bold 66px'+font;g.fillText(work.name,60,174,1440)
  g.fillStyle='#fff';g.fillRect(46,216,1468,928);g.drawImage(img,60,230,1440,900)
  g.fillStyle='#137972';g.font='bold 30px'+font;g.fillText('共同创作   /   '+work.room,60,1210,1440)
  g.font='32px'+font;g.fillStyle='#213e56';lines.forEach((l,i)=>g.fillText(l,60,1270+52*i,1440))
  const link=document.createElement('a');link.href=c.toDataURL();link.download='黑骑舞合绘-'+work.time+'.png';link.click()
 }
 $('festPoster').onclick=()=>{try{const image=exportBoard();poster(capture(image),image);note('已生成署名海报')}catch(e){note(e.message)}}
 let database
 function open(){
  return database??=new Promise((ok,no)=>{
   const req=indexedDB.open('hqw-exhibition',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('works',{keyPath:'id'})
   req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)
  })
 }
 async function transaction(action,write=false){
  const db=await open()
  return new Promise((ok,no)=>{
   const tx=db.transaction('works',write?'readwrite':'readonly'),store=tx.objectStore('works')
   const req=action(store)
   tx.oncomplete=()=>ok(req.result);tx.onabort=()=>no(tx.error)
  })
 }
 const notify=()=>{localStorage.setItem('hqw.exhibition.changed',crypto.randomUUID())}
 window.addEventListener('storage',e=>{if(e.key==='hqw.exhibition.changed'&&gallery.open)showWorks()})
 $('festPublish').onclick=async()=>{
  if(!host()||read(roomsKey+room().id)?.owner!==me)return
  let work
  try{work=capture()}catch(e){return note(e.message)}
  if(!confirm('将当前画面与署名发布至本机大厅？请先征得参与者同意。'))return
  $('festPublish').disabled=true
  try{
   await transaction(store=>store.add(work),true)
   note('已发布到大厅 · 活动作品展')
   try{notify()}catch{}
  }catch{note('发布失败，请检查浏览器存储空间')}
  finally{$('festPublish').disabled=false}
 }
 async function update(id,remove){
  const uid=me
  if(!uid)return alert('请先在大厅登录再投票')
  if(remove&&!confirm('撤下此作品和票数？原房间画布将保留。'))return
  try{
   await transaction(store=>{
    const req=store.get(id)
    req.onsuccess=()=>{
     const w=req.result
     if(!w)return
     if(remove){if(w.owner===uid)store.delete(id);return}
     const votes=new Set(w.votes)
     if(votes.has(uid))votes.delete(uid);else votes.add(uid)
     w.votes=[...votes];store.put(w)
    }
    return req
   },true)
   try{notify()}catch{}
   showWorks()
  }catch{alert('未能更新作品，请检查本机空间')}
 }
 async function showWorks(){
  const box=$('festCards')
  let works
  try{works=await transaction(store=>store.getAll())}catch{box.textContent='作品展读取失败';return}
  box.replaceChildren()
  if(!works.length)box.textContent='还没有参展作品。房主可在合绘房间的「社团活动」中发布。'
  for(const w of works.sort((a,b)=>b.time-a.time)){
   const card=el('article','festCard','<img><h3></h3><p></p>')
   const img=card.firstChild;img.src=w.image;img.alt=w.name
   card.querySelector('h3').textContent=w.name
   card.querySelector('p').textContent=fmt(w.time)+' · 合绘 / '+w.artists.join('、')
   const vote=el('button','primary', (w.votes.includes(me)?'♥ 撤票':'♡ 投票')+' · '+w.votes.length)
   vote.onclick=()=>update(w.id,false)
   const save=el('button','','下载海报');save.onclick=async()=>{await img.decode();poster(w,img)}
   card.append(vote,save)
   if(w.owner===me){const del=el('button','','撤展');del.onclick=()=>update(w.id,true);card.append(del)}
   box.append(card)
  }
 }
 $('showFest').onclick=()=>{gallery.showModal();showWorks()}
 $('closeFest').onclick=()=>gallery.close()
 function leave(){hub.close();previousView=null;reset();owner=null;view=null;toast.hidden=true;clearTimeout(timer);schedule()}
 return {capture,zones,valid,rectangles,position,refresh,receive,offline,leave,view:changed,focus:()=>following?last:null,following:()=>following}
}
