// 本机体验。账号、房间和作品都在同一浏览器中，不能用于真实身份认证。
const modal=$('modal'), profiles='tea.person.', roomsKey='tea.room.'
let me='',pending='',currentRoom='',originPage='lobby'
const read=k=>JSON.parse(localStorage.getItem(k)||'null')
const keys=p=>Object.keys(localStorage).filter(k=>k.startsWith(p))
const person=()=>read(profiles+me)
function sync(){
 prefix=me?'tea.art.'+me+'.':'tea.sketch.'
 $('account').textContent=me?person().icon+' '+person().nick:'登录 / 注册'
 $('guestHint').textContent=me?'当前社员的本地作品 · 退出后可看访客作品':'本机访客作品 · 登录后可看个人画册'
 const list=$('roomList');list.replaceChildren()
 for(const k of keys(roomsKey).sort()){
  const r=read(k),row=document.createElement('article'),name=document.createElement('strong')
  name.textContent=r.name
  const code=document.createElement('small');code.textContent=(r.locked?'已锁 · ':'')+(r.live?'本机合绘 · ':'单机 · ')+'房号 '+r.id
  const enter=document.createElement('button');enter.textContent='进入 →';enter.onclick=()=>roomDialog('join',r.id)
  row.append(name,code,enter)
  if(r.owner===me){
   const del=document.createElement('button');del.textContent='解散'
   del.onclick=()=>{if(confirm('解散房间并删除房内画布？个人画册不受影响。')){if(read(k)?.owner!==me||read(k)?.live!==r.live)return sync();localStorage.removeItem(k);sync();collab.purge(r).catch(()=>alert('合绘缓存未能清理。'))}}
   row.append(del)
  }
  list.append(row)
 }
}
function popup(title,body,action,submit,other='',swap){
 modal.innerHTML='<button class="close" aria-label="关闭">×</button><h2>'+title+'</h2><form>'+body+'<p role="alert" class="error"></p><div class="line"><button type="button" class="switch">'+other+'</button><button class="primary">'+action+'</button></div></form>'
 modal.querySelector('.close').onclick=()=>modal.close()
 const alt=modal.querySelector('.switch');alt.hidden=!other;alt.onclick=swap
 const f=modal.querySelector('form')
 window.guide?.form(f.elements.pw?(f.elements.pw.autocomplete==='new-password'||title==='注册本地社员'?'register':'login'):(f.elements.namedItem('name')?'create':'join'))
 f.onsubmit=async e=>{
  e.preventDefault()
  const submitBtn=f.querySelector('.primary');submitBtn.disabled=true
  try{await submit(Object.fromEntries(new FormData(f)),f)}
  catch(err){f.querySelector('.error').textContent=err instanceof Error?'本地存储或浏览器功能受限，请检查空间与权限。':String(err);window.guide?.error(f)}
  finally{submitBtn.disabled=false}
 }
 if(!modal.open)modal.showModal()
 f.querySelector('input').focus()
}
const nickField='<label>社员昵称<input name="nick" required maxlength="14" placeholder="例如 小晴"></label>'
async function digest(secret,salt){
 const enc=new TextEncoder()
 const material=await crypto.subtle.importKey('raw',enc.encode(secret),'PBKDF2',false,['deriveBits'])
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:600000,hash:'SHA-256'},material,256)
 return btoa(String.fromCharCode(...new Uint8Array(bits)))
}
function auth(reg=false){
 popup(reg?'注册本地社员':'社员登录','<p>仅在此浏览器体验，请使用测试密码。'+(pending?'登录后继续操作房间。':'访客作品保留在访客画册。')+'</p>'+nickField+'<label>测试密码<input type="password" name="pw" autocomplete="off" required minlength="6" maxlength="80" placeholder="至少 6 位"></label>',reg?'注册并登录':'登录',async({nick,pw},form)=>{
  nick=nick.trim()
  if(!nick)throw '请输入昵称'
  let id=keys(profiles).find(k=>read(k).nick===nick)?.slice(profiles.length)
  if(reg&&id)throw '昵称已注册，请直接登录'
  if(!reg&&!id)throw '未找到此本地社员，请先注册'
  if(reg)id=crypto.randomUUID()
  const hash=await digest(pw,id)
  if(!modal.open||!form.isConnected)return
  if(reg)localStorage.setItem(profiles+id,JSON.stringify({nick,hash,icon:'🐱',bio:''}))
  else if(read(profiles+id).hash!==hash)throw '密码不正确'
  me=id;modal.close();sync()
  const next=pending;pending=''
  if(next)next();else {profile();window.guide?.profileNote(reg?'欢迎入社，'+nick+'！来挑个头像吧。':'欢迎回来，'+nick+'！今天也一起画画吧。')}
 },reg?'已有账号，去登录':'注册本地社员',()=>auth(!reg))
}
function profile(){
 if(!show('profile'))return
 const p=person(),f=$('edit')
 $('badge').textContent=p.icon
 f.elements.nick.value=p.nick;f.elements.bio.value=p.bio;f.elements.icon.value=p.icon
 $('stats').textContent='本地作品 '+keys(prefix).length+' 幅　·　创建房间 '+keys(roomsKey).filter(k=>read(k).owner===me).length+' 个'
 $('result').textContent='';window.guide?.profileNote('这里可以换头像，也可以写下你喜欢的画风。','study')
}
$('edit').onsubmit=e=>{
 e.preventDefault()
 const p=Object.fromEntries(new FormData(e.target));p.nick=p.nick.trim()
 if(!p.nick||keys(profiles).some(k=>k!==profiles+me&&read(k).nick===p.nick))return $('result').textContent='请填写未被使用的昵称'
 try{localStorage.setItem(profiles+me,JSON.stringify({...person(),...p}));sync();profile();$('result').textContent='已保存，请使用新昵称登录。';window.guide?.profileNote('名片收好啦！')}
 catch{$('result').textContent='保存失败，请检查本地空间。'}
}
$('logout').onclick=()=>{me='';sync();show('lobby');window.guide?.home('已退出登录，下次见！')}
$('account').onclick=()=>{
 if(me)return profile()
 if(!show('lobby'))return
 pending='';auth()
}
function roomDialog(mode,id='',watch=false){
 if(!me){pending=()=>roomDialog(mode,id,watch);auth();return}
 const create=mode==='create'
 popup(create?'创建社团房间':'加入社团房间','<p>同一浏览器的多个窗口可用不同账号合绘。体验口令为 2468。</p>'+(create?'<label>房间名<input name="name" maxlength="18" required placeholder="周五晚茶绘"></label><label>模式<select name="mode"><option value="live">本机合绘 · 个人图层与聊天</option><option value="solo">单机工作台 · 手动保存</option></select></label>':'<label>六位房号<input name="id" inputmode="numeric" pattern="[0-9]{6}" required></label><label>本机合绘身份<select name="watch"><option value="no">绘画社员</option><option value="yes">只读观众</option></select></label>')+'<label>社团口令<input type="password" name="pass" autocomplete="off" required inputmode="numeric"></label>','进入画室',async data=>{
  if(data.pass!=='2468')throw '体验口令不正确'
  let room
  if(create){
   if(!data.name.trim())throw '请填写房间名'
   do{id=String(100000+Math.floor(Math.random()*900000))}while(read(roomsKey+id))
   room={name:data.name.trim(),owner:me,id,live:data.mode==='solo'?null:crypto.randomUUID()}
   localStorage.setItem(roomsKey+id,JSON.stringify(room));sync()
  }else room=read(roomsKey+data.id)
  if(!room)throw '本机未找到该房号'
  if(room.live)return collab.enter(room,data.watch==="yes")
  const doc=await paint.decode(room)
  if(!modal.open)return
  modal.close();openStudio(room.name,null,doc,room.id)
 })
 if(!create){modal.querySelector('[name=id]').value=id;modal.querySelector('[name=watch]').value=watch?'yes':'no'}
}
$('create').onclick=()=>roomDialog('create')
$('join').onclick=()=>roomDialog('join')
try{sync()}catch{$('account').disabled=$('create').disabled=$('join').disabled=true;$('account').textContent='存储受限'}
