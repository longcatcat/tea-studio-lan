// One local preference. No mouse listeners, timers, or changes to the canvas.
window.guide=(()=>{
 const key='tea.guide.enabled'
 let enabled=true
 try{enabled=localStorage.getItem(key)!=='off'}catch{}
 const root=document.body,info=$('info'),greeting=intro.querySelector('p')
 const original=greeting.textContent
 const toggle=el('button','guide-toggle','')
 toggle.id='guideToggle'
 document.querySelector('.hero').append(toggle)
 const idea=el('button','idea','✦ 抽个灵感')
 idea.id='idea';$('new').after(idea)
 greeting.setAttribute('role','status')
 const prompts=['给猫耳画一对星星发夹吧！','试试只用三种颜色画海边。','画一封从月亮寄来的信吧。','今天，给我设计一顶新帽子？','把晚霞装进一杯奶茶里吧！','画一只躲在樱花里的小猫。','给夜空添一条发光的鲸鱼吧。','画一扇通往夏天的窗吧。']
 let n=Math.floor(Math.random()*prompts.length)
 function home(text,mood='smile'){
  greeting.textContent=enabled?text:original
  greeting.dataset.mood=mood
 }
 idea.onclick=()=>{
  n=(n+1+Math.floor(Math.random()*(prompts.length-1)))%prompts.length
  home(prompts[n],n%2?'study':'smile')
 }
 function apply(){
  root.classList.toggle('guideOn',enabled)
  toggle.textContent=enabled?'设娘互动 · 开':'设娘互动 · 关'
  toggle.setAttribute('aria-pressed',String(enabled))
  idea.hidden=!enabled
  const h=new Date().getHours()
  home(h>=23||h<6?'夜深啦，画一会儿就歇歇眼睛吧。':'欢迎回来！今天想画点什么？',h>=23||h<6?'study':'smile')
 }
 toggle.onclick=()=>{
  enabled=!enabled;apply()
  try{localStorage.setItem(key,enabled?'on':'off')}catch{}
 }
 apply()
 const note=el('p','guideNote','')
 note.setAttribute('role','status')
 $('profile').querySelector('h2').after(note)
 const scenes={
  draft:['study','草稿已存到本机，可从我的画册恢复。'],
  restored:['smile','草稿已恢复，记得另存到画册。'],
  draftFail:['serious','请手动保存到画册或导出 PNG。'],
  enter:['study','画笔准备好啦，记得手动保存。'],
  resume:['study','接着画吧！保存会更新原作。'],
  room:['study','进房啦！房间和画册要分别保存。'],
  saved:['smile','已存到本地画册，继续画吧！'],
  copy:['smile','个人副本已存，房间需另存。'],
  shared:['smile','房间画布已存，个人画册需另存。'],
  error:['serious','保存失败，请先导出 PNG 备份。'],
  stay:['serious','还没保存哦，记得存一下再走。'],
  edit:['study','有未保存的修改']
 }
 let last='',base=''
 function display(){
  if(!last)return
  const [mood,line]=scenes[last]
  const active=enabled&&!studio.classList.contains('zen')
  const msg=active?line:base
  if(info.textContent!==msg)info.textContent=msg
  info.dataset.mood=mood
 }
 function desk(event){
  if(event==='edit'&&last==='edit')return
  last=event;base=info.textContent;display()
 }
 new MutationObserver(display).observe(studio,{attributes:true,attributeFilter:['class']})
 function form(kind){
  const messages={login:'填好昵称和测试密码，我在这里等你。',register:'给自己起个好记的社员昵称吧！',create:'给新画室取个名字吧！',join:'准备好六位房号和口令了吗？'}
  if(!enabled)return
  modal.dataset.mood=kind==='join'?'study':'smile'
  const tip=el('p','guideTip','')
  tip.textContent=messages[kind];modal.querySelector('h2').after(tip)
 }
 function error(f){
  if(!enabled||!f.isConnected)return
  modal.dataset.mood='serious'
  modal.querySelector('.guideTip').textContent='别着急，看看下面的提示再试试。'
 }
 function profileNote(text,mood='smile'){
  note.dataset.mood=mood;note.textContent=text
 }
 return {home,desk,form,error,profileNote,get enabled(){return enabled}}
})()
