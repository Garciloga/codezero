/** Dependency-free QR Code, version 4-L (33x33), byte mode, Reed-Solomon and mask 0.
 * Handles up to 78 UTF-8 bytes. No third-party QR endpoint sees attendance tokens.
 */
const VERSION=4,SIZE=17+VERSION*4,DATA_CODEWORDS=80,ECC_CODEWORDS=20;
function multiply(x:number,y:number):number{
 let z=0;
 for(let i=7;i>=0;i--){
  z=(z<<1)^((z>>>7)*0x11d);
  z^=((y>>>i)&1)*x;
 }
 return z;
}
function reedSolomon(data:number[]):number[]{
 const gen=Array(ECC_CODEWORDS).fill(0);gen[ECC_CODEWORDS-1]=1;
 let root=1;
 for(let i=0;i<ECC_CODEWORDS;i++){
  for(let j=0;j<ECC_CODEWORDS;j++){
   gen[j]=multiply(gen[j],root);
   if(j+1<ECC_CODEWORDS)gen[j]^=gen[j+1];
  }
  root=multiply(root,2);
 }
 const rem=Array(ECC_CODEWORDS).fill(0);
 for(const byte of data){
  const factor=byte^rem[0];
  rem.shift();rem.push(0);
  for(let j=0;j<ECC_CODEWORDS;j++)rem[j]^=multiply(gen[j],factor);
 }
 return rem;
}
export function qrModules(value:string):boolean[][]{
 const bytes=new TextEncoder().encode(value);
 if(bytes.length>78)throw new Error("QR_PAYLOAD_TOO_LONG");
 const bits:number[]=[];
 const append=(num:number,len:number)=>{for(let i=len-1;i>=0;i--)bits.push((num>>>i)&1);};
 append(4,4);append(bytes.length,8);
 for(const b of bytes)append(b,8);
 const capacity=DATA_CODEWORDS*8;
 append(0,Math.min(4,capacity-bits.length));
 while(bits.length%8)bits.push(0);
 const data:number[]=[];
 for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((s,b)=>(s<<1)|b,0));
 const payloadLength=data.length;
 for(let i=payloadLength;i<DATA_CODEWORDS;i++)data.push((i-payloadLength)%2===0?0xec:0x11);
 const all=data.concat(reedSolomon(data));
 const dark=Array.from({length:SIZE},()=>Array<boolean>(SIZE).fill(false));
 const fixed=Array.from({length:SIZE},()=>Array<boolean>(SIZE).fill(false));
 const set=(x:number,y:number,b:boolean)=>{
  if(x>=0&&x<SIZE&&y>=0&&y<SIZE){dark[y][x]=b;fixed[y][x]=true;}
 };
 // Finder + separators
 const finder=(cx:number,cy:number)=>{
  for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
   const d=Math.max(Math.abs(dx),Math.abs(dy));
   set(cx+dx,cy+dy,d!==2&&d!==4);
  }
 };
 for(let i=0;i<SIZE;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
 finder(3,3);finder(SIZE-4,3);finder(3,SIZE-4);
 // Version 4 has one alignment pattern, at (26,26).
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)
  set(26+dx,26+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
 // Format information: low ECC level, fixed mask 0, BCH(15,5).
 const raw=8;let rem=raw;
 for(let i=0;i<10;i++)rem=(rem<<1)^(((rem>>>9)&1)*0x537);
 const format=((raw<<10)|rem)^0x5412;
 const bit=(n:number)=>((format>>>n)&1)!==0;
 for(let i=0;i<=5;i++)set(8,i,bit(i));
 set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));
 for(let i=9;i<15;i++)set(14-i,8,bit(i));
 for(let i=0;i<8;i++)set(SIZE-1-i,8,bit(i));
 for(let i=8;i<15;i++)set(8,SIZE-15+i,bit(i));
 set(8,SIZE-8,true);
 // Zigzag placement + mask 0; remainder bits are zero before masking.
 let idx=0;
 for(let right=SIZE-1;right>=1;right-=2){
  if(right===6)right=5;
  for(let vert=0;vert<SIZE;vert++){
   const y=((right+1)&2)===0?SIZE-1-vert:vert;
   for(let j=0;j<2;j++){
    const x=right-j;
    if(fixed[y][x])continue;
    const b=idx<all.length*8?((all[idx>>>3]>>>(7-(idx&7)))&1)!==0:false;
    dark[y][x]=b!==((x+y)%2===0);
    idx++;
   }
  }
 }
 return dark;
}
