const fs=require('fs'),kit=require('fontkit'),zlib=require('zlib');
const dir='assets/';
const names=JSON.parse(fs.readFileSync(dir+'icons.js','utf8').split('= ')[1]);
const f=kit.openSync(dir+'symbols.woff2');
const [light,regular,bold]=[100,400,700].map(w=>f.getVariation({wght:w,opsz:48}));
const icons={},ids={},paths=[],bad=[];
const nums=/-?\d+(?:\.\d+)?/g;
for(const name of names){
 const glyphs=f.layout(name).glyphs;
 if(glyphs.length!==1){bad.push(name);continue}
 const g=glyphs[0],id=g.id;
 if(ids[id]===undefined){
  const d=regular.getGlyph(id).path.toSVG(),base=d.match(nums).map(Number);
  const deltas=[light,bold].map(face=>{
   const other=face.getGlyph(id).path.toSVG();
   if(other.replace(nums,'')!==d.replace(nums,''))throw Error(name);
   return other.match(nums).map((v,i)=>+v-base[i]);
  });
  ids[id]=paths.push([d,...deltas])-1;
 }
 icons[name]=ids[id];
}
const data=zlib.gzipSync(JSON.stringify({icons,paths}),{level:9}).toString('base64');
if(bad.length)throw Error('Missing icons '+bad.join(', '));
fs.writeFileSync(dir+'outlines.js','const outlineData="'+data+'";\n');
const css=fs.readFileSync(dir+'fonts/fonts.css','utf8').replace(/url\(\.\/(.*?)\)/g,(_,p)=>'url(data:font/woff2;base64,'+fs.readFileSync(dir+'fonts/'+p).toString('base64')+')');
const faces=css.match(/@font-face\s*{[^}]+}/g).map(text=>[text.match(/family: '([^']+)'/)[1],text.match(/unicode-range: ([^;]+)/)[1],text]);
fs.writeFileSync(dir+'export-fonts.js','const exportFaces='+JSON.stringify(faces)+';\n');
