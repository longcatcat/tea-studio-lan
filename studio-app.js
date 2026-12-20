const $=id=>document.getElementById(id), canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d')
const themes=[
 ['樱花小径','画一场春日的樱花雨','#ffcfda','#fff1d7','#eaa0b0','#bd728c'],
 ['海风来信','把夏天的海装进画里','#8ad8ef','#fff7d9','#5bbecb','#278fa9'],
 ['星夜幻想','为夜空添一颗自己的星星','#393970','#d099cd','#756bad','#444578']]
function scene(i,[name,hint,a,b,c,d]){
let detail=[
'<path d="M40 160Q70 86 42 25M57 95L127 35M50 75L0 42M371 130L346 42" stroke="#805361" stroke-width="13" fill="none"/>'+Array.from({length:50},(_,k)=>'<circle cx="'+(k%2?400-k*2:k*3)+'" cy="'+(19+Math.cos(k*12)*32)+'" r="30" fill="'+['#ffacbf','#ffbed1','#ffdee1'][k%3]+'"/>').join('')+'<path d="M194 108Q142 138 151 160H270Q148 136 194 108" fill="#fff3db"/>',
'<path fill="#fff" d="M0 41h150Q143 30 112 30Q91 -5 72 28Q39 11 32 36ZM274 60h150V20Q380 4 359 37Q328 18 318 51Z"/><path fill="#fff6df" d="M203 40v63h-52ZM210 59l35 44h-35Z"/><path fill="#da684b" d="M148 108h102l-15 11h-71Z"/><path d="M50 126h48m112 10h54m53 -30h42M27 110h21" stroke="white" stroke-width="3" stroke-linecap="round"/>',
'<path fill="#fff3bd" d="M255 17a36 36 0 1 0 35 52 38 38 0 0 1 -35 -52"/><path d="M75 73L185 19 84 76Z" fill="white"/>'
][i]
return `<svg viewBox="0 0 400 160"><defs><linearGradient id="g${i}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="160" fill="url(#g${i})"/>${i===0?'<circle cx="206" cy="76" r="32" fill="#fff8df"/>':''}<path fill="${c}" d="M0 83Q80 65 160 94T400 77V160H0Z"/><path fill="${d}" d="M0 104Q90 96 220 128T400 90V160H0Z"/>${detail}${Array.from({length:32},(_,k)=>`<ellipse cx="${k*79%400}" cy="${k*47%(i===2?90:160)}" rx="${i===0?5:1.6}" ry="1.6" fill="white" transform="rotate(-24 ${k*79%400} ${k*47%(i===2?90:160)})"/>`).join('')}</svg>`
}
let dirty=false, pointer=null, erasing=false, historyList=[],future=[],key='',prefix='tea.sketch.',epoch=0
function show(page){
 if(!studio.hidden&&!paint.leave())return false
 dirty=false; epoch++; document.body.classList.toggle("drawing",page==="studio")
 for(const id of ['lobby','album','studio','profile'])$(id).hidden=id!==page
 $('home').classList.toggle('active',page==='lobby')
 $('gallery').classList.toggle('active',page==='album')
 window.scrollTo(0,0);return true
}
function card(parent,picture,name,hint,action){
 const box=document.createElement('article'),btn=document.createElement('button')
 box.className='card';btn.innerHTML=picture+'<b></b><span></span>'
 btn.querySelector('b').textContent=name;btn.querySelector('span').textContent=hint
 btn.onclick=action;box.append(btn);$(parent).append(box);return box
}
themes.forEach((t,i)=>card('rooms',scene(i,t),t[0],t[1],()=>openStudio(t[0])))
$('brand').onclick=$('home').onclick=$('back').onclick=()=>show('lobby')
$('new').onclick=()=>openStudio('自由试画')
$('gallery').onclick=()=>{
 if(!show('album'))return
 paint.gallery();const list=$('works');list.replaceChildren()
 try{
 for(const id of Object.keys(localStorage).filter(k=>k.startsWith(prefix)).sort().reverse()){
 const data=JSON.parse(localStorage.getItem(id))
 if(!data.image.startsWith('data:image/png;base64,'))continue
 const box=card('works','<img alt="作品预览">',data.name,data.date+' · 继续绘画',async()=>{
 const image=new Image();image.src=data.image;const now=epoch
 try{await image.decode();const doc=await paint.decode(data,image);if(epoch===now)openStudio(data.name,id,doc)}catch{alert('无法读取图片')}
 })
 box.querySelector('img').src=data.image
 const del=document.createElement('button');del.textContent='删除';del.onclick=()=>{if(confirm('确定从本地画册删除这幅画？')){localStorage.removeItem(id);$('gallery').click()}};box.append(del)
 }
 if(!list.children.length)list.textContent='画册还是空的，去大厅画一幅吧。'
 }catch{list.textContent='无法读取本地画册，请检查浏览器存储权限。'}
}
function openStudio(name,id,doc,room='',draftId=''){
 originPage=$('album').hidden?'lobby':'album'
 if(!show('studio'))return
 resetDesk();currentRoom=room
 if(room){$('roomTag').textContent='房号 '+room+' · 本机共享';$('roomSave').hidden=false}
 key=id||prefix+Date.now();$('title').value=name
 pointer=null;tool(false)
 $('info').textContent='单机绘画 · 请手动保存到画册。'
 window.guide?.desk(room?'room':doc?'resume':'enter')
 paint.start(doc,draftId)
}
function changed(){paint.change()}
function tool(e){stopPicker();erasing=e;$('pen').classList.toggle('selected',!e);$('eraser').classList.toggle('selected',e)}
$('pen').onclick=()=>tool(false);$('color').oninput=()=>{if(!bucketMode)tool(false)};$('eraser').onclick=()=>tool(true)
for(const color of ['#314457','#ed766b','#ffb945','#49b896','#5599e2','#ac85ec']){
 const btn=document.createElement('button');btn.style.background=color;btn.title=color;btn.onclick=()=>{$('color').value=color;if(!bucketMode)tool(false)};$('palette').append(btn)
}
$('download').onclick=()=>{const a=document.createElement('a');a.download=$('title').value+'.png';a.href=canvas.toDataURL();a.click()}
window.onbeforeunload=e=>{if(paint.pending()){e.preventDefault();e.returnValue=true}}
