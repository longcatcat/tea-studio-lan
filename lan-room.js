// These controls are loaded only by the LAN server.
function lanRoomUI({root,nav,capture,side,compact,local,api}){
 const chat=el('button','','聊天'),gallery=el('button','','画廊')
 chat.id='teaChat';gallery.id='teaGallery'
 chat.setAttribute('aria-controls','teaPeople')
 gallery.setAttribute('aria-haspopup','dialog')
 nav.append(chat,gallery)
 $('teaSide').textContent='图层'
 const log=$('messages'),box=$('chatBox')
 const close=el('button','','收起')
 root.querySelector('.liveChatTitle').append(close)
 const emoji=el('div','lanEmoji','')
 for(const symbol of ['👏','❤️','✨','👍','😂','🍵']){
  const btn=el('button','',symbol)
  btn.onpointerdown=e=>e.preventDefault()
  btn.onclick=()=>{
   const a=box.selectionStart,b=box.selectionEnd
   if(box.value.length+a-b+symbol.length<=box.maxLength)box.setRangeText(symbol,a,b,'end')
   box.focus()
  }
  emoji.append(btn)
 }
 $('chatForm').before(emoji)
 let unread=0
 const chatting=()=>root.classList.contains('chatOpen')
 function resizeChat(){
  if(!chatting())return
  const v=window.visualViewport
  if(v&&compact.matches){
   const top=Math.min(56,v.height*.15)
   root.style.setProperty('--chat-top',(v.offsetTop+top)+'px')
   root.style.setProperty('--chat-height',Math.floor(v.height-top-6)+'px')
   root.classList.toggle('shortChat',v.height<245)
  }
  log.scrollTop=log.scrollHeight
 }
 window.visualViewport?.addEventListener('resize',resizeChat)
 window.visualViewport?.addEventListener('scroll',resizeChat)
 function badge(){
  chat.textContent=unread?'聊天 '+Math.min(99,unread):'聊天'
  chat.classList.toggle('unread',unread>0)
 }
 function panel(on,talk){
  const active=on&&talk
  root.classList.toggle('chatOpen',active)
  $('teaSide').setAttribute('aria-expanded',String(on&&!talk))
  chat.setAttribute('aria-expanded',String(active))
  if(active){unread=0;badge();resizeChat()}
  else{root.classList.remove('shortChat');box.blur()}
 }
 chat.onclick=()=>side(!chatting(),true)
 close.onclick=()=>{side(false);chat.focus()}
 const hint=el('div','lanViewer','<span></span><button class="primary">加入绘画</button>')
 root.querySelector('.liveBrush').before(hint)
 hint.lastChild.onclick=()=>{if(!$('lvWatch').hidden)$('lvWatch').click()}
 function role(watch,toggle){
  hint.firstChild.textContent=watch&&toggle?'旁观中 · 可以聊天、逛画廊':$('liveRole').textContent+' · 仍可聊天和看画'
  hint.lastChild.hidden=!(watch&&toggle)
 }
 const dialog=el('dialog','lanGallery','<header><h2 id="lgTitle">房间画廊</h2><button id="lgClose">关闭</button></header>'+
  '<p>本房间成员可查看和保存。关闭房主程序后清空，请提前保存 PNG。</p>'+
  '<form id="lgForm"><input id="lgName" placeholder="作品名（选填）" aria-label="作品名" maxlength="32"><button class="primary">发布当前合绘</button></form>'+
  '<div id="lgPreview"><img alt="" id="lgImage" hidden><span id="lgEmpty"></span></div>'+
  '<div id="lgDetails" hidden><select id="lgList" aria-label="选择作品"></select><p id="lgInfo"></p>'+
  '<footer><a id="lgSave" hidden>保存 PNG</a><button id="lgRemove">撤下作品</button></footer></div>'+
  '<p role="status" id="lgNotice"></p>')
 dialog.id='lanGallery';dialog.setAttribute('aria-labelledby','lgTitle')
 root.append(dialog)
 const list=$('lgList'),pic=$('lgImage'),save=$('lgSave'),empty=$('lgEmpty'),title=$('lgName')
 const form=$('lgForm'),remove=$('lgRemove'),notice=$('lgNotice')
 form.hidden=remove.hidden=!local
 $('lgClose').onclick=()=>dialog.close()
 let revision=-1,serial=0,items=[],loading=false
 function clearImage(){
  pic.hidden=save.hidden=true
  save.removeAttribute('href');pic.removeAttribute('src')
  empty.hidden=false;empty.textContent='正在取画…'
 }
 function error(e){
  if(typeof e==='string')return e
  if(e.name==='TimeoutError')return '请求超时，请重新打开画廊核对结果'
  return e.name==='TypeError'?'网络连接失败，请重试':e.message||'连接失败，请重试'
 }
 // Discard any late replies when the selection, room or dialog changes.
 async function show(){
  const work=items.find(w=>w.id===list.value),id=++serial
  clearImage()
  $('lgDetails').hidden=!work
  if(!work){
   empty.textContent=local?'还没有作品，画好后可以发布到这里。':'还没有作品，等房主发布第一幅合绘吧。'
   return
  }
  $('lgInfo').textContent=work.artists.join('、')+'  ·  '+new Date(work.time).toLocaleString('zh-CN')
  try{
   const {image}=await api({action:'read',id:work.id})
   if(id!==serial)return
   pic.src=save.href=image;pic.alt=work.name
   save.download=work.name.replace(/[\\/:*?"<>|]/g,'_')+'.png'
   pic.hidden=save.hidden=false;empty.hidden=true
  }catch(e){if(id===serial)empty.textContent=error(e)}
 }
 list.onchange=()=>{notice.textContent='';show()}
 function count(summary){
  revision=summary.version
  gallery.textContent=summary.count?'画廊 '+summary.count:'画廊'
 }
 function sync(summary){
  if(!summary||summary.version<=revision||loading)return
  count(summary)
  if(dialog.open)refresh()
 }
 async function refresh(data={action:'list'}){
  if(loading)return
  const id=++serial,edit=data.action!=='list'
  loading=list.disabled=remove.disabled=form.querySelector('button').disabled=true
  notice.textContent=edit?'处理中…':'正在更新…'
  if(!edit)clearImage()
  try{
   const result=await api(data)
   if(id!==serial)return
   const previous=list.value
   items=result.items
   count(result)
   list.replaceChildren(...items.map((w,i)=>new Option((i+1)+' / '+items.length+'　'+w.name,w.id)))
   if(!edit&&items.some(w=>w.id===previous))list.value=previous
   if(data.action==='publish')title.value=''
   notice.textContent=edit?(data.action==='publish'?'已发布到房间画廊':'作品已撤下，原画布保持不变'):''
  }catch(e){
   if(id===serial){
    if(!edit){$('lgDetails').hidden=true;empty.textContent='暂时无法查看作品'}
    notice.textContent=error(e)
   }
   return
  }
  finally{
   if(id===serial){
    loading=list.disabled=remove.disabled=form.querySelector('button').disabled=false
   }
  }
  show()
 }
 gallery.onclick=()=>{
  if(compact.matches)side(false)
  dialog.showModal();refresh()
 }
 dialog.onclose=()=>{
  serial++;loading=false;items=[];list.replaceChildren();clearImage()
  $('lgDetails').hidden=true;notice.textContent=''
 }
 form.onsubmit=e=>{
  e.preventDefault()
  if(!local||loading)return
  try{
   const work=capture()
   if(confirm('发布完整合绘并署名「'+work.artists.join('、')+'」？本地变淡或隐藏不影响发布。请先征得大家同意。现在和之后入房的成员都可以保存。'))
    refresh({action:'publish',image:work.image,artists:work.artists,name:title.value.trim()||work.name})
  }catch(e){notice.textContent=error(e)}
 }
 remove.onclick=()=>{
  if(local&&list.value&&confirm('从房间画廊撤下所选作品？不会修改画布或已保存的副本。'))
   refresh({action:'withdraw',id:list.value})
 }
 function leave(){
  dialog.close();revision=-1;unread=0;badge();box.value=title.value=''
  gallery.textContent='画廊'
 }
 return {sync,panel,role,leave,incoming(){if(!chatting()){unread++;badge()}}}
}
