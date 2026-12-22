'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const startRoom = require('./room-test-helper.cjs')
const zlib = require('node:zlib')

// A real canvas-sized grayscale PNG, generated in memory, with no user drawings.
function png() {
  function chunk(tag, body) {
    const data = Buffer.concat([Buffer.from(tag), body])
    const result = Buffer.alloc(data.length+8)
    result.writeUInt32BE(body.length)
    data.copy(result,4)
    result.writeUInt32BE(zlib.crc32(data),data.length+4)
    return result
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(1440); header.writeUInt32BE(900,4); header[8]=8
  const file = Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',zlib.deflateSync(Buffer.alloc(1441*900))),chunk('IEND',Buffer.alloc(0))])
  return 'data:image/png;base64,'+file.toString('base64')
}

test('gallery validates PNG, artist names and capacity, and is ephemeral', () => {
  const make = require('./room-gallery.cjs'), g = make()
  const publish = {action:'publish',image:png(),artists:['画友']}
  const add = data => g.handle({id:'a',local:true},data,{owner:'a',name:'茶会'},{a:'画友'})
  assert.throws(()=>add({...publish,image:'data:image/png;base64,aaaa'}),/快照/)
  assert.throws(()=>add({...publish,artists:['其他人']}),/署名/)
  for(let i=0;i<8;i++)add(publish)
  assert.throws(()=>add(publish),/8 幅/)
  assert.equal(g.summary().count,8)
  assert.equal(make().summary().count,0)
})

test('host and spectator share the gallery and chat while drawing obeys room policy', async t => {
  const {h,join,send,code}=await startRoom(t)
  const s=await join(false,{nick:'新手',watch:true,code})
  assert.equal(s.watch,true)
  assert.match((await send(false,'gallery',{action:'list'})).error,/会话/)
  assert.match((await send(false,'gallery',{action:'list',ticket:h.ticket,session:h.session})).error,/会话/)
  const line={pts:[1,2,3,4],size:4}
  await s.poll({kind:'begin',line},{kind:'chat',text:'围观 🍵'})
  const {messages}=await h.poll({kind:'finish',line,rev:1,index:0})
  assert.deepEqual(messages.map(m=>m.kind),['chat'])
  assert.equal(messages[0].text,'围观 🍵')
  assert.match((await s.api('publish')).error,/房主/)
  const image=png(),name='<画友> 的第一幅画'
  const result=await h.api('publish',{name,image,artists:['房主']})
  const {id}=result.items[0]
  assert.equal(result.items[0].name,name)
  assert.ok(!('image' in result.items[0]))
  const update=await s.poll({kind:'role',watch:false},{kind:'finish',rev:1,index:0,line})
  assert.deepEqual(update.gallery,{version:1,count:1})
  assert.deepEqual((await h.poll({kind:'policy',room:{viewers:[s.id]}})).messages.map(m=>m.kind),['role','finish'])
  await s.poll({kind:'role',watch:false},{kind:'begin',line})
  assert.deepEqual((await h.poll({kind:'policy',room:{paused:true}})).messages.map(m=>m.kind),['role'])
  await s.poll({kind:'begin',line})
  assert.equal((await h.poll()).messages.length,0)
  const late=await join(false,{nick:'迟到的朋友',code})
  assert.equal((await late.api('read',{id})).image,image)
  assert.match((await s.api('withdraw',{id})).error,/房主/)
  assert.equal((await h.api('withdraw',{id})).count,0)
  assert.match((await s.api('read',{id})).error,/撤下/)
  assert.deepEqual((await late.poll()).gallery,{version:2,count:0})
  await join(false,{ticket:s.ticket})
  assert.match((await s.api('list')).error,/会话/)
  await h.poll({kind:'policy',room:{blocked:[late.id]}})
  assert.match((await late.api('list')).error,/移出/)
  const restored=await send(true,'join',{ticket:h.ticket})
  assert.equal(restored.rows.length,2)
})
