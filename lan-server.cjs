// Run with Node 22+. One temporary room, local control plane, explicit LAN opt-in.
const http=require('node:http'),os=require('node:os'),fs=require('node:fs'),path=require('node:path')
const {randomUUID,randomBytes,randomInt}=require('node:crypto')
const loop='127.0.0.1',port=Number(process.env.TEA_PORT||17836)
const token=()=>randomBytes(24).toString('hex')
const ips=()=>Object.entries(os.networkInterfaces()).flatMap(([name,v])=>v.filter(a=>a.family==='IPv4'&&!a.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)).map(a=>({name,ip:a.address})))
const assets=new Map()
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8')
 .replace('<header>','<link rel="stylesheet" href="lan-room.css"><link rel="stylesheet" href="guess.css"><header>')
 .replace('<script src="live.js">','<script src="lan-room.js"></script><script src="lan-layers.js"></script><script src="guess-list.js"></script><script src="guess-lobby.js"></script><script src="guess.js"></script><script src="lan.js"></script><script src="live.js">')
for(const name of [...Array.from(html.matchAll(/(?:href|src)="([\w.-]+)"/g),m=>m[1]),'spring.png']){
 const type={js:'text/javascript',css:'text/css',jpeg:'image/jpeg',png:'image/png'}[name.split('.').at(-1)]
 if(type)assets.set('/'+name,[type,fs.readFileSync(path.join(__dirname,name))])
}
assets.set('/',['text/html; charset=utf-8',html])
const room={id:String(randomInt(100000,1000000)),live:randomUUID(),name:'黑骑舞 · 局域网茶会',owner:null}
const peers=new Map(),rows=new Map()
const gallery=require('./room-gallery.cjs')()
let remote,address='',code='',changing=false,epoch=0
const inviteQR=require('./invite-qr.cjs')
let qr=null,external=false,hits=0
const info=()=>({address,code,ips:ips(),port,qr,hits,external,
 guests:[...peers.values()].filter(p=>!p.local&&p.active).length})
