// usage: node tools/stack.mjs tab out.png x w scale  -> reference over current (same crop)
import {PNG} from "pngjs"; import fs from "node:fs";
const [,, tab, out, x, w, s=2] = process.argv; const S=+s;
const a=PNG.sync.read(fs.readFileSync(`docs/visual-final/${tab}/reference.png`)), b=PNG.sync.read(fs.readFileSync(`docs/visual-final/${tab}/current.png`));
const H=Math.min(a.height,b.height); const o=new PNG({width:+w*S,height:(H*2+2)*S});
o.data.fill(255);
[a,b].forEach((im,k)=>{for(let j=0;j<H*S;j++)for(let i=0;i<+w*S;i++){const sx=Math.min(im.width-1,+x+Math.floor(i/S)),sy=Math.floor(j/S);const p=(sy*im.width+sx)*4,q=((j+k*(H+2)*S)*o.width+i)*4;for(let c=0;c<4;c++)o.data[q+c]=im.data[p+c];}});
fs.writeFileSync(out,PNG.sync.write(o));
