// usage: node tools/extent.mjs img.png x0 x1 y0 y1  -> prints leftmost/rightmost/topmost/bottommost non-white pixel in the box
import {PNG} from "pngjs"; import fs from "node:fs";
const [,, f, x0,x1,y0,y1, thr=200] = process.argv; const p=PNG.sync.read(fs.readFileSync(f));
let L=1e9,R=-1,T=1e9,B=-1;
for(let y=+y0;y<+y1;y++)for(let x=+x0;x<+x1;x++){const i=(y*p.width+x)*4;const g=(p.data[i]+p.data[i+1]+p.data[i+2])/3;if(g<+thr){L=Math.min(L,x);R=Math.max(R,x);T=Math.min(T,y);B=Math.max(B,y);}}
console.log(f.split("/").slice(-2).join("/"),{L,R,T,B,w:R-L+1,h:B-T+1});
