// usage: node tools/segs.mjs tab y0 y1 [xmax] -> text-run x-extents (dark pixels, gaps<7px merged) for reference and current
import {PNG} from "pngjs"; import fs from "node:fs";
const [,, tab,y0,y1,xmax=1000]=process.argv;
for (const f of ["reference","current"]) {
  const p=PNG.sync.read(fs.readFileSync(`docs/visual-final/${tab}/${f}.png`)); const cols=[];
  for(let x=0;x<Math.min(+xmax,p.width);x++){let d=false,yt=1e9,yb=-1;for(let y=+y0;y<+y1;y++){const i=(y*p.width+x)*4;if((p.data[i]+p.data[i+1]+p.data[i+2])/3<150){d=true;yt=Math.min(yt,y);yb=Math.max(yb,y);}}cols.push(d?[yt,yb]:null);}
  const segs=[];let s=-1,last=-1,t=1e9,b=-1;
  cols.forEach((c,x)=>{if(c){if(s<0)s=x;last=x;t=Math.min(t,c[0]);b=Math.max(b,c[1]);}else if(s>=0&&x-last>6){segs.push(`${s}-${last}(w${last-s+1},y${t}-${b})`);s=-1;t=1e9;b=-1;}});
  if(s>=0)segs.push(`${s}-${last}`);
  console.log(f.padEnd(9),segs.join("  "));
}
