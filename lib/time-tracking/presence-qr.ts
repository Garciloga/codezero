/**
 * QR ISO/IEC 18004 Version 3, error correction L, fixed mask 0.
 * Fully local implementation; 53 UTF-8 bytes maximum. No remote QR service.
 * Used only for short-lived Presence Shield office links.
 */
export function presenceQrMatrix(value:string):boolean[][]{
 const bytes=new TextEncoder().encode(value);
 if(bytes.length>53)throw new Error("QR_TEXT_TOO_LONG");
 const bits:boolean[]=[];
 const pushBits=(n:number,len:number)=>{for(let i=len-1;i>=0;i--)bits.push(((n>>>i)&1)!==0);};
 pushBits(4,4);pushBits(bytes.length,8);for(const x of bytes)pushBits(x,8);
 while(bits.length<55*8&&bits.length<4+8+bytes.length*8+4)bits.push(false);
 while(bits.length%8)bits.push(false);
 const data:number[]=[];
 for(let i=0;i<bits.length;i+=8){let v=0;for(let j=0;j<8;j++)v=(v<<1)|Number(bits[i+j]);data.push(v);}
 for(let i=data.length;i<55;i++)data.push(i%2===0?0xec:0x11);
 const gfMul=(a:number,b:number)=>{
  let z=0;for(let i=7;i>=0;i--){z=((z<<1)^((z>>>7)*0x11d))&255;z^=((b>>>i)&1)*a;}return z;
 };
 let generator=[1],factor=1;
 for(let i=0;i<15;i++){
  const next=Array<number>(generator.length+1).fill(0);
  for(let j=0;j<generator.length;j++){next[j]^=generator[j];next[j+1]^=gfMul(generator[j],factor);}
  generator=next;factor=gfMul(factor,2);
 }
 const ecc=Array<number>(15).fill(0);
 for(const byte of data){
  const n=byte^ecc.shift()!;ecc.push(0);
  for(let i=0;i<15;i++)ecc[i]^=gfMul(generator[i+1],n);
 }
 const all=[...data,...ecc],size=29;
 const matrix=Array.from({length:size},()=>Array<boolean>(size).fill(false));
 const reserved=Array.from({length:size},()=>Array<boolean>(size).fill(false));
 const set=(x:number,y:number,dark:boolean)=>{
  if(x>=0&&y>=0&&x<size&&y<size){matrix[y][x]=dark;reserved[y][x]=true;}
 };
 for(const [fx,fy] of [[0,0],[size-7,0],[0,size-7]])
  for(let dy=-1;dy<=7;dy++)for(let dx=-1;dx<=7;dx++){
   const d=Math.max(Math.abs(dx-3),Math.abs(dy-3));set(fx+dx,fy+dy,d!==2&&d!==4);
  }
 for(let i=8;i<size-8;i++){set(i,6,i%2===0);set(6,i,i%2===0);}
 for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)
  set(22+x,22+y,Math.max(Math.abs(x),Math.abs(y))!==1);
 let rem=8; // Error correction L, mask 0.
 for(let i=0;i<10;i++)rem=(rem<<1)^((rem>>>9)*0x537);
 const format=((8<<10)|rem)^0x5412;
 const flag=(i:number)=>((format>>>i)&1)!==0;
 for(let i=0;i<=5;i++)set(8,i,flag(i));
 set(8,7,flag(6));set(8,8,flag(7));set(7,8,flag(8));
 for(let i=9;i<15;i++)set(14-i,8,flag(i));
 for(let i=0;i<8;i++)set(size-1-i,8,flag(i));
 for(let i=8;i<15;i++)set(8,size-15+i,flag(i));
 set(8,size-8,true);
 let bit=0;
 for(let right=size-1;right>=1;right-=2){
  if(right===6)right=5;
  for(let v=0;v<size;v++){
   const y=(((right+1)&2)===0)?size-1-v:v;
   for(let j=0;j<2;j++){
    const x=right-j;if(reserved[y][x])continue;
    const on=bit<all.length*8&&((all[bit>>>3]>>>(7-(bit&7)))&1)!==0;
    bit++;matrix[y][x]=(x+y)%2===0?!on:on;
   }
  }
 }
 return matrix;
}
