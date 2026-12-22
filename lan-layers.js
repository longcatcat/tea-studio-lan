// Rules shared by the room server and the layer owner's browser.
const firstLanLayer='00000000000000000000000000000000'
function validLayerKey(value){
 return typeof value==='string'&&/^[a-f0-9]{32}$/.test(value)
}
function newLayerKey(){
 // getRandomValues is available on local HTTP, including phone browsers.
 return Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
}
function erasableLayer(layers,layerId,permit){
 if(!layers||!validLayerKey(layerId)||!validLayerKey(permit))return null
 let i=layers.findIndex(l=>l.layerId===layerId)
 const l=layers[i]
 if(!l||l.permit!==permit||l.alphaLock||!l.visible||!l.opacity)return null
 while(i>0&&layers[i].clip)i--
 return layers[i].visible&&layers[i].opacity?l:null
}
// Never relay a paint, stamp, transform or flood operation as an eraser.
function eraseStroke(line){
 if(!line||line.erase!==true||line.clip!=null||line.lock||line.brush!=='round')return null
 const {pts,widths,alpha,size}=line
 if(Object.keys(line).some(k=>!['erase','clip','lock','brush','color','pts','widths','alpha','size'].includes(k)))return null
 if(!Number.isInteger(alpha)||alpha<1||alpha>100||!Number.isFinite(size)||size<=0||size>90)return null
 if(!Array.isArray(pts)||pts.length<2||pts.length>60000||pts.length%2||
  !pts.every((v,i)=>Number.isFinite(v)&&v>=0&&v<=(i%2?900:1440)))return null
 if(widths!==undefined&&(!Array.isArray(widths)||widths.length!==pts.length/2||
  !widths.every(w=>Number.isFinite(w)&&w>0&&w<=size)))return null
 return {erase:true,clip:null,lock:false,brush:'round',color:'#000000',size,alpha,pts,...(widths?{widths}:{})}
}
// The base opacity is applied once to its entire clipping group.
function peerView(layers,mode,fade,preview){
 let dimBase=false
 return layers.map(l=>{
  const m=mode(l)
  if(!l.clip)dimBase=m==='dim'
  const bitmap=preview&&preview.layerId===l.layerId?preview.bitmap:l.bitmap
  if(m==='normal'&&bitmap===l.bitmap)return l
  return {...l,bitmap,visible:l.visible&&m!=='hide',
   opacity:m==='dim'&&(!l.clip||!dimBase)?l.opacity*fade/100:l.opacity}
 })
}
if(typeof module!=='undefined')module.exports={firstLanLayer,validLayerKey,erasableLayer,eraseStroke,peerView}

