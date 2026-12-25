'use strict';
const prefix='deck-studio:preset:';
const manager=$('manager'),presetName=$('presetName'),codeBox=$('jsonCode');
const report=message=>$('feedback').textContent=message;
function serializePreset(){
 const layers=state.layers.map(layer=>layer.type==='svg'
  ?{...layer,value:images.get(layer.value).sourceCode}:layer);
 return JSON.stringify({version:1,name:presetName.value.trim(),resolution:+res.value,...state,layers},null,2);
}
function check(valid){
 if(!valid)throw Error('Invalid preset');
}
function validColor(value){
 return typeof value==='string'&&/^#[a-f0-9]{6}$/i.test(value);
}
async function decodePreset(json){
 const {version,name,resolution,bg,layers,selected}=JSON.parse(json);
 check(version===1&&typeof name==='string'&&name.length<=80);
 check(Number.isInteger(resolution)&&resolution>=16&&resolution<=4096);
 check(Array.isArray(layers)&&Number.isInteger(selected)&&selected>= (layers.length?0:-1)&&selected<layers.length);
 check(typeof bg.gradient==='boolean'&&Number.isFinite(bg.angle)&&bg.angle>=0&&bg.angle<=360);
 check(validColor(bg.solid)&&Array.isArray(bg.colors)&&bg.colors.length>=2&&bg.colors.length<=4&&bg.colors.every(validColor));
 const pending=new Map();
 const clean=layers.map(({type,value,x,y,size,weight,color,stroke,outline,font})=>{
  check(['icon','text','svg'].includes(type)&&typeof value==='string');
  check([x,y,size,weight,outline].every(Number.isFinite)&&size>=1&&size<=200&&outline>=0&&outline<=15);
  check(validColor(color)&&validColor(stroke)&&fonts.includes(font));
  const [min,max]=type==='text'?weightRange(font):[100,700];
  check(weight>=min&&weight<=max);
  if(type==='icon')check(names.includes(value));
  if(type==='svg')pending.set(value,null);
  return {type,value,x,y,size,weight,color,stroke,outline,font};
 });
 for(const code of pending.keys())pending.set(code,await parseSVG(code));
 for(const [code,img] of pending)pending.set(code,registerSVG(code,img));
 for(const layer of clean)if(layer.type==='svg')layer.value=pending.get(layer.value);
 return {name,resolution,state:{layers:clean,selected,bg:{gradient:bg.gradient,solid:bg.solid,angle:bg.angle,colors:bg.colors}}};
}
async function applyPreset(json){
 try{
  const loaded=await decodePreset(json);
  record();
  state=loaded.state;
  res.value=loaded.resolution;
  res.oninput();
  presetName.value=loaded.name;
  refresh();
  manager.close();
  notify('Пресет применён');
 }catch{report('Проверьте формат JSON и содержимое слоёв.')}
}
function listPresets(){
 const list=$('savedList');
 list.replaceChildren();
 try{
  const keys=Object.keys(localStorage).filter(key=>key.startsWith(prefix)).sort();
  if(!keys.length)list.textContent='Сохранённых пресетов пока нет';
  for(const key of keys){
   const name=key.slice(prefix.length),line=row(list,'row');
   const open=button('Открыть '+name,()=>applyPreset(localStorage.getItem(key)));
   open.textContent=name;
   const remove=button('Удалить '+name,()=>{
    if(!confirm('Удалить пресет «'+name+'»?'))return;
    localStorage.removeItem(key);
    listPresets();
    report('Пресет удалён');
   });
   remove.append(icon('delete'));
   line.append(open,remove);
  }
 }catch{list.textContent='Локальное хранилище недоступно. Скачайте JSON.'}
}
$('projects').onclick=()=>{
 if(!res.reportValidity())return;
 report('');
 listPresets();
 codeBox.value=serializePreset();
 manager.showModal();
 presetName.focus();
};
$('closeManager').onclick=()=>manager.close();
presetName.oninput=()=>{
 if(!codeBox.dataset.edited)codeBox.value=serializePreset();
};
manager.onclose=()=>delete codeBox.dataset.edited;
codeBox.oninput=()=>{codeBox.dataset.edited='1';report('Нажмите «Применить», чтобы загрузить код в редактор.')};
$('storePreset').onclick=()=>{
 const name=presetName.value.trim();
 if(!name){presetName.focus();return report('Введите название пресета.')}
 if(codeBox.dataset.edited)return report('Сначала примените изменённый JSON или заново откройте окно.');
 try{
  const key=prefix+name;
  if(localStorage.getItem(key)!==null&&!confirm('Заменить пресет «'+name+'»?'))return;
  localStorage.setItem(key,serializePreset());
  listPresets();
  report('Пресет сохранён в этом браузере');
 }catch{report('Не удалось сохранить. Проверьте доступ и свободное место или скачайте JSON.')}
};
$('copyJson').onclick=async()=>{
 try{await navigator.clipboard.writeText(codeBox.value);report('JSON скопирован')}
 catch{codeBox.select();report('Скопируйте выделенный код вручную.')}
};
$('downloadJson').onclick=()=>{
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([codeBox.value],{type:'application/json'}));
 link.download=(presetName.value.trim()||'deck-preset')+'.json';
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),5000);
};
$('readJson').onclick=()=>$('jsonFile').click();
$('jsonFile').onchange=async e=>{
 const file=e.target.files[0];
 if(!file)return;
 e.target.value='';
 try{codeBox.value=await file.text();codeBox.oninput()}
 catch{report('Не удалось прочитать файл.')}
};
$('applyJson').onclick=()=>applyPreset(codeBox.value);
