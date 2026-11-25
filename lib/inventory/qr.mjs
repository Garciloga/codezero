// Dependency-free QR Code encoder (ISO/IEC 18004): byte mode, error correction level M, versions 1-10.
// Runs fully on the device: label data never leaves Garciloga.
const BLOCKS=[null,[10,[[1,16]]],[16,[[1,28]]],[26,[[1,44]]],[18,[[2,32]]],[24,[[2,43]]],[16,[[4,27]]],[18,[[4,31]]],[22,[[2,38],[2,39]]],[22,[[3,36],[2,37]]],[26,[[4,43],[1,44]]]];
const ALIGN=[null,[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
const EXP=new Uint8Array(512),LOG=new Uint8Array(256);
for(let i=0,x=1;i<255;i++){EXP[i]=x;LOG[x]=i;x<<=1;if(x&256)x^=0x11d}
for(let i=255;i<512;i++)EXP[i]=EXP[i-255];
const mul=(a,b)=>a&&b?EXP[LOG[a]+LOG[b]]:0;
function generator(n){let g=[1];for(let i=0;i<n;i++){const next=new Array(g.length+1).fill(0);for(let j=0;j<g.length;j++){next[j]^=g[j];next[j+1]^=mul(g[j],EXP[i])}g=next}return g}
function ecc(data,n){const g=generator(n),r=[...data,...new Array(n).fill(0)];for(let i=0;i<data.length;i++){const c=r[i];if(c)for(let j=0;j<g.length;j++)r[i+j]^=mul(g[j],c)}return r.slice(data.length)}
function utf8(text){return [...new TextEncoder().encode(text)]}
function dataCapacity(v){return BLOCKS[v][1].reduce((s,[n,k])=>s+n*k,0)}
function encodeData(bytes,v){
 const bits=[];const put=(val,len)=>{for(let i=len-1;i>=0;i--)bits.push((val>>>i)&1)};
 put(4,4);put(bytes.length,v<10?8:16);for(const b of bytes)put(b,8);
 const cap=dataCapacity(v)*8;for(let i=0;i<4&&bits.length<cap;i++)bits.push(0);while(bits.length%8)bits.push(0);
 const out=[];for(let i=0;i<bits.length;i+=8)out.push(bits.slice(i,i+8).reduce((a,b)=>a<<1|b,0));
 for(let p=0;out.length<cap/8;p++)out.push(p%2?0x11:0xec);
 return out;
}
function interleave(data,v){
 const [ecLen,groups]=BLOCKS[v],blocks=[];let k=0;
 for(const [n,len] of groups)for(let i=0;i<n;i++){const d=data.slice(k,k+len);k+=len;blocks.push({d,e:ecc(d,ecLen)})}
 const out=[],max=Math.max(...blocks.map(b=>b.d.length));
 for(let i=0;i<max;i++)for(const b of blocks)if(i<b.d.length)out.push(b.d[i]);
 for(let i=0;i<ecLen;i++)for(const b of blocks)out.push(b.e[i]);
 return out;
}
function bch(value,poly,bits){let v=value<<bits;const top=Math.floor(Math.log2(poly));while(v&&Math.floor(Math.log2(v))>=top)v^=poly<<(Math.floor(Math.log2(v))-top);return (value<<bits)|v}
const MASKS=[(r,c)=>(r+c)%2===0,(r)=>r%2===0,(r,c)=>c%3===0,(r,c)=>(r+c)%3===0,(r,c)=>(Math.floor(r/2)+Math.floor(c/3))%2===0,(r,c)=>(r*c)%2+(r*c)%3===0,(r,c)=>((r*c)%2+(r*c)%3)%2===0,(r,c)=>((r+c)%2+(r*c)%3)%2===0];
function base(v){
 const n=17+4*v,m=Array.from({length:n},()=>new Array(n).fill(null));
 const finder=(r,c)=>{for(let i=-1;i<=7;i++)for(let j=-1;j<=7;j++){const y=r+i,x=c+j;if(y<0||x<0||y>=n||x>=n)continue;const ring=Math.max(Math.abs(i-3),Math.abs(j-3));m[y][x]=ring!==2&&ring!==4}};
 finder(0,0);finder(0,n-7);finder(n-7,0);
 for(let i=8;i<n-8;i++){m[6][i]=i%2===0;m[i][6]=i%2===0}
 const al=ALIGN[v],last=al[al.length-1];for(const r of al)for(const c of al){if((r===6&&c===6)||(r===6&&c===last)||(r===last&&c===6))continue;for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)m[r+i][c+j]=Math.max(Math.abs(i),Math.abs(j))!==1}
 m[n-8][8]=true;
 for(let i=0;i<9;i++){if(m[8][i]===null)m[8][i]=false;if(m[i][8]===null)m[i][8]=false}
 for(let i=0;i<8;i++){m[8][n-1-i]=false;m[n-1-i][8]=false}
 if(v>=7){const info=bch(v,0x1f25,12);for(let i=0;i<18;i++){const bit=((info>>i)&1)===1,a=Math.floor(i/3),b=i%3+n-11;m[a][b]=bit;m[b][a]=bit}}
 return m;
}
function place(m,codewords){
 const n=m.length,fixed=m.map(r=>r.map(x=>x!==null));let bit=0;const bits=codewords.length*8;
 for(let c=n-1;c>0;c-=2){if(c===6)c--;for(let k=0;k<n;k++){const r=((c+1)&2)===0?n-1-k:k;for(let d=0;d<2;d++){const x=c-d;if(fixed[r][x])continue;m[r][x]=bit<bits?((codewords[bit>>3]>>(7-(bit&7)))&1)===1:false;bit++}}}
 return fixed;
}
function format(m,mask){
 const n=m.length,info=bch((0<<3)|mask,0x537,10)^0x5412;
 for(let i=0;i<15;i++){const b=((info>>i)&1)===1;
  if(i<6)m[i][8]=b;else if(i<8)m[i+1][8]=b;else m[n-15+i][8]=b;
  if(i<8)m[8][n-1-i]=b;else if(i<9)m[8][15-i-1+1]=b;else m[8][15-i-1]=b;}
 m[n-8][8]=true;
}
function penalty(m){
 const n=m.length;let p=0;
 for(let pass=0;pass<2;pass++)for(let i=0;i<n;i++){let run=1;for(let j=1;j<=n;j++){const a=pass?m[j-1]?.[i]:m[i][j-1],b=j<n?(pass?m[j][i]:m[i][j]):null;if(j<n&&a===b)run++;else{if(run>=5)p+=run-2;run=1}}}
 for(let i=0;i<n-1;i++)for(let j=0;j<n-1;j++){const c=m[i][j];if(c===m[i+1][j]&&c===m[i][j+1]&&c===m[i+1][j+1])p+=3}
 const pat=[true,false,true,true,true,false,true,false,false,false,false],rev=[...pat].reverse();
 for(let i=0;i<n;i++)for(let j=0;j<=n-11;j++)for(const q of [pat,rev]){if(q.every((x,k)=>m[i][j+k]===x))p+=40;if(q.every((x,k)=>m[j+k][i]===x))p+=40}
 const dark=m.flat().filter(Boolean).length;p+=Math.floor(Math.abs(dark*20-n*n*10)/(n*n))*10;
 return p;
}
/** Returns a boolean matrix (true = dark module). */
function encodeQr(text,forceMask=null){
 const bytes=utf8(text);
 let v=1;while(v<=10&&4+(v<10?8:16)+bytes.length*8>dataCapacity(v)*8)v++;
 if(v>10)throw Error("Contenido demasiado largo para la etiqueta.");
 const codewords=interleave(encodeData(bytes,v),v);
 let best=null,bestScore=Infinity;
 for(let mask=0;mask<8;mask++){if(forceMask!==null&&mask!==forceMask)continue;
  const m=base(v),fixed=place(m,codewords);
  for(let r=0;r<m.length;r++)for(let c=0;c<m.length;c++)if(!fixed[r][c]&&MASKS[mask](r,c))m[r][c]=!m[r][c];
  format(m,mask);const s=penalty(m);if(s<bestScore){bestScore=s;best=m}
 }
 return best;
}
function qrSvgPath(matrix,quiet=4){
 let d="";matrix.forEach((row,r)=>row.forEach((on,c)=>{if(on)d+=`M${c+quiet} ${r+quiet}h1v1h-1z`}));
 return {d,size:matrix.length+quiet*2};
}
export {encodeQr,qrSvgPath};
