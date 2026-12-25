'use strict';
const $ = id => document.getElementById(id);
const canvas = $('canvas');
const palettes = [
 ['#5734ff','#c439ef','#ff7863'],['#2152ff','#17dfed'],['#037d77','#5dfaab'],
 ['#ff275e','#ffb347'],['#6239fd','#ed52ff'],['#303848','#101116'],
 ['#17245e','#406aff'],['#ac145d','#ff6388'],['#ff751b','#ffe779'],
 ['#364752','#92acaa'],['#08518c','#2ceac3'],['#582799','#ff567b','#ffca78']
];
const bundledFonts = ['Unbounded','Lora'];
const fonts = ['Arial',...bundledFonts,'Segoe UI','Verdana','Georgia','Impact','Courier New','Times New Roman','Trebuchet MS','Tahoma'];
const weightRange=font=>font==='Unbounded'?[200,900,25]:font==='Lora'?[400,700,25]:font==='Segoe UI'?[100,900,100]:[400,700,300];
const make = (type,value,size=60,y=50) => ({type,value,size,x:50,y,color:'#ffffff',weight:type==='text'?700:400,font:fonts[0],outline:0,stroke:'#000000'});
let state = {layers:[make('icon','headphones',59,41),make('icon','graphic_eq',23,46),make('text','AUDIO',12,78)], selected:0,
 bg:{gradient:true,angle:135,colors:[...palettes[0]],solid:'#242730'}};
