// Makes the lighter copies in videos/watch and videos/small, in the browser: light(url, bitrate, small)
const u32=(d,o)=>d.getUint32(o), cc=(b,o)=>String.fromCharCode(...b.subarray(o,o+4));
function boxes(b,s,e){const r=[];const d=new DataView(b.buffer,b.byteOffset);while(s+8<=e){let n=u32(d,s),h=8;if(n===1){n=Number(d.getBigUint64(s+8));h=16}if(!n)n=e-s;r.push({t:cc(b,s+4),s,h,b:s+h,e:s+n});s+=n}return r}
const kid=(b,p,...path)=>{for(const t of path){p=boxes(b,p.b,p.e).find(x=>x.t===t);if(!p)return null}return p};
const raw=(b,p)=>b.slice(p.s,p.e);
function track(b,trak){const d=new DataView(b.buffer),md=kid(b,trak,'mdia'),st=kid(b,md,'minf','stbl');const g=t=>kid(b,st,t);
 const mh=kid(b,md,'mdhd'),v1=b[mh.b]===1,ts=u32(d,mh.b+(v1?20:12));
 const sz=g('stsz'),fix=u32(d,sz.b+4),n=u32(d,sz.b+8),S=[];for(let i=0;i<n;i++)S.push({size:fix||u32(d,sz.b+12+i*4),key:true});
 let k=0,t=0;const tt=g('stts');for(let i=0;i<u32(d,tt.b+4);i++){const c=u32(d,tt.b+8+i*8),q=u32(d,tt.b+12+i*8);for(let j=0;j<c;j++){S[k].dts=t;S[k].cts=t;S[k++].dur=q;t+=q}}
 const ct=g('ctts');if(ct){k=0;for(let i=0;i<u32(d,ct.b+4);i++){const c=u32(d,ct.b+8+i*8),q=d.getInt32(ct.b+12+i*8);for(let j=0;j<c;j++)S[k++].cts+=q}}
 const ss=g('stss');if(ss){S.forEach(x=>x.key=false);for(let i=0;i<u32(d,ss.b+4);i++)S[u32(d,ss.b+8+i*4)-1].key=true}
 const co=g('stco')||g('co64'),big=co.t==='co64',nc=u32(d,co.b+4),sc=g('stsc'),ne=u32(d,sc.b+4);k=0;let ei=0;
 for(let c=1;c<=nc;c++){while(ei+1<ne&&u32(d,sc.b+8+(ei+1)*12)<=c)ei++;let o=big?Number(d.getBigUint64(co.b+8+(c-1)*8)):u32(d,co.b+8+(c-1)*4);for(let j=u32(d,sc.b+12+ei*12);j--;){S[k].off=o;o+=S[k++].size}}
 const el=kid(b,trak,'edts','elst');let mt=0;if(el&&b[el.b]===0){for(let i=0;i<u32(d,el.b+4);i++){const m=d.getInt32(el.b+12+i*12);if(m>=0){mt=m;break}}}
 return{trak,ts,S,mt,st,md,total:t}}
