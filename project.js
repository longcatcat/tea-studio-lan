// HQW v1: ASCII signature, little-endian header length, UTF-8 metadata, PNG layers.
(()=>{
 const magic='HQW1',encode=new TextEncoder(),decode=new TextDecoder('utf-8',{fatal:true})
 const file=$('projectFile')
 const valid=condition=>{if(!condition)throw new Error('invalid project')}
 async function hash(blob){
  const bytes=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
 }
 async function pack(){
  const doc=paint.snapshot(),parts=[]
  const head={name:$('title').value.trim()||'未命名作品',width:canvas.width,height:canvas.height,index:doc.index,layers:[]}
  for(const {name,visible,locked,opacity,clip,alphaLock,blend,bitmap} of doc.layers){
   const src=await paint.png(bitmap)
   parts.push(src)
   head.layers.push({name,visible,locked,opacity,clip,alphaLock,blend,length:src.size,hash:await hash(src)})
  }
  const meta=encode.encode(JSON.stringify(head)),length=new DataView(new ArrayBuffer(4))
  length.setUint32(0,meta.length,true)
  return new Blob([magic,length.buffer,meta,...parts],{type:'application/octet-stream'})
 }
 async function unpack(f){
  valid(f.size>=10&&f.size<=96*1024*1024)
  const first=await f.slice(0,8).arrayBuffer()
  valid(decode.decode(first.slice(0,4))===magic)
  let start=8+new DataView(first).getUint32(4,true)
  valid(start<65544&&start<f.size)
  const meta=JSON.parse(decode.decode(await f.slice(8,start).arrayBuffer()))
  const {name,width,height,index,layers}=meta
  valid(typeof name==='string'&&name.length<=32&&paint.validSize(width,height))
  valid(Array.isArray(layers)&&layers.length>0&&layers.length<=12&&Number.isInteger(index)&&index>=0&&index<layers.length)
  const checked=[]
  for(const layer of layers){
   const {name,visible,locked,opacity,length,hash:expected}=layer
   valid(typeof name==='string'&&name.length<=20&&typeof visible==='boolean'&&typeof locked==='boolean')
   valid(Number.isInteger(opacity)&&opacity>=0&&opacity<=100)
   valid(Number.isInteger(length)&&length>=33&&start+length<=f.size)
   const src=f.slice(start,start+length,'image/png');start+=length
   const h=new DataView(await src.slice(0,24).arrayBuffer())
   valid(h.getUint32(0)===0x89504e47&&h.getUint32(4)===0x0d0a1a0a&&h.getUint32(8)===13&&h.getUint32(12)===0x49484452)
   valid(h.getUint32(16)===width&&h.getUint32(20)===height&&await hash(src)===expected)
   const {clip=false,alphaLock=false,blend='source-over'}=layer
   valid(typeof clip==='boolean'&&(!clip||checked.length>0)&&typeof alphaLock==='boolean'&&typeof blend==='string'&&Object.hasOwn(paint.modes,blend))
   checked.push({name,visible,locked,opacity,clip,alphaLock,blend,src})
  }
  valid(start===f.size)
  return {name,doc:await paint.decode({index,width,height,layers:checked})}
 }
 $('projectOut').onclick=async()=>{
  if(pointer!==null)return
  const name=$('title').value.trim()||'未命名作品'
  $('projectOut').disabled=true
  try{
   const url=URL.createObjectURL(await pack()),link=document.createElement('a')
   link.download=name.replace(/[\\/:*?"<>|]/g,'_')+'.hqw'
   link.href=url;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
  }catch{alert('工程导出失败，请先保存到本地画册。')}
  finally{$('projectOut').disabled=false}
 }
 $('projectIn').onclick=$('albumIn').onclick=()=>{if(pointer===null)file.click()}
 file.onchange=async()=>{
  const f=file.files[0];file.value=''
  if(!f)return
  const before=epoch
  $('projectIn').disabled=$('albumIn').disabled=true
  try{
   const result=await unpack(f)
   if(epoch!==before||pointer!==null)return
   if(!studio.hidden&&!confirm('将以独立作品打开工程，离开当前画布。继续吗？'))return
   const id=prefix+Date.now()+'-'+crypto.randomUUID()
   openStudio(result.name,id,result.doc)
   if(key===id)paint.change()
  }catch{alert('无法打开此工程。请选择完整的黑骑舞 .hqw 文件（最多 419 万像素、12 层）。')}
  finally{$('projectIn').disabled=$('albumIn').disabled=false}
 }
 $('tolerance').oninput=()=>$('tolValue').value=$('tolerance').value
})()

