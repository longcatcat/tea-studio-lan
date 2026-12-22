'use strict'
const assert = require('node:assert/strict')
const http = require('node:http')
const os = require('node:os')
const {once} = require('node:events')

module.exports=async function startRoom(t){
  const loop='127.0.0.1', guestIP='192.168.111.11'
  const lan=require('./lan-server.cjs')
  const port=lan.info().port
  const host=lan.make(loop)
  host.listen(0,loop)
  await once(host,'listening')
  t.after(async()=>{await lan.toggle('');host.close();host.closeAllConnections()})
  // Exercise the normal guest listener without binding a network interface.
  t.mock.method(os,'networkInterfaces',()=>({test:[{family:'IPv4',internal:false,address:guestIP}]}))
  const listen=http.Server.prototype.listen
  let guest
  t.mock.method(http.Server.prototype,'listen',function(p,ip,cb){
    assert.equal(ip,guestIP)
    guest=this
    return listen.call(this,0,loop,cb)
  })
  const send=(local,route,data={})=>new Promise((resolve,reject)=>{
    const addr=(local?loop:guestIP)+':'+port
    const req=http.request({host:loop,port:(local?host:guest).address().port,path:'/'+route,method:'POST',
      headers:{Host:addr,Origin:'http://'+addr,'Content-Type':'application/json'}},res=>{
      let body=''
      res.setEncoding('utf8')
      res.on('data',b=>{body+=b})
      res.on('end',()=>{
        try {assert.equal(res.statusCode,200);resolve(JSON.parse(body))}
        catch(e){reject(e)}
      })
    })
    req.on('error',reject)
    req.end(JSON.stringify(data))
  })
  const join=async(local,params)=>{
    const {ticket,session,id,watch,error}=await send(local,'join',params)
    assert.equal(error,undefined)
    let seq=0,ack=0
    const api=(action,data={})=>send(local,'gallery',{ticket,session,action,...data})
    const poll=async(...batch)=>{
      const r=await send(local,'poll',{ticket,session,seq:++seq,ack,batch})
      assert.ok(!r.error&&!r.reset)
      ack=r.ack
      return r
    }
    return {api,poll,id,watch,ticket,session}
  }
  const h=await join(true,{nick:'房主'})
  const {code}=await lan.toggle(guestIP)
  return {h,join,send,code}
}