const cat=(...a)=>{const n=a.reduce((s,x)=>s+x.length,0),r=new Uint8Array(n);let o=0;for(const x of a){r.set(x,o);o+=x.length}return r};
const W=(...v)=>{const r=new Uint8Array(v.length*4),d=new DataView(r.buffer);v.forEach((x,i)=>d.setUint32(i*4,x>>>0));return r};
const box=(t,...a)=>{const c=cat(...a);return cat(W(c.length+8),new TextEncoder().encode(t),c)};
export async function light(url,bitrate,small){
 const b=new Uint8Array(await(await fetch(url)).arrayBuffer()),top=boxes(b,0,b.length),moov=top.find(x=>x.t==='moov');
 const tr=boxes(b,moov.b,moov.e).filter(x=>x.t==='trak').map(x=>track(b,x));const isV=x=>cc(b,kid(b,x.md,'hdlr').b+8)==='vide';
 const V=tr.find(isV),A=tr.find(x=>!isV(x));
 const sd=kid(b,V.st,'stsd'),ent=boxes(b,sd.b+8,sd.e)[0],sub=boxes(b,ent.b+78,ent.e),ac=sub.find(x=>x.t==='avcC'),d=new DataView(b.buffer);
 const w=d.getUint16(ent.b+24),h=d.getUint16(ent.b+26),ow=small&&w>480?480:w,oh=small&&w>480?854:h,hex=[...b.slice(ac.b+1,ac.b+4)].map(x=>x.toString(16).padStart(2,'0')).join('');
 const us=x=>Math.round((x-V.mt)*1e6/V.ts),fps=V.S.length/(V.total/V.ts);
 let desc,err;const out=[];let n=0,lastKey=-1e9;
 const enc=new VideoEncoder({output:(c,m)=>{if(m?.decoderConfig?.description)desc=new Uint8Array(m.decoderConfig.description.slice?m.decoderConfig.description.slice(0):m.decoderConfig.description);const x=new Uint8Array(c.byteLength);c.copyTo(x);out.push({x,key:c.type==='key',ts:c.timestamp})},error:e=>err=e});
 enc.configure({codec:ow*oh>921600?'avc1.640028':'avc1.64001f',width:ow,height:oh,bitrate,framerate:Math.round(fps),bitrateMode:'variable',latencyMode:'quality',hardwareAcceleration:'prefer-hardware',avc:{format:'avc'}});
 const dec=new VideoDecoder({output:f=>{const k=f.timestamp-lastKey>=1.99e6;if(k)lastKey=f.timestamp;if(f.timestamp>=0)enc.encode(f,{keyFrame:k});f.close();n++},error:e=>err=e});
 dec.configure({codec:'avc1.'+hex,codedWidth:w,codedHeight:h,description:b.slice(ac.b,ac.e)});
 for(const s of V.S){while(dec.decodeQueueSize>8||enc.encodeQueueSize>8){if(err)throw err;await new Promise(r=>setTimeout(r,4))}dec.decode(new EncodedVideoChunk({type:s.key?'key':'delta',timestamp:us(s.cts),data:b.subarray(s.off,s.off+s.size)}))}
 await dec.flush();await enc.flush();if(err)throw err;
 for(let i=1;i<out.length;i++)if(out[i].ts<=out[i-1].ts)throw Error('reordered frames');
 const T=out.map(o=>Math.round(o.ts*V.ts/1e6)),t0=T[0];const dur=T.map((t,i)=>i+1<T.length?T[i+1]-t:V.S.at(-1).dur);
 const vs=out.map((o,i)=>({x:o.x,key:o.key,t:(T[i]-t0)/V.ts})),as=A.S.map(s=>({x:b.subarray(s.off,s.off+s.size),t:(s.dts-A.mt)/A.ts}));
 const chunks={v:[],a:[]},order=[];let i=0,j=0;for(let e=.5;i<vs.length||j<as.length;e+=.5){const c=[],q=[];while(i<vs.length&&vs[i].t<e)c.push(vs[i++]);while(j<as.length&&as[j].t<e)q.push(as[j++]);if(c.length){chunks.v.push(c);order.push(c)}if(q.length){chunks.a.push(q);order.push(q)}}
 const head=b.slice(ent.b,ent.b+78),hd=new DataView(head.buffer);hd.setUint16(24,ow);hd.setUint16(26,oh);
 const stsd=box('stsd',W(0,1),box('avc1',head,box('avcC',desc),...sub.filter(x=>x.t==='pasp'||x.t==='colr').map(x=>raw(b,x))));
 const stts=()=>{const r=[];for(const x of dur){if(r.length&&r.at(-1)[1]===x)r.at(-1)[0]++;else r.push([1,x])}return box('stts',W(0,r.length,...r.flat()))};
 const stsc=c=>{const r=[];c.forEach((q,i)=>{if(!r.length||r.at(-1)[1]!==q.length)r.push([i+1,q.length,1])});return box('stsc',W(0,r.length,...r.flat()))};
 const rebuild=(p,f)=>box(p.t,...boxes(b,p.b,p.e).map(x=>f(x)));
 const build=base=>{let o=base;const pos=new Map();for(const c of order){pos.set(c,o);for(const s of c)o+=s.x.length}
  const vst=box('stbl',stsd,stts(),box('stss',W(0,vs.filter(s=>s.key).length,...vs.flatMap((s,i)=>s.key?[i+1]:[]))),stsc(chunks.v),box('stsz',W(0,0,vs.length,...vs.map(s=>s.x.length))),box('stco',W(0,chunks.v.length,...chunks.v.map(c=>pos.get(c)))));
  const ast=box('stbl',...boxes(b,A.st.b,A.st.e).filter(x=>!['stsc','stco','co64'].includes(x.t)).map(x=>raw(b,x)),stsc(chunks.a),box('stco',W(0,chunks.a.length,...chunks.a.map(c=>pos.get(c)))));
  const tk=(t,stbl,noEdit)=>box('trak',...boxes(b,t.trak.b,t.trak.e).filter(x=>!(noEdit&&x.t==='edts')).map(x=>x.t!=='mdia'?raw(b,x):rebuild(x,y=>y.t!=='minf'?raw(b,y):rebuild(y,z=>z.t==='stbl'?stbl:raw(b,z)))));
  return box('moov',...boxes(b,moov.b,moov.e).filter(x=>x.t==='mvhd').map(x=>raw(b,x)),tk(V,vst,true),tk(A,ast,false))};
 const ft=raw(b,top.find(x=>x.t==='ftyp')),m0=build(0),all=cat(...order.flat().map(s=>s.x)),mv=build(ft.length+m0.length+8);
 return{file:cat(ft,mv,W(all.length+8),new TextEncoder().encode('mdat'),all),info:{w:ow,h:oh,fps:+fps.toFixed(2),inF:V.S.length,outF:out.length,t0,from:b.length}}}
