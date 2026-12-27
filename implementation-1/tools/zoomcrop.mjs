// usage: node tools/zoomcrop.mjs in.png out.png x y w h scale
import fs from "node:fs"; import {PNG} from "pngjs";
const [i,o,x,y,w,h,s]=process.argv.slice(2); const [X,Y,W,H,S]=[x,y,w,h,s].map(Number);
const p=PNG.sync.read(fs.readFileSync(i)); const q=new PNG({width:W*S,height:H*S});
for(let yy=0;yy<H*S;yy++)for(let xx=0;xx<W*S;xx++){const sx=X+Math.floor(xx/S),sy=Y+Math.floor(yy/S);const d=(yy*W*S+xx)*4;const si=(Math.min(sy,p.height-1)*p.width+Math.min(sx,p.width-1))*4;q.data.set(p.data.subarray(si,si+4),d);}
fs.writeFileSync(o,PNG.sync.write(q));