const current = () => state.layers[state.selected];
const past=[], future=[], images=new Map();
let group='', lastTime=0, timer;
function notify(message){
 $('toast').textContent=message;
 $('toast').hidden=false;
 clearTimeout(timer);
 timer=setTimeout(()=>$('toast').hidden=true,2600);
}
function record(key=''){
 const now=Date.now();
 if(!key || key!==group || now-lastTime>750){
  past.push(snapshot());
  if(past.length>80) past.shift();
 }
 group=key;
 lastTime=now;
 future.length=0;
 historyButtons();
}
function historyButtons(){
 $('undo').disabled=!past.length;
 $('redo').disabled=!future.length;
}
function restore(from,to){
 if(!from.length)return;
 to.push(snapshot());
 const saved=JSON.parse(from.pop());
 state=saved.state;
 res.value=saved.resolution;
 res.oninput();
 group='';
 refresh();
}
$('undo').onclick=()=>restore(past,future);
$('redo').onclick=()=>restore(future,past);
document.addEventListener('keydown',e=>{
 if($('manager').open)return;
 if(e.target.matches('input,textarea,select'))return;
 const key=e.key.toLowerCase();
 if((e.ctrlKey||e.metaKey)&&['z','y'].includes(key)){
  e.preventDefault();
  $(key==='y'||e.shiftKey?'redo':'undo').click();
 }
 if(key==='delete')$('remove').click();
});
function gradientPoints(angle,n){
 const radians=angle*Math.PI/180;
 const dx=Math.sin(radians),dy=-Math.cos(radians);
 const half=n/2, length=half*(Math.abs(dx)+Math.abs(dy));
 return [half-dx*length,half-dy*length,half+dx*length,half+dy*length];
}
function measureLayer(ctx,{type,value,font,weight},s,cx,cy){
 ctx.font=weight+' '+s+'px '+(type==='icon'?'Symbols':'"'+font+'"');
 const m=ctx.measureText(value);
 const w=m.actualBoundingBoxLeft+m.actualBoundingBoxRight;
 const h=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
 return {w,h,left:cx-w/2+m.actualBoundingBoxLeft,bottom:cy-h/2+m.actualBoundingBoxAscent};
}
function render(target){
 const ctx=target.getContext('2d'), n=target.width, bg=state.bg;
 ctx.fillStyle=bg.solid;
 if(bg.gradient){
  const grad=ctx.createLinearGradient(...gradientPoints(bg.angle,n));
  bg.colors.forEach((c,i)=>grad.addColorStop(i/(bg.colors.length-1),c));
  ctx.fillStyle=grad;
 }
 ctx.fillRect(0,0,n,n);
 return state.layers.map(layer=>{
  const {type,value,color,size,weight,font,x,y,outline,stroke}=layer;
  const cx=n*x/100,cy=n*y/100,s=n*size/100;
  let w=s,h=s;
  ctx.fillStyle=color;
  if(type==='svg'){
   ctx.drawImage(images.get(value),cx-s/2,cy-s/2,s,s);
  }else{
   const metrics=measureLayer(ctx,layer,s,cx,cy);
   const {left,bottom}=metrics;
   w=metrics.w;
   h=metrics.h;
   if(outline){
    ctx.lineJoin='round';
    ctx.lineWidth=n*outline/500;
    ctx.strokeStyle=stroke;
    ctx.strokeText(value,left,bottom);
   }
   ctx.fillText(value,left,bottom);
  }
  return {x,y,w:w*50/n+1,h:h*50/n+1};
 });
}
let boxes=[],drag;
function draw(){boxes=render(canvas)}
function point(e){
 const r=canvas.getBoundingClientRect();
 return [(e.clientX-r.left)*100/r.width,(e.clientY-r.top)*100/r.height];
}
canvas.onpointerdown=e=>{
 if(drag||e.button!==0)return;
 const [x,y]=point(e);
 const index=boxes.findLastIndex(b=>Math.abs(b.x-x)<=b.w&&Math.abs(b.y-y)<=b.h);
 if(index<0)return;
 select(index);
 drag={id:e.pointerId,x:x-current().x,y:y-current().y,moved:false};
 canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return;
 if(!drag.moved)record();
 drag.moved=true;
 const [x,y]=point(e);
 current().x=Math.round(x-drag.x);
 current().y=Math.round(y-drag.y);
 $('x').value=current().x;
 $('y').value=current().y;
 draw();
};
canvas.onlostpointercapture=()=>drag=null;
const icon=name=>{
 const el=document.createElement('i');
 el.textContent=name;
 return el;
};
function button(title,action){
 const el=document.createElement('button');
 el.title=title;
 el.setAttribute('aria-label',title);
 el.onclick=action;
 return el;
}
function select(index){
 group='';
 state.selected=index;
 layers();
 properties();
}
function layers(){
 const list=state.layers;
 $('total').textContent=list.length;
 $('layers').replaceChildren();
 list.forEach(({type,value},i)=>{
  const name=type==='svg'?'SVG':value.replaceAll('_',' ');
  const el=button(name,()=>select(i));
  const label=document.createElement('span');
  label.textContent=name;
  el.append(icon(type==='icon'?value:type==='svg'?'code':'title'),label);
  if(i===state.selected){
   el.className='selected';
   el.append(icon('check'));
  }
  $('layers').prepend(el);
 });
 $('up').disabled=state.selected>=list.length-1;
 $('down').disabled=state.selected<=0;
 $('duplicate').disabled=$('remove').disabled=!list.length;
}
function add(layer){
 record();
 state.selected=state.layers.push(layer)-1;
 refresh();
 $('layers').scrollTop=0;
}
function move(step){
 record();
 const a=state.layers,i=state.selected;
 [a[i],a[i+step]]=[a[i+step],a[i]];
 state.selected+=step;
 refresh();
}
$('up').onclick=()=>move(1);
$('down').onclick=()=>move(-1);
$('remove').onclick=()=>{
 record();
 state.layers.splice(state.selected,1);
 state.selected=Math.min(state.selected,state.layers.length-1);
 refresh();
};
$('duplicate').onclick=()=>add({...current(),x:current().x+4,y:current().y+4});
function change(obj,key,value,token=key){
 record(token);
 obj[key]=value;
 draw();
}
function row(parent,cls='pair'){
 const el=document.createElement('div');
 el.className=cls;
 parent.append(el);
 return el;
}
function range(parent,title,obj,key,min,max,step,suffix){
 const line=row(parent,'row caption');
 line.textContent=title;
 const value=row(line,'value');
 const input=document.createElement('input');
 input.type='range';
 input.setAttribute('aria-label',title);
 Object.assign(input,{min,max,step,value:obj[key]});
 value.textContent=input.value+suffix;
 input.oninput=()=>{
  change(obj,key,+input.value);
  value.textContent=input.value+suffix;
 };
 parent.append(input);
}
function color(parent,obj,key,title){
 const wrap=row(parent,'color');
 const picker=document.createElement('input'),hex=document.createElement('input');
 picker.type='color';
 picker.title=title;
 hex.type='text';
 hex.maxLength=7;
 hex.setAttribute('aria-label',title+' HEX');
 picker.value=obj[key];
 hex.value=obj[key].toUpperCase();
 picker.oninput=()=>{
  hex.value=picker.value.toUpperCase();
  change(obj,key,picker.value);
 };
 hex.oninput=()=>{
  if(/^#?[0-9a-f]{6}$/i.test(hex.value)){
   picker.value='#'+hex.value.slice(-6);
   change(obj,key,picker.value);
  }
 };
 hex.onblur=()=>hex.value=obj[key].toUpperCase();
 wrap.append(picker,hex);
}
function properties(){
 const p=$('properties'), l=current();
 p.replaceChildren();
 if(!l){p.textContent='Добавьте иконку, текст или SVG';return}
 if(l.type==='text'){
  const wrap=row(p);
  const input=document.createElement('input'), font=document.createElement('select');
  input.value=l.value;
  input.setAttribute('aria-label','Текст');
  input.oninput=()=>{change(l,'value',input.value);layers()};
  fonts.forEach(f=>font.add(new Option(f,f)));
  font.value=l.font;
  font.title='Шрифт';
  font.onchange=()=>{
   record();
   l.font=font.value;
   const [min,max,step]=weightRange(l.font);
   l.weight=Math.min(max,Math.max(min,min+Math.round((l.weight-min)/step)*step));
   properties();
   draw();
  };
  wrap.append(input,font);
 }
 range(p,'Размер',l,'size',1,200,1,'%');
 if(l.type==='icon')range(p,'Толщина',l,'weight',100,700,25,'');
 if(l.type==='text')range(p,'Вес шрифта',l,'weight',...weightRange(l.font),'');
 if(l.type!=='svg'){
  range(p,'Обводка',l,'outline',0,15,0.1,'%');
  row(p,'caption').textContent=l.type==='text'?'Цвет текста и обводки':'Цвет иконки и обводки';
  const colors=row(p);
  color(colors,l,'color','Цвет');
  color(colors,l,'stroke','Обводка');
 }
 row(p,'caption').textContent='Положение, %';
 const coords=row(p);
 for(const key of ['x','y']){
  const axis=row(coords,'axis');
  axis.textContent=key.toUpperCase();
  const field=document.createElement('input');
  field.type='number';
  field.id=key;
  field.setAttribute('aria-label',key.toUpperCase());
  field.value=l[key];
  field.oninput=()=>{if(Number.isFinite(field.valueAsNumber))change(l,key,field.valueAsNumber)};
  field.onblur=()=>field.value=l[key];
  axis.append(field);
 }
 const pivots=row(p,'pivots');
 for(const y of l.type==='text'?[50,70,75]:[50,40,35]){
  const btn=button('X 50%, Y '+y+'%',()=>{record();l.x=50;l.y=y;refresh()});
  btn.textContent='Y '+y+'%';
  pivots.append(btn);
 }
}
function background(){
 const b=state.bg,p=$('background');
 p.replaceChildren();
 $('gradient').classList.toggle('on',b.gradient);
 $('solid').classList.toggle('on',!b.gradient);
 if(!b.gradient){color(row(p),b,'solid','Фон');return}
 const line=row(p,'row caption');
 line.textContent='Цвета';
 const count=document.createElement('select');
 count.title='Количество цветов';
 for(const n of [2,3,4])count.add(new Option(n,n));
 count.value=b.colors.length;
 count.onchange=()=>{
  record();
  while(b.colors.length<count.value)b.colors.push('#ffffff');
  b.colors.length=+count.value;
  refresh();
 };
 line.append(count);
 let pair;
 b.colors.forEach((_,i)=>{
  if(i%2===0)pair=row(p);
  color(pair,b.colors,i,'Цвет '+(i+1));
 });
 range(p,'Угол',b,'angle',0,360,1,'°');
}
for(const mode of ['solid','gradient'])$(mode).onclick=()=>{
 record();state.bg.gradient=mode==='gradient';refresh();
};
palettes.forEach((colors,i)=>{
 const btn=button('Палитра '+(i+1),()=>{
  record();
  Object.assign(state.bg,{gradient:true,colors:[...colors]});
  refresh();
 });
 btn.style.background='linear-gradient(135deg,'+colors.join(',')+')';
 $('palettes').append(btn);
});
function refresh(){
 historyButtons();
 layers();
 properties();
 background();
 draw();
}
const popular='home favorite star settings search menu play_arrow pause stop skip_previous skip_next replay mic mic_off volume_up volume_off headphones graphic_eq videocam videocam_off photo_camera screenshot_monitor monitor keyboard mouse sports_esports music_note library_music queue_music radio bolt lightbulb light_mode dark_mode power_settings_new lock wifi bluetooth notifications alarm timer schedule calendar_month mail chat send public folder delete edit add check close arrow_back arrow_forward expand_more'.split(' ');
const names=[...new Set([...popular.filter(n=>symbols.includes(n)),...symbols])];
const aliases={звук:'volume',микро:'mic',музык:'music',камер:'cam',игр:'game',науш:'headphone',дом:'home',свет:'light',серд:'favorite',стрел:'arrow',звезд:'star',видео:'video',экран:'screen',пауза:'pause',стоп:'stop',время:'time',поиск:'search',настрой:'settings'};
let matches,offset;
const grid=$('grid');
function more(){
 for(const name of matches.slice(offset,offset+120)){
  const el=button(name,()=>add(make('icon',name)));
  el.append(icon(name));
  grid.append(el);
 }
 offset+=120;
}
function search(){
 let q=$('query').value.toLowerCase().trim().replace(/[ -]+/g,'_').replaceAll('ё','е');
 const alias=Object.keys(aliases).find(k=>q.startsWith(k));
 if(alias)q=aliases[alias];
 matches=names.filter(name=>name.includes(q));
 if(q)matches.sort((a,b)=>a.indexOf(q)-b.indexOf(q)||a.length-b.length);
 $('count').textContent=matches.length;
 grid.replaceChildren();
 offset=0;
 more();
 grid.scrollTop=0;
 if(!matches.length)grid.textContent='Ничего не найдено';
}
grid.onscroll=()=>{if(offset<matches.length&&grid.scrollTop+grid.clientHeight>grid.scrollHeight-200)more()};
$('query').oninput=search;
const tabs=['icons','text','svg'];
for(const tab of tabs)$(tab+'Tab').onclick=()=>{
 for(const t of tabs){
  $(t+'Panel').hidden=t!==tab;
  $(t+'Tab').classList.toggle('on',t===tab);
 }
 $({icons:'query',text:'newText',svg:'source'}[tab]).focus();
};
$('addText').onclick=()=>add(make('text',$('newText').value.trim()||'Текст',14));
$('newText').onkeydown=e=>{if(e.key==='Enter')$('addText').click()};
async function parseSVG(code){
 if(code.length>500000||/<!DOCTYPE/i.test(code))throw Error();
 const doc=new DOMParser().parseFromString(code,'image/svg+xml');
 const svg=doc.documentElement;
 if(svg.localName!=='svg'||doc.querySelector('parsererror'))throw Error();
 for(const node of doc.querySelectorAll('*')){
  if(!/^(svg|g|path|circle|ellipse|rect|line|polyline|polygon|defs|use|symbol|linearGradient|radialGradient|stop|clipPath|mask|title|desc|text|tspan)$/.test(node.localName))throw Error();
  for(const attr of node.attributes){
   if(/^on/i.test(attr.localName)||(/href/i.test(attr.localName)&&!attr.value.startsWith('#'))||/url\(\s*['"]?[^#'"\s]|@import|javascript:/i.test(attr.value))throw Error();
  }
 }
 if(!svg.hasAttribute('viewBox')){
  const w=parseFloat(svg.getAttribute('width'))||24,h=parseFloat(svg.getAttribute('height'))||24;
  svg.setAttribute('viewBox','0 0 '+w+' '+h);
 }
 svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
 svg.setAttribute('width','1024');
 svg.setAttribute('height','1024');
 const img=new Image();
 img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
 await img.decode();
 return img;
}
$('import').onclick=async()=>{
 try{
  const code=$('source').value.trim();
  const img=await parseSVG(code);
  add(make('svg',registerSVG(code,img)));
 }catch{notify('Проверьте SVG. Используйте статические фигуры без скриптов и внешних ссылок.')}
};
const res=$('resolution');
function snapshot(){return JSON.stringify({state,resolution:res.value})}
function registerSVG(code,img){
 const id=String(images.size);
 img.sourceCode=code;
 images.set(id,img);
 return id;
}
res.oninput=()=>$('dimensions').textContent='× '+res.value+' px';
$('presets').onchange=e=>{
 if(e.target.value)res.value=e.target.value;
 res.oninput();
 e.target.value='';
};
async function png(){
 const target=document.createElement('canvas');
 target.width=target.height=+res.value;
 render(target);
 return new Promise((resolve,reject)=>target.toBlob(blob=>blob?resolve(blob):reject(Error()),'image/png'));
}
$('save').onclick=async()=>{
 if(!res.reportValidity())return;
 try{
  const url=URL.createObjectURL(await png());
  const a=document.createElement('a');
  a.download='deck-'+res.value+'.png';
  a.href=url;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
 }catch{notify('Ошибка экспорта PNG')}
};
$('copy').onclick=async()=>{
 if(!res.reportValidity())return;
 try{
  await navigator.clipboard.write([new ClipboardItem({'image/png':png()})]);
  notify('PNG скопирован');
 }catch{notify('Нет доступа к буферу. Откройте сайт по HTTPS и разрешите копирование.')}
};
res.required=true;
$('save').disabled=$('copy').disabled=true;
search();
async function loadFamily(name){
 const faces=[...document.fonts].filter(face=>face.family.replace(/["']/g,'')===name);
 try{
  if(!faces.length)throw Error();
  await Promise.all(faces.map(face=>face.load()));
 }catch{
  fonts.splice(fonts.indexOf(name),1);
  notify('Не удалось загрузить шрифт '+name);
 }
}
Promise.all([document.fonts.load('400 24px Symbols'),...bundledFonts.map(loadFamily)]).then(()=>{
 refresh();
 $('saveSvg').disabled=$('projects').disabled=$('save').disabled=$('copy').disabled=false;
}).catch(()=>notify('Не удалось загрузить шрифт Material Symbols'));

