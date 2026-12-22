'use strict'
const {key,letters,custom,lengthOK}=require('./guess-list.js')
const original=require('./guess-words.cjs')
const packs=require('./guess-packs.json')
const alternatives=new Map()
for(const group of [
 ...original.map(w=>[w.word,...w.aliases]),
 ...[
  '柯南/名侦探柯南','火影/火影忍者','海贼王/航海王/海贼/one piece','哆啦A梦/机器猫/多啦A梦/叮当猫',
  '精灵宝可梦/宝可梦/口袋妖怪/神奇宝贝/宠物小精灵/pokemon','喜羊羊与灰太狼/喜羊羊',
  '千与千寻/神隐少女','龙珠/七龙珠','咒术回战/咒回','鬼灭之刃/鬼灭','钢铁侠/钢铁人',
  '魔卡少女樱/百变小樱/百变小樱魔术卡','EVA/新世纪福音战士','小马宝莉/彩虹小马',
  'JoJo的奇妙冒险/jojo','关于我转生变成史莱姆这档事/转生史莱姆/转生变成史莱姆/史莱姆',
  '某科学的超电磁炮/超电磁炮/超炮','魔法禁书目录/魔禁','我的青春恋爱物语果然有问题/春物/春物语',
  'Re：从零开始的异世界生活/从零开始的异世界生活/re0','命运石之门/石头门','宝莲灯/宝莲灯动画',
  '哭泣少女乐队/少女乐队的呐喊/gbc','葬送的芙莉莲/芙莉莲','凉宫春日的忧郁/凉宫春日',
  '轻音少女/k-on','孤独摇滚/孤独摇滚！/bocchi the rock','间谍过家家/spy family',
  '鸡蛋/蛋','马铃薯/土豆','番茄炒蛋/西红柿炒鸡蛋/西红柿炒蛋/番茄炒鸡蛋','电脑/计算机',
  '脚/足','嘴/口','考拉/树袋熊','鸭/鸭子','耳/耳朵','鼻/鼻子','眼/眼睛','牙/牙齿/齿',
  '桌/桌子','蛋炒饭/鸡蛋炒饭','泡面/方便面/速食面','笔记本电脑/笔电','菠萝/凤梨',
  '飞机场/机场','牛排/牛扒','老鼠/鼠','牛油果/鳄梨','猕猴桃/奇异果','荷塘月色/荷糖月色',
  '艾佛尔铁塔/埃菲尔铁塔/巴黎铁塔','UFO/飞碟/不明飞行物','麦克风/话筒','乌龟/龟/小乌龟',
  '奶酪/芝士/起司','电灯泡/灯泡','外星人/ET','铁轨/铁道','电视/电视机','蝉/知了'
 ].map(s=>s.split('/'))
]){
 if(group.length<2)continue
 const all=new Set(group.flatMap(w=>[w,...(alternatives.get(key(w))||[])]))
 for(const w of all)alternatives.set(key(w),all)
}
function expand(theme,s,chinese){
 const pieces=chinese?s.replace(/^(.+?)（([^（）]+)）$/,'$1/$2').split('/'):[s]
 const [word,...rest]=pieces
 const aliases=[...new Set([...rest,...alternatives.get(key(word))||[]])].filter(a=>key(a)!==key(word))
 return {theme,word,aliases}
}
const decks=new Map()
function add(theme,group,words,comic=false){
 const short=words.filter(w=>letters(w.word).length<=3).length
 decks.set(theme,{words,info:{theme,group,comic,count:words.length,short}})
}
const defaults=['动物大全','动物世界','日常用品','中国美食','轻松美食','四字成语','简体中文词库']
add('综合题库','茶绘精选',[])
for(const theme of new Set(original.map(w=>w.theme))){
 const words=original.filter(w=>w.theme===theme).map(w=>expand(theme,w.word,true))
 add(theme,'茶绘精选',words)
}
for(const p of packs){
 const chinese=p.group==='社团专题'||p.source==='ZN_Words'
 const theme=p.theme==='简体中文词库'?'综合词语':p.theme
 add(p.theme,p.group,p.words.map(s=>expand(theme,s,chinese)),p.comic)
}
// Collapse synonyms only in the mixed deck, retaining the original theme as a hint.
const mixed=[],seen=new Set()
for(const w of [...original.map(w=>expand(w.theme,w.word,true)),...defaults.flatMap(t=>decks.get(t).words)]){
 const ids=[w.word,...w.aliases].map(key)
 if(ids.some(k=>seen.has(k)))continue
 ids.forEach(k=>seen.add(k));mixed.push(w)
}
add('综合题库','茶绘精选',mixed)
const catalog=[...decks.values()].map(d=>d.info)
function resolve({topic,range='all',mode='classic',rows}){
 if(!['all','short','long'].includes(range)||!['classic','comic','relay'].includes(mode))return
 if(topic==='自定义')return custom(rows,range)
 const pack=decks.get(topic)
 if(!pack||pack.info.comic!==(mode==='comic'))return
 return pack.words.filter(w=>lengthOK(letters(w.word).length,range))
}
// Reserve actual answers until exhaustion. Unpicked offers are held back as
// well, but returned before any old answer when a small deck runs low.
function sampler(words,random){
 const used=new Set(),offered=new Set()
 const mixed=words.some(w=>w.theme==='综合词语')&&words.some(w=>w.theme!=='综合词语')
 const id=w=>key(w.word)
 function take(n,avoid=[],mark=true){
  const banned=new Set(avoid.map(id)),out=[]
  const pick=(pool,limit=n)=>{
   while(out.length<limit&&pool.length){
    const [w]=pool.splice(random(pool.length),1)
    if(banned.has(id(w)))continue
    out.push(w);banned.add(id(w))
    if(mark)offered.add(id(w))
   }
  }
  const pool=words.filter(w=>!banned.has(id(w)))
  if(mark){
   const fresh=pool.filter(w=>!used.has(id(w)))
   const unseen=fresh.filter(w=>!offered.has(id(w)))
   // Put a concrete choice within reach even when the general pack includes abstract nouns.
   if(mixed)pick(unseen.filter(w=>!['综合词语','成语挑战','四字成语'].includes(w.theme)),1)
   pick(unseen)
   pick(fresh)
   if(out.length<n)pick(pool)
  }else pick(pool)
  return out
 }
 return {take,reroll:words.length>=6,use(w){
  if(used.size>=words.length){used.clear();offered.clear()}
  used.add(id(w))
 }}
}
module.exports={catalog,resolve,sampler}
