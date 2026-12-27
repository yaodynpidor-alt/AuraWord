// usage: node tools/crop.mjs in.png out.png x y w h scale
import {PNG} from "pngjs"; import fs from "node:fs";
const [,, inp, out, x, y, w, h, s=4] = process.argv;
const src = PNG.sync.read(fs.readFileSync(inp)); const S=+s;
const o = new PNG({width:+w*S, height:+h*S});
for (let j=0;j<+h*S;j++) for (let i=0;i<+w*S;i++){
  const sx=Math.min(src.width-1,+x+Math.floor(i/S)), sy=Math.min(src.height-1,+y+Math.floor(j/S));
  const a=(sy*src.width+sx)*4,b=(j*o.width+i)*4; for(let k=0;k<4;k++) o.data[b+k]=src.data[a+k];
}
fs.writeFileSync(out, PNG.sync.write(o));