function lanLayerControls({root,board,compact,side,state,nick,allowed,writable,mine,make,render,trace,persist,post,setTool,members,tip}){
 const local=el('div','peerView',`
  <div class="peerModes" role="group" aria-label="所有他人图层的本地显示">
   <strong>他人图层</strong><button data-view="normal">正常</button><button data-view="dim">变淡</button><button data-view="hide">隐藏</button>
  </div>
  <label id="peerFadeRow" hidden>变淡后保留<input type="range" id="peerFade" min="5" max="90" step="5" value="30"><output id="peerPercent">30%</output></label>
  <small>只影响你的视图，导出和画廊保持原样。</small>`)
 $('liveMembers').before(local)
 $('liveMembers').nextElementSibling.textContent='每人最多 6 层 · 仅图层主人可撤销擦除'
 const permission=el('div','erasePermission',`
  <label><input type="checkbox" id="allowErase" role="switch"><span>允许他人擦除当前层</span></label>
  <small id="eraseAccessHint"></small>`)
 $('lvList').after(permission)
 const banner=el('div','peerEraseBar','<strong>协作擦除</strong><span></span><button>返回我的图层</button>')
 banner.hidden=true
 root.querySelector('.liveBrush').after(banner)
 const notice=el('div','eraseNotice','')
 notice.setAttribute('role','status')
 root.querySelector('.liveSurface').append(notice)
 const modes={normal:'正常',dim:'变淡',hide:'隐藏'}
 const overrides=new Map(),pending=new Map(),inbox=[]
 let base='normal',fade=30,target=null,preview=null,timer,retry
 const key=(p,l)=>p.id+'.'+l.layerId
 const mode=(p,l)=>overrides.get(key(p,l))??overrides.get(p.id)??base
 const permit=$('allowErase')
 function notify(text){
  clearTimeout(timer);notice.textContent=text
  timer=setTimeout(()=>{notice.textContent=''},3200)
 }
 function changed(){members();render()}
 for(const button of local.querySelectorAll('button')){
  button.onclick=()=>{base=button.dataset.view;overrides.clear();changed()}
 }
 $('peerFade').oninput=()=>{
  fade=+$('peerFade').value;$('peerPercent').value=fade+'%';render()
 }
 function selector(p,l){
  const select=el('select','peerMode','')
  select.setAttribute('aria-label',nick(p.id)+' · '+(l?l.name:'全部图层')+' · 本地显示')
  const values=new Set(l?[mode(p,l)]:p.layers.map(a=>mode(p,a)))
  if(values.size>1)select.add(new Option('分别设置','',true,true))
  for(const [v,label] of Object.entries(modes))select.add(new Option((l?'':'全部')+label,v))
  select.value=values.size===1?[...values][0]:''
  select.onchange=()=>{
   if(!select.value)return
   if(l)overrides.set(key(p,l),select.value)
   else{
    for(const a of p.layers)overrides.delete(key(p,a))
    overrides.set(p.id,select.value)
   }
   changed()
  }
  return select
 }
 function available(p,l){
  const s=state()
  if(!s||s.bc.closed||!p?.time||!l||p.id===me||s.room.paused||s.room.zones?.length||
   !allowed(me)||!allowed(p.id)||!erasableLayer(p.layers,l.layerId,l.permit))return false
  let i=p.layers.indexOf(l)
  while(i>0&&p.layers[i].clip)i--
  return mode(p,l)!=='hide'&&mode(p,p.layers[i])!=='hide'
 }
 function resolve(){
  if(!target)return
  const p=state()?.people.get(target.user)
  const l=p?.layers.find(a=>a.layerId===target.layerId&&a.permit===target.permit)
  if(available(p,l))return l
 }
 function card(p,row){
  if(p.id===me)return row
  const item=el('div','peerCard','')
  item.append(row)
  if(p.layers.length>1){
   const all=el('div','peerLayer peerAll','<span>此成员</span>')
   all.append(selector(p));item.append(all)
  }
  for(const l of [...p.layers].reverse()){
   const entry=el('div','peerLayer','<span></span>')
   entry.firstChild.textContent=(l.clip?'↳ ':'')+l.name
   entry.firstChild.title=l.name
   if(!l.visible||!l.opacity)entry.firstChild.textContent+=' · 已隐藏'
   entry.append(selector(p,l))
   if(l.permit){
    const selected=target?.user===p.id&&target.layerId===l.layerId&&target.permit===l.permit
    const btn=el('button','peerErase',selected?'结束':'擦这层')
    btn.disabled=!available(p,l)
    btn.setAttribute('aria-pressed',String(selected))
    btn.title=btn.disabled?'须双方在线且可绘画，图层可见、未锁透明，并处于自由合绘':'仅擦除这一层，由图层主人撤销'
    btn.onclick=()=>{
     if(!writable())return
     if(selected){setTool(false);return}
     if(!available(p,l))return
     setTool(true)
     target={user:p.id,layerId:l.layerId,permit:l.permit}
     banner.hidden=false
     if(compact.matches)side(false)
     changed()
    }
    entry.append(btn)
   }else entry.append(el('small','noErase','未授权'))
   item.append(entry)
  }
  return item
 }
 function access(){
  const s=state(),l=mine()
  permit.checked=!!l.permit
  permit.disabled=!allowed(me)||s.bc.closed||(!l.permit&&(!!s.room.zones?.length||!!s.room.paused||l.alphaLock||!l.visible||!l.opacity))
  $('eraseAccessHint').textContent=s.room.zones?.length?'分区时暂停协作擦除':s.room.paused?'暂停绘画时无法协作擦除':
   l.alphaLock?'锁定透明像素时无法擦除':!l.visible||!l.opacity?'显示图层后才能协作擦除':
   l.permit?'在线画友可用橡皮擦这一层，随时可关闭。':'关闭时，只有你能擦除这一层。'
 }
 permit.onchange=()=>{
  if(!writable()||permit.disabled)return access()
  // A new grant invalidates strokes started under a previous grant.
  mine().permit=permit.checked?newLayerKey():null
  persist()
 }
 function refresh(){
  const s=state(),values=new Set()
  for(const p of s.people.values())if(p.id!==me){
   const hidden=p.layers.every(l=>mode(p,l)==='hide')
   p.marker.style.visibility=hidden?'hidden':''
   for(const l of p.layers)values.add(mode(p,l))
  }
  if(!values.size)values.add(base)
  for(const b of local.querySelectorAll('button'))b.setAttribute('aria-pressed',String(values.size===1&&values.has(b.dataset.view)))
  $('peerFadeRow').hidden=!values.has('dim')
  if(target){
   const l=resolve()
   if(!l){
    cancelStroke();setTool(false)
    notify('协作擦除已结束，目标图层已不可擦除')
   }else{
    banner.querySelector('span').textContent=nick(target.user)+' · '+l.name
    rebuild()
   }
  }
 }
 // Preview on a private surface. The real bitmap changes only on owner commit.
 function view(p){
  if(p.id===me)return p.layers
  return peerView(p.layers,l=>mode(p,l),fade,target?.user===p.id?preview:null)
 }
 function rebuild(){
  const l=resolve(),stroke=state()?.stroke
  if(!l){preview=null;return}
  const waiting=[...pending.values()].filter(r=>r.target===target)
  if(!waiting.length&&!stroke?.peer){preview=null;return}
  if(!preview)preview={bitmap:make(),layerId:l.layerId}
  const c=preview.bitmap.getContext('2d')
  c.globalCompositeOperation='source-over'
  c.clearRect(0,0,board.width,board.height);c.drawImage(l.bitmap,0,0)
  for(const r of waiting)trace(preview,r.line)
  if(stroke?.peer)trace(preview,stroke.line,0,true)
 }
 function draw(line,start){
  if(!start){rebuild();render();return}
  if(preview)render(trace(preview,line,start,true))
 }
 function cancelStroke(){
  const s=state(),st=s?.stroke
  if(!st?.peer)return false
  s.stroke=null
  if(board.hasPointerCapture(st.id))board.releasePointerCapture(st.id)
  rebuild();return true
 }
 function stop(){
  if(!target)return
  target=preview=null;banner.hidden=true
  for(const button of root.querySelectorAll('.peerErase[aria-pressed=true]')){
   button.setAttribute('aria-pressed','false');button.textContent='擦这层'
  }
  render()
 }
 banner.querySelector('button').onclick=()=>setTool(false)
 root.querySelector('.ownLayers').addEventListener('click',()=>{if(target&&!state()?.stroke)setTool(false)},true)
 function finish(line){
  if(!resolve()||!eraseStroke(line)){
   notify('这笔未提交，请检查权限或缩短笔迹');rebuild();render();return
  }
  const requestId=newLayerKey()
  const timeout=setTimeout(()=>settle(requestId,'暂未收到对方确认，请检查连接'),10000)
  pending.set(requestId,{target,line,timeout})
  post('eraseRequest',{target:target.user,layerId:target.layerId,permit:target.permit,requestId,line})
  tip(state().people.get(target.user)?.temp?'正在等待对方抬笔…':'正在同步协作擦除…')
 }
 function settle(id,error){
  const request=pending.get(id)
  if(!request)return
  clearTimeout(request.timeout);pending.delete(id)
  if(error)notify(error)
  tip(error||'协作擦除已同步 · 由图层主人撤销')
  rebuild();render()
 }
 // Keep the owner's current stroke atomic. Short overlaps wait for pen-up.
 // Recheck the exact grant, presence and room policy before each append.
 function drain(){
  clearTimeout(retry)
  const s=state()
  while(inbox.length){
   const {m,line,deadline}=inbox[0],owner=s.people.get(me)
   const l=erasableLayer(owner.layers,m.layerId,m.permit)
   const eligible=l&&line&&!s.room.paused&&!s.room.zones?.length&&!s.bc.closed&&
    s.people.get(m.user)?.time&&allowed(m.user)&&allowed(me)&&performance.now()<deadline
   if(eligible&&s.stroke){retry=setTimeout(drain,40);return}
   inbox.shift()
   if(!eligible||!writable()){
    post('eraseDeclined',{target:m.user,requestId:m.requestId});continue
   }
   trace(l,line);l.lines.push(line);l.redo=[]
   persist(true,undefined,{index:owner.layers.indexOf(l),eraseId:m.requestId})
   render();notify(nick(m.user)+' 擦除了「'+l.name+'」，可选中该层撤销')
  }
 }
 function receive(m){
  if(m.kind==='eraseDenied'){
   if(pending.get(m.requestId)?.target.user===m.user)
    settle(m.requestId,m.busy?'对方正忙或权限已变，这笔未擦除':'对方离线或权限已变，这笔未擦除')
   return true
  }
  if(m.kind!=='eraseRequest')return false
  if(inbox.length>=24){
   post('eraseDeclined',{target:m.user,requestId:m.requestId});return true
  }
  inbox.push({m,line:eraseStroke(m.line),deadline:performance.now()+2000})
  drain()
  return true
 }
 function committed(m){
  if(m.eraseId&&pending.get(m.eraseId)?.target.user===m.user)settle(m.eraseId)
  else if(target?.user===m.user&&preview){rebuild();render()}
 }
 function reset(){
  for(const r of pending.values())clearTimeout(r.timeout)
  pending.clear();overrides.clear();clearTimeout(timer);clearTimeout(retry);inbox.length=0
  target=preview=null;banner.hidden=true;notice.textContent=''
  base='normal';fade=30;$('peerFade').value=30;$('peerPercent').value='30%'
 }
 return {view,card,refresh,access,stop,draw,cancelStroke,finish,receive,committed,reset,
  active:()=>!!target,ready:()=>!!resolve(),waiting:()=>pending.size>0||inbox.length>0}
}
