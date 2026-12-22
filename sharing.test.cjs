'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const startRoom=require('./room-test-helper.cjs')
const {firstLanLayer,erasableLayer,eraseStroke,peerView}=require('./lan-layers.js')
const layerId=firstLanLayer,permit='b'.repeat(32),secondId='c'.repeat(32)
const line={pts:[42,80,64,81],widths:[7,8],size:10,alpha:35,brush:'round',erase:true,lock:false,clip:null,color:'#ffee55'}
const layer={name:'授权层',layerId,permit,visible:true,opacity:80,lines:[]}
const other={...layer,name:'另一层',layerId:secondId,permit:null,lines:[]}

test('local fade preserves original alpha, clipping groups, hidden layers and brush history',()=>{
 const stack=[layer,{...other,clip:true},{...other,visible:false}]
 const before=structuredClone(stack)
 const dim=peerView(stack,()=>'dim',30)
 assert.deepEqual(dim.map(l=>l.opacity),[24,80,24])
 assert.deepEqual(dim.map(l=>l.visible),[true,true,false])
 assert.equal(peerView(stack,l=>l.clip?'dim':'normal',60)[1].opacity,48)
 const bitmap={}
 const preview=peerView(stack,()=>'normal',30,{layerId,bitmap})
 assert.equal(preview[0].bitmap,bitmap)
 assert.equal(preview[1],stack[1])
 assert.ok(peerView(stack,()=>'hide',30).every(l=>!l.visible))
 assert.deepEqual(stack,before)
})

test('only an unlocked visible layer accepts its current grant, regardless of stack order',()=>{
 for(const modification of [{permit:null},{permit:'e'.repeat(32)},{alphaLock:true},{opacity:0},{visible:false}]){
  assert.equal(erasableLayer([{...layer,...modification}],layerId,permit),null)
 }
 assert.equal(erasableLayer([layer,other],secondId,permit),null)
 assert.equal(erasableLayer([{...other,visible:false},{...layer,clip:true}],layerId,permit),null)
 assert.equal(erasableLayer([other,layer],layerId,permit),layer)
 assert.equal(erasableLayer([other],layerId,permit),null)
})

test('a shared eraser accepts only finite in-bounds round eraser samples',()=>{
 assert.deepEqual(eraseStroke(line),{...line,color:'#000000'})
 for(const bad of [{erase:false},{brush:'pencil'},{lock:true},{clip:[0,0,100,100]},
  {stamp:'image'},{raster:'pixels'},{pro:true},{transform:[]},{fill:true},
  {pts:[-1,100]},{pts:[50,901]},{pts:[Infinity,0]},{pts:[1,2,3]},{pts:[]},
  {size:0},{size:91},{alpha:0},{alpha:101},{widths:[7]},{widths:[0,8]},{widths:[7,11]}]){
  assert.equal(eraseStroke({...line,...bad}),null,JSON.stringify(bad))
 }
})

test('room relays to the owner only, checks revocation at delivery and enforces room roles',async t=>{
 const {h,code,join,send}=await startRoom(t)
 const artist=await join(false,{nick:'画友',code})
 const watcher=await join(false,{nick:'观众',watch:true,code})
 let rev=0,serial=0
 const setLayers=(...layers)=>({kind:'commit',record:{layers,index:layers.length-1,rev:++rev}})
 const policy=room=>({kind:'policy',room})
 const request=(extra={})=>({kind:'eraseRequest',target:h.id,layerId,permit,line,
  requestId:(++serial).toString(16).padStart(32,'0'),...extra})
 const only=(r,kind)=>r.messages.filter(m=>m.kind===kind)
 async function deny(p,m){
  const rejected=only(await p.poll(m),'eraseDenied')
  assert.equal(rejected.length,1)
  assert.equal(rejected[0].requestId,m.requestId)
  assert.equal(only(await h.poll(),'eraseRequest').length,0)
 }
 await h.poll(setLayers({...layer,permit:null},other))
 await deny(artist,request())
 await h.poll(setLayers(layer,other))
 await deny(watcher,request())
 await deny(artist,request({layerId:secondId}))
 await deny(artist,request({line:{...line,fill:true}}))
 await deny(artist,request({permit:'e'.repeat(32)}))
 await h.poll(policy({viewers:[artist.id]}))
 await deny(artist,request())
 await h.poll(policy({paused:true}))
 await deny(artist,request())
 await h.poll(policy({zones:[artist.id,h.id]}))
 await deny(artist,request())
 await h.poll(policy({}))
 const stale=request()
 await artist.poll(stale)
 assert.equal(only(await h.poll(setLayers({...layer,permit:null},other)),'eraseRequest').length,0)
 assert.equal(only(await artist.poll(),'eraseDenied')[0].requestId,stale.requestId)
 await h.poll(setLayers(layer,other))
 const m=request({user:watcher.id})
 await artist.poll(m)
 const requests=only(await h.poll(),'eraseRequest')
 assert.equal(requests.length,1)
 assert.equal(requests[0].user,artist.id)
 assert.deepEqual(requests[0].line,eraseStroke(line))
 assert.equal(only(await watcher.poll(),'eraseRequest').length,0)
 const before=await send(false,'join',{nick:'另一位',code})
 assert.equal(before.rows.find(r=>r.user===h.id).layers[0].lines.length,0)
 // The owner is still editing layer two while acknowledging an erasure of layer one.
 await h.poll({kind:'finish',index:0,activeIndex:1,rev:++rev,eraseId:m.requestId,line:requests[0].line})
 assert.equal(only(await artist.poll(),'finish')[0].eraseId,m.requestId)
 assert.equal(only(await watcher.poll(),'finish')[0].index,0)
 const restored=await send(true,'join',{ticket:h.ticket})
 const row=restored.rows.find(r=>r.user===h.id)
 assert.equal(row.index,1)
 assert.deepEqual(row.layers[0].lines,[eraseStroke(line)])
 assert.deepEqual(row.layers[1].lines,[])
})
