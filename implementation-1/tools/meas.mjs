import fs from "node:fs"; import {PNG} from "pngjs";
const p=PNG.sync.read(fs.readFileSync(process.argv[2])); const W=p.width,H=p.height;
const px=(x,y)=>{const i=(y*W+x)*4;return [p.data[i],p.data[i+1],p.data[i+2]]};
console.log(W,H);
// row profile at x=150 (inside menu, away from text)... print distinct non-white transitions on col x=290 (right side) and x=8
for (const x of [6,20,290,300]) { let s=[];let last="";for(let y=0;y<H;y++){const c=px(x,y).join(",");if(c!==last){s.push(y+":"+c);last=c}} console.log("col",x,s.slice(0,60).join(" | ")); }
for (const y of [5,30,60,100,300,470]) { let s=[];let last="";for(let x=0;x<W;x++){const c=px(x,y).join(",");if(c!==last){s.push(x+":"+c);last=c}} console.log("row",y,s.slice(0,30).join(" | ")); }
