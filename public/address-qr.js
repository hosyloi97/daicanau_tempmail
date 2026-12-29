// Offline QR byte-mode encoder, versions 1–13, low error correction.
// QR codewords and alignment positions are the standard version parameters.
const versions=[
 [7,[19],[]],[10,[34],[6,18]],[15,[55],[6,22]],[20,[80],[6,26]],[26,[108],[6,30]],
 [18,[68,68],[6,34]],[20,[78,78],[6,22,38]],[24,[97,97],[6,24,42]],[30,[116,116],[6,26,46]],
 [18,[68,68,69,69],[6,28,50]],[20,[81,81,81,81],[6,30,54]],[24,[92,92,93,93],[6,32,58]],[26,[107,107,107,107],[6,34,62]]
];
function multiply(a,b){
 let r=0;
 while(b){if(b&1)r^=a;b>>=1;a<<=1;if(a&256)a^=285}
 return r;
}
function checkwords(data,degree){
 let generator=[1],power=1;
 for(let i=0;i<degree;i++){
  const next=Array(generator.length+1).fill(0);
  generator.forEach((g,j)=>{next[j]^=g;next[j+1]^=multiply(g,power)});
  generator=next;power=multiply(power,2);
 }
 const remainder=[...data,...Array(degree).fill(0)];
 for(let i=0;i<data.length;i++){const lead=remainder[i];for(let j=0;j<generator.length;j++)remainder[i+j]^=multiply(generator[j],lead)}
 return remainder.slice(-degree);
}
function payload(text){
 const bytes=new TextEncoder().encode(text);
 const v=versions.findIndex(([,blocks],index)=>4+(index<9?8:16)+bytes.length*8<=blocks.reduce((a,b)=>a+b,0)*8);
 if(v<0)throw Error('Address is too long for QR');
 const [ecc,sizes,alignment]=versions[v],capacity=sizes.reduce((a,b)=>a+b,0)*8,bits=[];
 const push=(x,n)=>{for(let i=n-1;i>=0;i--)bits.push((x>>>i)&1)};
 push(4,4);push(bytes.length,v<9?8:16);bytes.forEach(x=>push(x,8));
 push(0,Math.min(4,capacity-bits.length));while(bits.length%8)bits.push(0);
 for(let p=0;bits.length<capacity;p++)push(p%2?17:236,8);
 const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>(a<<1)|b,0));
 let position=0;const blocks=sizes.map(size=>{const b=data.slice(position,position+size);position+=size;return b});
 const checks=blocks.map(b=>checkwords(b,ecc)),out=[];
 for(let i=0;i<Math.max(...sizes);i++)for(const b of blocks)if(i<b.length)out.push(b[i]);
 for(let i=0;i<ecc;i++)for(const b of checks)out.push(b[i]);
 return {version:v+1,alignment,codewords:out};
}
const bit=(x,i)=>(x>>>i)&1;
function bch(value,degree,polynomial){
 let remainder=value<<degree;
 for(let i=31-Math.clz32(remainder);i>=degree;i--)if(bit(remainder,i))remainder^=polynomial<<(i-degree);
 return (value<<degree)|remainder;
}
const masks=[
 (x,y)=>(x+y)%2===0,(x,y)=>y%2===0,(x,y)=>x%3===0,(x,y)=>(x+y)%3===0,
 (x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2===0,(x,y)=>x*y%2+x*y%3===0,
 (x,y)=>(x*y%2+x*y%3)%2===0,(x,y)=>((x+y)%2+x*y%3)%2===0
];
function draw({version,alignment,codewords},mask){
 const size=17+4*version,m=Array.from({length:size},()=>Array(size).fill(null));
 const set=(x,y,value)=>{if(x>=0&&y>=0&&x<size&&y<size)m[y][x]=!!value};
 for(const [cx,cy] of [[3,3],[size-4,3],[3,size-4]])for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
  const d=Math.max(Math.abs(dx),Math.abs(dy));set(cx+dx,cy+dy,d!==2&&d!==4);
 }
 for(const cy of alignment)for(const cx of alignment)if(m[cy][cx]===null)for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(cx+dx,cy+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
 for(let i=0;i<size;i++){if(m[6][i]===null)set(i,6,i%2===0);if(m[i][6]===null)set(6,i,i%2===0)}
 const format=bch(8|mask,10,0x537)^0x5412;
 for(let i=0;i<=5;i++)set(8,i,bit(format,i));
 set(8,7,bit(format,6));set(8,8,bit(format,7));set(7,8,bit(format,8));
 for(let i=9;i<15;i++)set(14-i,8,bit(format,i));
 for(let i=0;i<8;i++)set(size-1-i,8,bit(format,i));
 for(let i=8;i<15;i++)set(8,size-15+i,bit(format,i));
 set(8,size-8,true);
 if(version>=7){const information=bch(version,12,0x1f25);for(let i=0;i<18;i++){const a=size-11+i%3,b=Math.floor(i/3);set(a,b,bit(information,i));set(b,a,bit(information,i))}}
 let index=0;
 for(let right=size-1;right>=1;right-=2){
  if(right===6)right=5;
  for(let vertical=0;vertical<size;vertical++){
   const y=((right+1)&2)===0?size-1-vertical:vertical;
   for(let j=0;j<2;j++){const x=right-j;if(m[y][x]!==null)continue;
    const value=index<codewords.length*8?bit(codewords[index>>3],7-(index&7)):0;
    set(x,y,!!value!==masks[mask](x,y));index++;
   }
  }
 }
 return m;
}
function penalty(m){
 const n=m.length;let score=0,dark=0;
 const line=values=>{
  let count=0,last=null;
  for(const v of values){if(v===last)count++;else{if(count>=5)score+=count-2;count=1;last=v}}
  if(count>=5)score+=count-2;
  const str=values.map(Number).join('');
  for(let i=0;i<=str.length-11;i++)if(['10111010000','00001011101'].includes(str.slice(i,i+11)))score+=40;
 };
 for(let i=0;i<n;i++){
  line(m[i]);line(m.map(row=>row[i]));
  for(let j=0;j<n;j++){dark+=Number(m[i][j]);if(i&&j&&m[i][j]===m[i-1][j]&&m[i][j]===m[i][j-1]&&m[i][j]===m[i-1][j-1])score+=3}
 }
 return score+10*Math.floor(Math.abs(dark*20-n*n*10)/(n*n));
}
export function qrMatrix(text,mask=null){
 const data=payload(text);
 if(mask!==null){if(!Number.isInteger(mask)||mask<0||mask>7)throw Error('Invalid QR mask');return draw(data,mask)}
 let best=null,score=Infinity;
 for(let i=0;i<8;i++){const candidate=draw(data,i),cost=penalty(candidate);if(cost<score){score=cost;best=candidate}}
 return best;
}
export function paintQr(canvas,text){
 const matrix=qrMatrix(text),scale=Math.max(3,Math.floor(260/(matrix.length+8))),size=(matrix.length+8)*scale;
 canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);ctx.fillStyle='#111';
 matrix.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale)}));
}
