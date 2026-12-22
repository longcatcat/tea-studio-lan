// Shared by the host's importer and the server. No bundled answers in this script.
const guessList=(()=>{
 const key=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}\p{Cf}]/gu,'')
 const letters=s=>Array.from(s.normalize('NFKC').replace(/[\s\p{P}\p{S}\p{Cf}]/gu,''))
 const clean=s=>typeof s==='string'?s.replace(/[\p{Cc}\p{Cf}]/gu,' ').trim().replace(/\s+/gu,' '):''
 const lengthOK=(n,range)=>range==='short'?n<=3:range==='long'?n>3:true
 // Slashes in typed lines are aliases. Preserve slashes in imported titles.
 function custom(rows,range='all'){
  const words=[],keys=new Set()
  if(!Array.isArray(rows)||rows.length>5000)return words
  for(const row of rows){
   const list=Array.isArray(row)?row:typeof row==='string'?row.split('/'):null
   if(!list||list.length>6||!list.length||list.some(s=>typeof s!=='string'||s.length>64))continue
   const [word,...rest]=list.map(clean)
   const aliases=[...new Set(rest.filter(s=>key(s)&&key(s)!==key(word)))]
   if(!key(word)||!lengthOK(letters(word).length,range))continue
   const ids=[word,...aliases].map(key)
   if(ids.some(id=>keys.has(id)))continue
   ids.forEach(id=>keys.add(id))
   words.push({theme:'自定义',word,aliases})
  }
  return words
 }
 function csv(text){
  const rows=[]
  let row=[],field='',quoted=false
  for(let i=0;i<text.length;i++){
   const ch=text[i]
   if(ch==='"'){
    if(quoted&&text[i+1]==='"'){field+='"';i++}
    else quoted=!quoted
   }else if(!quoted&&(ch===','||ch==='\n'||ch==='\r')){
    row.push(field);field=''
    if(ch!==','){
     if(row.length>1||row[0].trim())rows.push(row)
     row=[]
     if(ch==='\r'&&text[i+1]==='\n')i++
    }
   }else field+=ch
  }
  if(quoted)throw Error('CSV 的引号没有成对，请检查文件。')
  if(field||row.length)rows.push([...row,field])
  return rows
 }
 function parse(raw,name){
  const text=raw.replace(/^\uFEFF/,'').trim()
  if(!text)throw Error('文件里还没有题目。')
  if(/\.json$/i.test(name)){
   const data=JSON.parse(text)
   const lists=Array.isArray(data)?[{Words:data}]:Array.isArray(data?.lists)?data.lists:[data]
   return lists.filter(v=>Array.isArray(v?.Words)).map((v,i)=>({
    name:clean(v.Name)||'题单 '+(i+1),rows:v.Words.map(word=>[word])
   }))
  }
  if(/\.csv$/i.test(name)){
   const [header,...data]=csv(text)
   const field=header?.indexOf('题目')??-1
   if(field<0)throw Error('请用带有「题目」列的 CSV，或导入逐行 TXT。')
   const group=header.indexOf('列表名称'),lang=header.indexOf('语言'),type=header.indexOf('类型')
   const lists=new Map()
   for(const row of data){
    const label=group>=0?row[group]:lang>=0?[row[lang],row[type]].join(' · '):name
    if(!lists.has(label))lists.set(label,[])
    lists.get(label).push([row[field]])
   }
   return [...lists].map(([name,rows])=>({name,rows}))
  }
  return [{name,rows:text.split(/\r?\n/).filter(s=>s.trim())}]
 }
 return {custom,parse,key,letters,clean,lengthOK}
})()
if(typeof module!=='undefined')module.exports=guessList
