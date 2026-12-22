// Loaded only by the temporary LAN listener. The file:// edition stays independent.
window.teaLAN=(()=>{

 const local=location.hostname==='127.0.0.1'
 const scanned=!local&&/^#tea=([0-9A-F]{12})$/i.exec(location.hash)
 if(scanned)history.replaceState(null,'',location.pathname)
 const key='hqw.lan.ticket'
 let current,channel,info,roomUI,game,waiting=false
 const credential=()=>sessionStorage.getItem(key)
 async function request(route,d={}){
  const res=await fetch('/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d),signal:AbortSignal.timeout(8000)})
  if(!res.ok)throw Error('服务不可用')
  const value=await res.json()
  if(value.error)throw value.error
  return value
 }
 function cache(r){
  for(const [id,nick] of Object.entries(r.labels)){
   if(!localStorage.getItem(profiles+id))localStorage.setItem(profiles+id,JSON.stringify({nick,icon:'🎨',bio:''}))
  }
  if(r.room)localStorage.setItem(roomsKey+r.room.id,JSON.stringify(r.room))
 }
 const badge=el('span','', '连接中…');badge.id='lanStatus'
 function status(s,bad=false){badge.textContent=s;badge.style.color=bad?'#ad3044':'#057567'}
 function channelFor(){
  let stopped=false,seq=0,ack=0,batch=[],pending,delay=0,tries=0
  const {ticket,session}=current
  const bc={
   postMessage(m){
    if(stopped){if(['finish','commit'].includes(m.kind))waiting=true;return}
    if(m.kind==='policy')m.room=read(roomsKey+current.room.id)
    if(m.kind==='bye'){
     if(!pending&&!batch.length)fetch('/poll',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket,session,seq:seq+1,ack,batch:[m]})}).catch(()=>{})
     return
    }
    if(m.kind==='cursor'&&batch.at(-1)?.kind==='cursor')batch.pop()
    batch.push(structuredClone(m))
    if(['finish','commit'].includes(m.kind)){waiting=true;status('正在同步…')}
   },
   close(){stopped=true;clearTimeout(delay)},
   get closed(){return stopped},
   get busy(){return !!pending?.batch.length||batch.length>0}
  }
  async function run(){
   if(stopped)return
   let ms=65
   try{
    if(!pending){pending={ticket,session,seq:++seq,ack,batch:batch.splice(0,400),game:game.cursor()}}
    const r=await request('poll',pending)
    if(stopped)return
    if(r.reset)throw '需要重新入房同步，请先导出 PNG'
    cache(r)
    for(const data of r.messages){
     if(stopped)return
     if(data.kind==='policy')cache({labels:{},room:data.room})
     bc.onmessage({data})
    }
    if(stopped)return
    roomUI.sync(r.gallery)
    game.sync(r.game)
    ack=r.ack;pending=null;tries=0
    if(batch.length)ms=8
    waiting=batch.some(m=>m.kind==='finish'||m.kind==='commit')
    status(waiting?'正在同步…':'局域网 · 已连接')
   }catch(e){
    if(stopped)return
    game.offline()
    if(typeof e==='string'){status(e+' · 请导出后退出重进',true);bc.close();return}
    status(tries<5?'网络中断 · 自动重试中':'无法连接 · 请保存 PNG 并检查房主地址',true)
    ms=Math.min(2500,300*++tries)
   }
   delay=setTimeout(run,ms)
  }
  delay=setTimeout(run,0);channel=bc;return bc
 }
 const styles=el('style','',`
 body:not(.inLive)>header,body:not(.inLive)>main{display:none}
 body{background:#edf7f6}
 .lanStart{margin:6vh auto;padding:26px;width:min(94vw,490px);border-radius:24px;background:white;color:#213e56;box-shadow:0 16px 60px #28536a18}
 .lanStart h1{font-size:26px;margin:12px 0}
 .lanStart .banner{height:110px;border-radius:15px;background:url(spring.png) 50% 84% /302% auto}
 .lanStart small,.lanShare p,.lanStart p{font-size:14px;line-height:1.7;color:#4d687a}
 .lanStart input[type=checkbox]{width:auto;display:inline}
 .lanStart button,.lanShare button{padding:11px 17px;background:#087e80;color:white;border-radius:12px}
 dialog.lanShare{width:min(94vw,475px);max-height:94dvh;overflow:auto;padding:21px}
 dialog.lanShare::before{display:none}
 .lanShare h2{font-size:21px;margin:0 0 10px}
 .lanShare #lanQR{display:block;width:min(259px,100%);height:auto;margin:0 auto;image-rendering:pixelated;border-radius:10px}
 .lanShare #lanLink{margin:7px 0;text-align:center}
 .lanShare #lanLink code{font:15px/1.5 Consolas,monospace;letter-spacing:0}
 .lanShare #lanHealth{font-size:13px;line-height:1.6;color:#0e6f65;padding:9px 12px;background:#eff9f8;border-radius:10px;white-space:pre-line}
 .lanShare summary{cursor:pointer;font-size:14px;font-weight:bold;margin:12px 0;color:#245a74}
 .lanShare #lanClose{background:#e6f5f3;color:#107067}
 .lanShare #lanSwitch.open{background:#ad4751}
 .lanShare p{margin:8px 0}
 .lanShare #lanCaption{text-align:center;color:#176764;font-size:14px}
 #scanNote{border-radius:10px;padding:10px 12px;background:#e8f7f4;color:#116d63}
 .lanShare select,.lanShare code{display:block;width:100%;padding:10px;background:#e9f6f4;border-radius:10px;border:0;overflow-wrap:anywhere}
 .lanShare code{white-space:pre-line;user-select:all;font-size:17px}
 #lanStatus{font-size:13px;font-weight:bold}
 #liveCopy,#festPublish,#secondTab,#versionList,#snapshotNow{display:none!important}
 .lanStart [hidden],.lanShare [hidden]{display:none!important}
 .inLive .lanStart{display:none}
 `)
 document.head.append(styles)
 const start=el('section','lanStart',`<div class="banner"><span>黑骑舞动漫社 · B75 绘画分部</span></div>
 <h1>${local?'开启局域网茶会':'来画室坐坐吧'}</h1>
 <small>${local?'房主先入房，再从「画室」邀请同一网络的朋友。':'可以先看大家画，聊一聊，想动笔时再加入。'}</small>
 <form><label>临时昵称<input name="nick" maxlength="14" required placeholder="今天怎么称呼你？"></label>
 <label ${local?'hidden':''}>临时邀请码<input name="code" autocomplete="off" maxlength="16"></label>
 <fieldset class="lanChoices" ${local?'hidden':''}><legend>今天想怎么参与？</legend>
 <label><input type="radio" name="mode" value="draw" checked><span><b>一起画</b><small>用自己的图层创作</small></span></label>
 <label><input type="radio" name="mode" value="watch"><span><b>先旁观</b><small>看画、聊天、逛画廊</small></span></label></fieldset>
 <button id="lanEnter">${local?'进入房主画室':'加入合绘'}</button><p role="alert"></p></form>
 <p class="lanNote">仅限可信局域网，使用明文 HTTP，请勿填写密码或个人资料。房主关闭程序后，画室和画廊会清空，请提前保存。</p><small class="lanVersion">局域网茶会 · v2.0.0</small>`)
 document.body.append(start)
 const form=start.querySelector('form')
 form.addEventListener('change',()=>{
  if(!local)$('lanEnter').textContent=form.elements.mode.value==='watch'?'旁观入房':'加入合绘'
 })
 function fillCode(value){
  if(!value||document.body.classList.contains('inLive'))return
  $('scanNote')?.remove()
  form.querySelector('p').textContent=''
  form.elements.code.value=value[1].toUpperCase()
  const note=el('p','','已扫入邀请码 · 填写昵称即可加入')
  note.id='scanNote';form.before(note)
 }
 fillCode(scanned)
 if(!local)window.addEventListener('hashchange',()=>{
  const value=/^#tea=([0-9A-F]{12})$/i.exec(location.hash)
  if(value){history.replaceState(null,'',location.pathname);fillCode(value)}
 })
 form.elements.nick.value=sessionStorage.getItem('lanNick')||(local?'房主':'')
 form.elements.nick.readOnly=!!credential()
 const share=el('dialog','lanShare',`<h2>邀请设备合绘</h2>
 <select aria-label="选择局域网地址" id="lanIP"></select>
 <div id="lanCaption">同一 Wi-Fi 下，用手机相机扫码加入</div>
 <canvas id="lanQR" width="259" height="259" aria-label="包含临时邀请码的入房二维码" hidden></canvas>
 <p id="lanLink"></p><div id="lanHealth" role="status"></div>
 <details><summary>校园网连不上？</summary>
 <p>先确认两端都已完成校园网认证，手机连接相同 Wi-Fi。用系统相机扫描，在浏览器里打开完整的 http 地址。如果没有自动填码，手动输入面板中的邀请码。</p>
 <p>若始终没收到手机请求，检查房主网卡和地址。校园网可能限制设备互访，电脑入站规则也可能影响连接。可改用已验证的手机热点或咨询学校网管，无需关闭防火墙。</p>
 <p>切换网络前先导出工程。切换后重新开放，使用新二维码。请勿将邀请码公开转发。</p></details>
 <button id="lanSwitch">开放局域网</button> <button id="lanClose">返回画室</button>
 <p>仅限可信网络 · 明文 HTTP。关闭共享将断开来宾。</p>`)
 document.body.append(share)
 const qr=$('lanQR'),ctx=qr.getContext('2d'),health=$('lanHealth'),ip=$('lanIP'),b=$('lanSwitch')
 function clearCode(){
  qr.hidden=true;ctx.clearRect(0,0,259,259)
  $('lanCaption').hidden=true;$('lanLink').replaceChildren()
 }
 function show(data){
  const changed=data.code!==info?.code||qr.hidden
  const lost=info?.address&&!data.address
  info=data
  if(!data.address){
   clearCode()
   const chosen=ip.value
   ip.replaceChildren(...data.ips.map(a=>new Option(a.name+' · '+a.ip,a.ip)))
   if(data.ips.some(a=>a.ip===chosen))ip.value=chosen
   else ip.value=(data.ips.find(a=>/wlan|wi-fi|无线/i.test(a.name))||data.ips[0])?.ip||''
   health.textContent=!data.ips.length?'没有可用的局域网地址，请先连接 Wi-Fi。':lost?'共享已停止，请确认新地址后重新开放。':'仅本机可见。确认网卡后开放，即可生成本次邀请二维码。'
  }else{
   if(changed){
    ctx.fillStyle='white';ctx.fillRect(0,0,259,259);ctx.fillStyle='black'
    data.qr.forEach((row,y)=>{for(let x=0;x<29;x++)if(row[x]==='1')ctx.fillRect((x+4)*7,(y+4)*7,7,7)})
    qr.hidden=false;$('lanCaption').hidden=false
    const code=el('code','','')
    code.textContent='http://'+data.address+':'+data.port+'/\n邀请码　'+data.code
    $('lanLink').replaceChildren(code)
   }
   health.textContent='共享已开放 · '+data.guests+' 位来宾在线\n'+(data.external?'已收到其他设备的页面请求。'+(data.guests?'':'若未入房，请核对邀请码和昵称。'):data.hits?'仅收到本机的页面请求，等待其他设备。':'尚未收到手机请求。若扫码打不开，请展开下方排查。')
  }
  ip.hidden=!!data.address
  b.classList.toggle('open',!!data.address)
  b.textContent=data.address?'关闭局域网':'开放局域网'
  b.disabled=!data.address&&!ip.value
 }
 let sequence=0,refreshTimer
 async function control(toggle=false){
  const seq=++sequence
  clearTimeout(refreshTimer)
  if(toggle)b.disabled=true
  try{
   const data=toggle?await request('toggle',{ip:info.address?'':ip.value}):await request('info')
   if(seq!==sequence||!share.open)return
   show(data)
  }catch(e){
   if(seq!==sequence)return
   clearCode();health.textContent='无法确认共享状态，请检查房主程序和网卡。正在重试…';b.disabled=true
  }finally{
   if(seq===sequence&&share.open)refreshTimer=setTimeout(()=>control(),2000)
  }
 }
 $('lanClose').onclick=()=>share.close()
 share.onclose=()=>{sequence++;clearTimeout(refreshTimer);clearCode();info=null}
 b.onclick=()=>control(true)
 function createUI(options){
  roomUI=lanRoomUI({...options,local,api:data=>{
   if(!current||!channel||channel.closed)throw Error('连接已断开，请重新入房')
   return request('gallery',{...data,ticket:current.ticket,session:current.session})
  }})
  game=guessUI({...options,local,story:(stage,chain)=>{
   if(!current||!channel||channel.closed)throw Error('连接已断开，请重新入房')
   return request('game-story',{ticket:current.ticket,session:current.session,stage,chain})
  },send:action=>{
   if(!current||!channel||channel.closed)return false
   channel.postMessage({...action,kind:'game'});return true
  }})
  const leave=roomUI.leave
  roomUI.leave=()=>{game.leave();leave()}
  return roomUI
 }
 function setup(){
  $('liveNumber').after(badge)
  if(local)$('lanHealth').after(el('p','','房主断开超过 60 秒会关闭共享。重新开放时，新来宾也能看到这间画室里尚未撤下的作品。'))
  if(local){
   const b=el('button','soft','邀请设备');b.id='lanShare'
   badge.after(b);b.onclick=()=>{b.blur();$('lanSwitch').disabled=true;health.textContent='正在检查共享状态…';share.showModal();control()}
  }
  $('exitLive').textContent='退出画室'
  if(local)$('exitLive').addEventListener('click',()=>{
   if(!document.body.classList.contains('inLive'))request('toggle',{ip:''}).catch(()=>{})
  })
  $('liveSave').parentElement.lastElementChild.textContent='局域网 v2.0.0 · 结束前请保存作品'
  $('snapshotNow')?.closest('details')?.setAttribute('hidden','')
  form.onsubmit=async e=>{
   e.preventDefault()
   const btn=$('lanEnter'),err=form.querySelector('p')
   err.textContent='正在连接…';btn.disabled=true
   try{
    const nick=form.elements.nick.value.trim()
    current=await request('join',{nick,ticket:credential(),watch:form.elements.mode.value==='watch',code:form.elements.code.value.trim().toUpperCase()})
    cache(current);me=current.id;sessionStorage.setItem(key,current.ticket)
    sessionStorage.setItem('lanNick',current.labels[me]);form.elements.nick.readOnly=true
    waiting=false;await collab.enter(current.room,current.watch);err.textContent=''
    if(document.body.classList.contains('inLive'))roomUI.sync(current.gallery)
   }catch(e){
    err.textContent=typeof e==='string'?e:'无法连接，请检查房主程序和网络'
    if(!local&&typeof e==='string'&&e.includes('邀请码')){sessionStorage.removeItem(key);form.elements.nick.readOnly=false}
   }finally{btn.disabled=false}
  }
 }
 window.addEventListener('beforeunload',e=>{if(waiting){e.preventDefault();e.returnValue=true}})
 return {setup,createUI,channelFor,rows:()=>current.rows,waiting:()=>waiting,
  sync:()=>{if(channel)status('正在请求同步…')}}
})()