const labels=()=>Object.fromEntries([...peers.values()].map(p=>[p.id,p.nick]))
const blocked=id=>room.blocked?.includes(id)||room.locked&&room.owner!==id&&!room.admit?.includes(id)
const writable=p=>p.id===room.owner||!p.watch&&!room.paused&&!room.viewers?.includes(p.id)
const fail=t=>{throw new Error(t)}
const {firstLanLayer,erasableLayer,eraseStroke,validLayerKey}=require('./lan-layers.js')
function enqueue(p,m,bytes=Buffer.byteLength(JSON.stringify(m))){
 if(!p?.active||p.reset)return
 p.size+=bytes
 if(p.size>36*1024*1024||p.out.length>=4000){p.out=[];p.reset=true;return}
 p.out.push({id:++p.next,m,bytes,queued:Date.now()})
}
function broadcast(m,except){
 const bytes=Buffer.byteLength(JSON.stringify(m))
 for(const p of peers.values())if(p!==except)enqueue(p,m,bytes)
}
function leave(p){
 if(p.active)broadcast({kind:'bye',user:p.id},p)
 p.active=false;p.out=[];p.size=0
}
setInterval(()=>{
 const now=Date.now()
 if(remote&&!changing&&!ips().some(a=>a.ip===address))toggle('').catch(()=>{})
 for(const p of peers.values()){
  if(p.active&&now-p.time>30000)leave(p)
  if(p.local&&remote&&!changing&&now-p.time>60000)toggle('').catch(()=>{})
 }
},3000).unref()
function join(d,local){
 let p=peers.get(d.ticket)
 if(p?.local!==local)p=null
 if(!local&&(!p||p.epoch!==epoch)&&(!code||d.code!==code))fail('邀请码不正确或已关闭')
 if(!local&&!room.owner)fail('请等房主进入画室')
 if(!p&&local)p=[...peers.values()].find(x=>x.local)
 if(!p){
  if(room.locked||peers.size>=16)fail('已锁房或参与人数达到上限')
  const nick=String(d.nick||'').trim().slice(0,14)
  if(!nick||[...peers.values()].some(x=>x.nick===nick))fail('请换一个未使用的昵称')
  p={nick,id:randomUUID(),ticket:token(),local}
  peers.set(p.ticket,p)
  if(local)room.owner=p.id
 }
 if(blocked(p.id))fail('已被移出或房间已锁')
 Object.assign(p,{session:token(),epoch,active:true,time:Date.now(),watch:!local&&!!d.watch,out:[],next:0,last:0,size:0,reset:false,gameError:null})
 return {ticket:p.ticket,session:p.session,id:p.id,room,labels:labels(),rows:[...rows.values()],watch:p.watch,gallery:gallery.summary()}
}
function limits(id,record){
 if(!record||!Array.isArray(record.layers)||record.layers.length>6||!Number.isInteger(record.index)||!record.layers[record.index])fail('图层无效')
 let bytes=0,count=0
 for(const [key,value] of rows)if(key!==id){bytes+=value.size||0;count+=value.layers.length}
 if(count+record.layers.length>64||bytes+record.size>31*1024*1024)fail('工程接近上限，请导出后开启新会话')
}
function checkLine(line){
 if(!line||typeof line!=='object')fail('无效笔迹')
 if(typeof line.stamp==='string'||typeof line.raster==='string')return
 if(!Array.isArray(line.pts)||line.pts.length<2||line.pts.length%2||line.pts.length>3000000||!line.pts.every(Number.isFinite))fail('无效坐标')
 if(!line.transform&&(!Number.isFinite(line.size)||line.size<=0||line.size>90))fail('无效笔宽')
}
// A peer can request one round eraser stroke. Only the layer owner can append
// to their row. Check again on delivery, after processing the owner's batch.
const byId=id=>[...peers.values()].find(p=>p.id===id)
const game=require('./room-guess.cjs')({lookup(id){
 const p=byId(id)
 if(!p)return null
 return {id,nick:p.nick,time:p.time,active:p.active,reset:p.reset,blocked:!!blocked(id),
  restricted:!!(p.watch||room.viewers?.includes(id)||room.zones?.length&&!room.zones.includes(id))}
}})
const canShare=p=>p?.active&&!p.reset&&!blocked(p.id)&&writable(p)&&Date.now()-p.time<30000
function mayErase(from,to,m){
 return from!==to&&!room.paused&&!room.zones?.length&&canShare(from)&&canShare(to)&&
  erasableLayer(rows.get(to.id)?.layers,m.layerId,m.permit)
}
function refuse(p,owner,requestId,busy=false){
 enqueue(p,{kind:'eraseDenied',user:owner,requestId,busy})
}
function message(p,m){
 const {kind}=m,id=p.id
 if(kind==='bye'){leave(p);return}
 if(kind==='game'){
  game.tick(room)
  const error=game.action(p,m,room)
  if(error)p.gameError=error
  return
 }
 if(kind==='policy'){
  if(id!==room.owner||!m.room)return
  for(const key of ['zones','rects','admit','viewers','blocked','locked','paused','festival'])room[key]=m.room[key]
  broadcast({kind,user:id,room:{...room}},p)
  return
 }
 if(kind==='lesson'&&id!==room.owner)return
 if(kind==='eraseRequest'){
  const {target,requestId,layerId,permit}=m,owner=byId(target)
  if(!validLayerKey(requestId))return
  const line=mayErase(p,owner,m)&&eraseStroke(m.line)
  if(!line)return refuse(p,target,requestId)
  enqueue(owner,{kind,user:id,requestId,layerId,permit,line})
  return
 }
 if(kind==='eraseDeclined'){
  if(validLayerKey(m.requestId))refuse(byId(m.target),id,m.requestId,true)
  return
 }
 if(!['hello','sync','ping','ask','role','lesson','muse','chat','cursor','hide','cancel','begin','part','commit','finish'].includes(kind))return
 if(kind==='role')p.watch=!p.local&&!!m.watch
 const drawing=['commit','finish','begin','part'].includes(kind)
 if(drawing&&(!writable(p)||room.zones?.length&&!room.zones.includes(id))){
  if(kind==='finish'||kind==='commit')p.reset=true
  return
 }
 if(kind==='part'&&(!Array.isArray(m.pts)||m.pts.length>50000||!m.pts.every(Number.isFinite)))return
 if(kind==='begin')checkLine(m.line)
 if(kind==='chat'&&(typeof m.text!=='string'||m.text.length>300))return
 const msg={...m,user:id,watch:p.watch}
 delete msg.room
 if(kind==='sync'||kind==='hello'){
  msg.record=rows.get(id)
  if(!writable(p))delete msg.live;else if(msg.live)checkLine(msg.live)
 }else if(kind==='commit'||kind==='finish'){
  const old=rows.get(id),rev=kind==='commit'?m.record.rev:m.rev
  if(rev!==(old?.rev||0)+1){p.reset=true;return}
  if(kind==='commit'){
   const r=m.record
   if(!Array.isArray(r.layers)||!r.layers.length||r.layers.length>6||!r.layers.every(l=>Array.isArray(l.lines))||!r.layers[r.index])fail('图层无效')
   const ids=new Set()
   for(const l of r.layers){
    if(l.layerId!==undefined){
     if(!validLayerKey(l.layerId)||ids.has(l.layerId))fail('图层编号无效')
     ids.add(l.layerId)
    }
    if(l.permit!=null&&(!validLayerKey(l.permit)||!l.layerId))fail('图层授权无效')
    for(const op of l.lines)checkLine(op)
   }
   msg.record={...r,user:id,room:room.live,size:Buffer.byteLength(JSON.stringify(r))}
   limits(id,msg.record);rows.set(id,msg.record)
  }else{
   const r=old||{room:room.live,user:id,layers:[{name:'图层 1',layerId:firstLanLayer,visible:true,lines:[]}]}
   if(!Number.isInteger(m.index)||!r.layers[m.index]||!m.line)fail('笔迹无效')
   checkLine(m.line)
   const size=(r.size||200)+Buffer.byteLength(JSON.stringify(m.line))+1
   limits(id,{...r,index:m.index,size})
   r.size=size
   r.layers[m.index].lines.push(m.line);r.rev=rev
   if(validLayerKey(m.eraseId)&&Number.isInteger(m.activeIndex)&&r.layers[m.activeIndex])r.index=m.activeIndex
   else{r.index=m.index;delete msg.eraseId;delete msg.activeIndex}
   rows.set(id,r)
  }
 }else delete msg.record
 // Isolate queued snapshots from subsequent layer appends.
 broadcast(msg.record?structuredClone(msg):msg,p)
}
function sessionPeer(d,local){
 const p=peers.get(d.ticket)
 if(!p||p.local!==local||p.session!==d.session||!local&&p.epoch!==epoch)fail('会话已变化，请重新加入')
 if(blocked(p.id)){leave(p);fail('房间已锁或你已被移出')}
 return p
}
function poll(d,local){
 const p=sessionPeer(d,local)
 if(!p.active||p.reset)return {reset:true}
 p.time=Date.now()
 if(d.seq===p.last+1){
  for(const m of d.batch)message(p,m)
  p.last=d.seq
 }
 if(p.last!==d.seq||p.reset)return {reset:true}
 while(p.out.length&&p.out[0].id<=d.ack)p.size-=p.out.shift().bytes
 const pending=p.out.slice(0,500),messages=[]
 for(const entry of pending){
  const m=entry.m
  if(m.kind==='eraseRequest'&&(entry.expired||Date.now()-entry.queued>6000||!mayErase(byId(m.user),p,m))){
   if(!entry.expired)refuse(byId(m.user),p.id,m.requestId)
   entry.expired=true
  }else messages.push(m)
 }
 game.tick(room)
 const update=game.view(p,p.gameError?{}:d.game||{})
 if(p.gameError){update.error=p.gameError;delete p.gameError}
 return {ack:pending.at(-1)?.id??d.ack,messages,labels:labels(),gallery:gallery.summary(),game:update}
}
const listen=(server,ip)=>new Promise((ok,no)=>{
 server.once('error',no)
 server.listen(port,ip,()=>{server.off('error',no);ok()})
})
async function toggle(ip){
 if(changing)fail('正在切换')
 changing=true
 try{
  if(!ip){
   const old=remote;remote=null;address=code='';qr=null;hits=0;external=false;epoch++
   for(const p of peers.values())if(!p.local)leave(p)
   if(old){old.close();old.closeAllConnections()}
  }else{
   if(remote||!ips().some(a=>a.ip===ip))fail('请选择可用的本机局域网地址')
   const srv=make(ip)
   await listen(srv,ip)
   remote=srv;address=ip;code=randomBytes(6).toString('hex').toUpperCase()
   qr=inviteQR('http://'+ip+':'+port+'/#tea='+code)
  }
  return info()
 }finally{changing=false}
}
function make(ip){
 const local=ip===loop
 return http.createServer({maxHeaderSize:8192,requestTimeout:15000},async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  const host=ip+':'+port
  if(req.headers.host!==host||!local&&ip!==address){res.writeHead(403);return res.end()}
  if(req.method==='GET'&&assets.has(req.url)){
   if(!local&&req.url==='/'){
    hits++
    if(!Object.values(os.networkInterfaces()).flat().some(a=>a.address===req.socket.remoteAddress))external=true
   }
   const [type,body]=assets.get(req.url)
   res.writeHead(200,{'Content-Type':type});return res.end(body)
  }
  if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json'){
   res.writeHead(404);return res.end()
  }
  res.setHeader('Content-Type','application/json')
  try{
   const chunks=[];let len=0
   const maxBytes=req.url==='/game-story'?2048:req.url==='/gallery'?(local?8*1024*1024:2048):36*1024*1024
   for await(const chunk of req){len+=chunk.length;if(len>maxBytes)fail('数据过大');chunks.push(chunk)}
   const d=JSON.parse(Buffer.concat(chunks).toString())
   let result
   if(req.url==='/join')result=join(d,local)
   else if(req.url==='/poll')result=poll(d,local)
   else if(req.url==='/gallery'||req.url==='/game-story'){
    const p=sessionPeer(d,local)
    if(!p.active||p.reset||Date.now()-p.time>30000)fail('请重新进入画室')
    result=req.url==='/game-story'?game.story(d):gallery.handle(p,d,room,labels())
   }
   else if(local&&req.url==='/info')result=info()
   else if(local&&req.url==='/toggle')result=await toggle(d.ip)
   else fail('请求不可用')
   res.end(JSON.stringify(result))
  }catch(e){res.end(JSON.stringify({error:e.message.slice(0,90)}))}
 })
}
if(require.main===module){
 const main=make(loop)
 listen(main,loop).then(async()=>{
  if(process.argv.includes('--check')){
   try{const response=await fetch('http://127.0.0.1:'+port+'/');if(!(await response.text()).includes('src=\"lan.js\"'))throw Error('LAN entry');console.log('LOCAL ENTRY OK',port)}finally{main.close();main.closeAllConnections()}
   return
  }
  if(process.argv.includes('--open'))require('node:child_process').spawn('explorer.exe',['http://127.0.0.1:'+port+'/'],{windowsHide:true});console.log('黑骑舞 · 打开 http://127.0.0.1:'+port+'/ 进入房主页面。默认仅本机。关闭此窗口停止联机。')}).catch(e=>{console.error(e.message);process.exitCode=1})
}
module.exports={make,listen,toggle,info}
