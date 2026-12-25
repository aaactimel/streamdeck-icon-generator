'use strict';
const svgNS='http://www.w3.org/2000/svg';
function svgElement(parent,tag,attributes={}){
 const element=document.createElementNS(svgNS,tag);
 for(const [name,value] of Object.entries(attributes))element.setAttribute(name,value);
 if(parent)parent.append(element);
 return element;
}
function loadAsset(name){
 return new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='assets/'+name+'.js';
  script.onload=resolve;
  script.onerror=reject;
  document.head.append(script);
 });
}
let outlines;
async function loadOutlines(){
 if(typeof outlineData==='undefined')await loadAsset('outlines');
 const bytes=Uint8Array.from(atob(outlineData),c=>c.charCodeAt(0));
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 outlines=await new Response(stream).json();
}
function symbolPath(name,weight){
 const [path,light,bold]=outlines.paths[outlines.icons[name]];
 if(weight===400)return path;
 // The font's avar table maps weight to a nonlinear interpolation factor.
 const factors=[-1,-0.769226,-0.384644,0,0.239136,0.565247,1];
 const t=weight/100-1,i=Math.min(Math.floor(t),5);
 const scale=Math.abs(factors[i]+(factors[i+1]-factors[i])*(t-i));
 const delta=weight<400?light:bold;
 let index=0;
 return path.replace(/-?\d+(?:\.\d+)?/g,v=>Math.round((+v+delta[index++]*scale)*100)/100);
}
function neededFonts(layers){
 return exportFaces.filter(([family,ranges])=>{
  const text=layers.filter(l=>l.type==='text'&&l.font===family).map(l=>l.value).join('');
  if(!text)return false;
  return ranges.split(',').some(range=>{
   const [start,end=start]=range.trim().slice(2).split('-').map(x=>parseInt(x,16));
   return Array.from(text).some(c=>c.codePointAt(0)>=start&&c.codePointAt(0)<=end);
  });
 }).map(face=>face[2]).join('\n');
}
async function createSVG({layers,bg},size){
 const n=canvas.width,ctx=document.createElement('canvas').getContext('2d');
 const root=svgElement(null,'svg',{width:size,height:size,viewBox:'0 0 '+n+' '+n,overflow:'hidden'});
 const defs=svgElement(root,'defs');
 if(layers.some(l=>l.type==='icon')&&!outlines)await loadOutlines();
 if(layers.some(l=>l.type==='text'&&bundledFonts.includes(l.font))){
  if(typeof exportFaces==='undefined')await loadAsset('export-fonts');
  svgElement(defs,'style').textContent=neededFonts(layers);
 }
 if(bg.gradient){
  const [x1,y1,x2,y2]=gradientPoints(bg.angle,n);
  const grad=svgElement(defs,'linearGradient',{id:'bg',gradientUnits:'userSpaceOnUse',x1,y1,x2,y2});
  bg.colors.forEach((color,i)=>svgElement(grad,'stop',{offset:i/(bg.colors.length-1),'stop-color':color}));
 }
 svgElement(root,'rect',{width:n,height:n,fill:bg.gradient?'url(#bg)':bg.solid});
 for(const layer of layers){
  const {type,value,color,weight,font,x,y,outline,stroke}=layer;
  const cx=n*x/100,cy=n*y/100,s=n*layer.size/100;
  if(type==='svg'){
   // An isolated SVG document keeps local IDs and styles scoped to the layer.
   const node=svgElement(root,'image',{x:cx-s/2,y:cy-s/2,width:s,height:s});
   node.setAttributeNS('http://www.w3.org/1999/xlink','xlink:href',images.get(value).src);
   continue;
  }
  const {left,bottom}=measureLayer(ctx,layer,s,cx,cy);
  const scale=type==='icon'?s/960:1;
  const paint={fill:color};
  if(outline)Object.assign(paint,{stroke,'stroke-width':n*outline/500/scale,'stroke-linejoin':'round','paint-order':'stroke fill'});
  if(type==='icon'){
   svgElement(root,'path',{...paint,d:symbolPath(value,weight),transform:'translate('+left+' '+bottom+') scale('+scale+' '+(-scale)+')'});
  }else{
   const text=svgElement(root,'text',{...paint,x:left,y:bottom,'font-family':font,'font-size':s,'font-weight':weight,style:'white-space:pre'});
   text.textContent=value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'');
  }
 }
 return new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml;charset=utf-8'});
}
function svgFilename(layers){
 const ctx=document.createElement('canvas').getContext('2d');
 const n=canvas.width;
 const labels=layers.filter(layer=>{
  if(layer.type!=='text'||!layer.value.trim())return false;
  const {w,h}=measureLayer(ctx,layer,n*layer.size/100,0,0);
  const margin=layer.outline/10;
  return Math.abs(layer.x-50)<50+w*50/n+margin&&Math.abs(layer.y-50)<50+h*50/n+margin;
 }).sort((a,b)=>a.y-b.y||a.x-b.x);
 const clean=text=>text.replace(/[<>:"/\\|?*\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim();
 const title=[...new Set(labels.map(l=>clean(l.value)).filter(Boolean))].join(' - ');
 let name=Array.from(title).slice(0,60).join('').replace(/^[. ]+|[. ]+$/g,'');
 if(!name)name=layers.find(l=>l.type==='icon')?.value||'icon';
 if(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name))name='_'+name;
 return name+'.svg';
}
$('saveSvg').onclick=async()=>{
 if(!res.reportValidity())return;
 const size=+res.value;
 $('saveSvg').disabled=true;
 try{
  const project=structuredClone(state);
  const blob=await createSVG(project,size);
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download=svgFilename(project.layers);
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
 }catch(error){
  console.error(error);
  notify('Не удалось создать SVG. Проверьте загрузку ресурсов и повторите.');
 }finally{$('saveSvg').disabled=false}
};
