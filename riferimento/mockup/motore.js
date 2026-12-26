let calm=matchMedia('(prefers-reduced-motion:reduce)').matches,FORCE=1;/* 1 piena, .45 sobria */
const K={brilliant:['!!','Geniale'],great:['!','Grande mossa'],best:['★','La migliore'],good:['','Buona mossa'],book:['','Mossa di apertura'],only:['','Mossa obbligata'],inacc:['?!','Imprecisione'],mistake:['?','Errore'],blunder:['??','Errore grave'],mate:['#','Scacco matto']};
const col=k=>K[k]?.[0]?`var(--${k})`:'var(--last)';
const IT={N:'C',B:'A',R:'T',Q:'D',K:'R'},it=s=>s.replace(/[NBRQK]/g,c=>IT[c]);
const XY=s=>[s.charCodeAt(0)-97,8-s[1]],NM=(f,r)=>'abcdefgh'[f]+(8-r),IX=s=>{const[f,r]=XY(s);return r*8+f};
/* ---------- suoni sintetici ---------- */
let au=null;
function snd(k){if(!au)return;const t=au.currentTime,o=(f,d,v,w=0,ty='sine',f2)=>{const a=au.createOscillator(),b=au.createGain();a.type=ty;a.frequency.setValueAtTime(f,t+w);if(f2)a.frequency.exponentialRampToValueAtTime(f2,t+w+d);b.gain.setValueAtTime(.0001,t+w);b.gain.linearRampToValueAtTime(v,t+w+.006);b.gain.exponentialRampToValueAtTime(.0001,t+w+d);a.connect(b).connect(au.destination);a.start(t+w);a.stop(t+w+d+.02)};
 if(k=='tap'){o(210,.07,.22,0,'triangle',120)}if(k=='cap'){o(260,.06,.2,0,'triangle',110);o(150,.1,.22,.025,'triangle',70)}
 if(k=='rise'){o(180,.5,.05,0,'sine',620)}if(k=='slam'){o(120,.24,.5,0,'sine',42);o(900,.05,.08,0,'square',200)}
 if(k=='shine')[523,659,784,1047,1319].forEach((f,i)=>o(f,.55,.07,i*.06));if(k=='good')[523,784].forEach((f,i)=>o(f,.3,.07,i*.07));
 if(k=='bad'){o(233,.22,.1,0,'triangle',196);o(185,.34,.1,.13,'triangle',147)}if(k=='mate')[392,523,659,784,1047].forEach((f,i)=>o(f,.8,.08,i*.09,'triangle'))}

class Board{
 constructor(el,mini){this.el=el;this.mini=mini;this.run=0;this.at={};
  el.innerHTML='<div class="tl"><div class="sq"></div><div class="sh"></div><div class="pc"></div><div class="fx"></div><div class="top"></div><svg class="ov" viewBox="0 0 8 8"></svg></div>';
  const q=c=>el.querySelector(c);this.tl=q('.tl');this.pc=q('.pc');this.top=q('.top');this.ov=q('.ov');this.sh=q('.sh');
  q('.sq').innerHTML=Array.from({length:64},(_,i)=>{const f=i%8,r=i>>3;return`<i class="${(f+r)%2?'d':''}"><u></u>${mini?'':(f==0?`<span class="r">${8-r}</span>`:'')+(r==7?`<span class="f">${'abcdefgh'[f]}</span>`:'')}</i>`}).join('');
  q('.fx').innerHTML='<i></i>'.repeat(64);this.sq=[...q('.sq').children];this.fx=[...q('.fx').children]}
 stop(){this.run++;this.el.getAnimations({subtree:true}).forEach(a=>a.cancel());this.el.querySelectorAll('.veil').forEach(v=>v.remove());this.top.innerHTML='';this.ov.innerHTML='';this.tag?.remove();this.tag=null;this.sq.forEach(s=>{s.classList.remove('dot','cap');s.firstChild.style.opacity=0});return this.run}
 put(p,s){const b=document.createElement('b'),[f,r]=XY(s);b.style.cssText=`left:${f*12.5}%;top:${r*12.5}%;background-image:var(--${p.color+p.type})`;b.p=p;b.s=s;this.pc.append(b);return this.at[s]=b}
 set(fen,mv,kind){this.stop();this.g=new Chess(fen);this.pc.innerHTML='';this.at={};this.g.board().forEach((R,r)=>R.forEach((p,f)=>p&&this.put(p,NM(f,r))));if(mv)this.hl(mv,kind);this.chk();if(mv&&K[kind]?.[0]&&!this.mini)this.label(mv.to,kind,false)}
 hl(mv,k){for(const s of[mv.from,mv.to]){const u=this.sq[IX(s)].firstChild;u.style.background=col(k);u.style.opacity=K[k]?.[0]&&k!='mate'?.92:.62}}
 king(c){return Object.keys(this.at).find(s=>this.at[s].p.type=='k'&&this.at[s].p.color==c)}
 chk(an){if(!this.g.in_check())return;const u=this.sq[IX(this.king(this.g.turn()))].firstChild;u.style.background='radial-gradient(closest-side,#ff3b45,#ff3b45 45%,#e0434a88)';u.style.opacity=.95;if(an)u.animate([{opacity:0},{opacity:1},{opacity:.35},{opacity:.95}],{duration:520})}
 label(sq,k,anim){this.tag?.remove();const[f,r]=XY(sq),t=document.createElement('div'),L=f>4;t.className='tag'+(L?' lf':'')+(k=='inacc'||k=='mate'?' dk':'');t.style.cssText=`--c:var(--${k});top:${k=='mate'&&r<2?(r+2)*12.5:Math.max(r*12.5,2.6)}%;left:${Math.min((f+1)*12.5,97)}%`;t.innerHTML=`<em>${K[k][0]}</em><s><q>${K[k][1]}</q></s>`;this.tl.append(t);this.tag=t;if(!anim)return;
  t.animate([{transform:'translate(-50%,-50%) scale(0)'},{transform:'translate(-50%,-50%) scale(1.25)',offset:.6},{transform:'translate(-50%,-50%) scale(1)'}],{duration:260,easing:'ease-out'});
  /* la pillola si apre dal cerchio, che resta fermo al suo posto */
  const s=t.querySelector('s'),w=s.firstChild.offsetWidth,em=t.querySelector('em').offsetWidth/2;t.style.transform=`translate(${L?'calc(-100% + '+em+'px)':-em+'px'},-50%)`;
  const hold=k=='brilliant'||k=='mate'?1900:1150;s.animate([{width:0},{width:w+'px',offset:.12,easing:'linear'},{width:w+'px',offset:.88,easing:'cubic-bezier(.5,0,.2,1)'},{width:0}],{duration:hold,delay:200,easing:'cubic-bezier(.2,.9,.2,1)'})}
 dist(a){const[f,r]=XY(a);return this.sq.map((_,i)=>Math.max(Math.abs(i%8-f),Math.abs((i>>3)-r)))}
 /* onda ad anelli: le case si accendono, le tessere rimbalzano, i pezzi saltano */
 wave(o,{color,dim=0,gap=62,hop=.16,tile=.86,max=8,skip=[],peak=.95}){hop*=FORCE;tile=1-(1-tile)*FORCE;peak*=.4+.6*FORCE;const D=this.dist(o);this.fx.forEach((x,i)=>{const d=D[i],s=NM(i%8,i>>3);if(d>max)return;const dl=d*gap,q=Math.max(.25,1-d*.07);
   if(d){x.style.background=color;x.animate([{opacity:0},{opacity:peak*q,offset:.22},{opacity:0}],{duration:560,delay:dl,easing:'ease-out'});
   this.sq[i].animate([{transform:'none'},{transform:`scale(${1-(1-tile)*q})`,offset:.25},{transform:'scale(1.03)',offset:.6},{transform:'none'}],{duration:520,delay:dl,easing:'ease-out'})}
   const p=this.at[s];if(p&&hop&&d&&!skip.includes(s))p.animate([{transform:'none'},{transform:`translateY(${-hop*q*100}%) scale(1.06)`,offset:.35,easing:'ease-in'},{transform:'scale(1.04,.94)',offset:.72},{transform:'none'}],{duration:430,delay:dl+30,easing:'ease-out'})})}
 /* spegne la scacchiera; riaccende ad anelli da una casa */
 veil(keep,a,ms){const v=document.createElement('div');v.className='veil';v.style.cssText='position:absolute;inset:0;display:grid;grid-template:repeat(8,1fr)/repeat(8,1fr);z-index:3;pointer-events:none';v.innerHTML='<i style="background:#0a0c14"></i>'.repeat(64);this.top.before(v);[...v.children].forEach((x,i)=>{x.style.opacity=keep.includes(NM(i%8,i>>3))?0:a;if(ms)x.animate([{opacity:0},{opacity:x.style.opacity}],{duration:ms,easing:'ease-out'})});return v}
 unveil(v,o,gap=62,rev){const D=this.dist(o),M=Math.max(...D);let L=[];[...v.children].forEach((x,i)=>{const t=(rev?M-D[i]:D[i])*gap,a=x.style.opacity;L.push(x.animate([{opacity:a},{opacity:0}],{duration:200,delay:t,fill:'both',easing:'ease-out'}).finished)});Promise.all(L).then(()=>v.remove()).catch(()=>v.remove())}
 tilt(sq,a=5){a*=FORCE;const[f,r]=XY(sq),x=(f-3.5)/3.5,y=(r-3.5)/3.5,T=(m)=>`rotateX(${-y*a*m}deg) rotateY(${x*a*m}deg) scale(${1-.012*Math.abs(m)})`;this.tl.animate([{transform:T(0)},{transform:T(1),offset:.14},{transform:T(-.45),offset:.4},{transform:T(.18),offset:.68},{transform:T(0)}],{duration:820,easing:'ease-out'})}
 shake(a){this.tl.animate([0,1,-1,.8,-.6,.35,0].map(q=>({transform:`translateX(${q*a}cqw)`})),{duration:380})}
 out(v,dx,dy,h=1){const L=Math.hypot(dx,dy)||1;v.style.zIndex=1;v.animate([{transform:'none',opacity:1},{transform:`translate(${dx/L*60*h}%,${dy/L*60*h}%) rotate(${(dx||1)>0?34*h:-34*h}deg) scale(.55)`,opacity:0}],{duration:240+90*h,easing:'cubic-bezier(.2,.7,.4,1)',fill:'both'}).finished.then(()=>v.remove()).catch(()=>v.remove())}
 line(a,b,c,ms){const p=XY(a),q=XY(b),NS='http://www.w3.org/2000/svg',l=document.createElementNS(NS,'line');for(const[k,v]of Object.entries({x1:p[0]+.5,y1:p[1]+.5,x2:q[0]+.5,y2:q[1]+.5,stroke:c,'stroke-width':.16,'stroke-linecap':'round',pathLength:1,'stroke-dasharray':'1 1'}))l.setAttribute(k,v);this.ov.append(l);l.animate([{strokeDashoffset:1,opacity:.9},{strokeDashoffset:0,opacity:.9,offset:.35},{strokeDashoffset:0,opacity:.9,offset:.6},{strokeDashoffset:-1,opacity:.6}],{duration:ms,fill:'both',easing:'ease-in-out'}).finished.then(()=>l.remove()).catch(()=>{})}
 crack(sq){const[f,r]=XY(sq),NS='http://www.w3.org/2000/svg';for(let i=0;i<9;i++){let a=i/9*6.283+Math.random()*.5,x=f+.5,y=r+.5,d=`M${x} ${y}`;const n=3+Math.random()*4|0;for(let j=0;j<n;j++){a+=(Math.random()-.5)*1.1;const s=.35+Math.random()*.45;x+=Math.cos(a)*s;y+=Math.sin(a)*s;x=Math.max(0,Math.min(8,x));y=Math.max(0,Math.min(8,y));d+=`L${x} ${y}`}const p=document.createElementNS(NS,'path');for(const[k,v]of Object.entries({d,fill:'none',stroke:'#0a0c14','stroke-width':.055,'stroke-linejoin':'bevel',pathLength:1,'stroke-dasharray':'1 1'}))p.setAttribute(k,v);this.ov.prepend(p);p.animate([{strokeDashoffset:1,opacity:1},{strokeDashoffset:0,opacity:1,offset:.14},{strokeDashoffset:0,opacity:1,offset:.6},{strokeDashoffset:0,opacity:0}],{duration:1300,fill:'both',easing:'ease-out'})}}
 /* gioca una mossa con il suo effetto */
 async play(mv,k='good'){const me=this.stop(),ok=()=>me==this.run,z=ms=>new Promise(r=>setTimeout(r,ms));
  if(calm){const h=new Chess(this.g.fen());h.move(mv.san);this.set(h.fen(),mv,k);return}
  const e=this.at[mv.from],p=XY(mv.from),q=XY(mv.to),dx=q[0]-p[0],dy=q[1]-p[1],D=Math.hypot(dx,dy),cq=mv.flags.includes('e')?mv.to[0]+mv.from[1]:mv.to,v=mv.captured?this.at[cq]:null;
  if(v)delete this.at[cq];delete this.at[mv.from];this.at[mv.to]=e;this.g.move(mv.san);e.style.left=q[0]*12.5+'%';e.style.top=q[1]*12.5+'%';this.hl(mv,k);
  const from=`translate(${-dx*100}%,${-dy*100}%)`,hit=()=>{snd(v?'cap':'tap')};
  if(/[kq]/.test(mv.flags)){const kf=mv.flags.includes('k'),rk=mv.from[1],a=(kf?'h':'a')+rk,b=(kf?'f':'d')+rk,t=this.at[a],m=XY(b)[0]-XY(a)[0];delete this.at[a];this.at[b]=t;t.style.left=XY(b)[0]*12.5+'%';t.animate([{transform:`translate(${-m*100}%,0)`},{transform:`translate(${-m*50}%,-34%) scale(1.1)`,offset:.5},{transform:'none'}],{duration:380,delay:90,fill:'backwards',easing:'ease-in-out'})}
  const lift=k=='brilliant'||k=='blunder'&&0;
  if(lift){ /* si spegne tutto, il pezzo sale oltre la casa, resta sospeso, cade */
   const vl=this.veil([mv.from,mv.to],.74,150);this.top.append(e);snd('rise');const up=q[1]==0?46:92,S=this.sh;S.style.left=e.style.left;S.style.top=e.style.top;
   S.animate([{transform:from+' scale(.8)',opacity:.3},{transform:'translateY(18%) scale(1.35)',opacity:.75,offset:.5},{transform:'translateY(18%) scale(1.4)',opacity:.75,offset:.86},{transform:'scale(.8)',opacity:0}],{duration:900,easing:'ease-out'});
   e.animate([{transform:from,easing:'cubic-bezier(.3,0,.1,1)'},{transform:`translateY(${-up}%) scale(1.42)`,offset:.5,easing:'ease-in-out'},{transform:`translateY(${-up-7}%) scale(1.46)`,offset:.87,easing:'cubic-bezier(.7,0,1,.6)'},{transform:'none'}],{duration:900});
   await z(900);if(!ok())return;snd('slam');if(v)this.out(v,dx,dy,1.7);this.tilt(mv.to,3.6);e.animate([{transform:'scale(1.07,.92)'},{transform:'scale(.985,1.03)',offset:.45},{transform:'none'}],{duration:320,easing:'ease-out'});
   this.unveil(vl,mv.to);this.wave(mv.to,{color:'var(--brilliant)',hop:.14,tile:.84,skip:[mv.to]});setTimeout(()=>ok()&&snd('shine'),90);await z(110);if(!ok())return;this.label(mv.to,k,true);await z(420);if(!ok())return;this.pc.append(e);this.chk(1);await z(1700);return}
  e.style.zIndex=2;const ms=170+D*22;if(k=='great'||k=='mate')this.line(mv.from,mv.to,`var(--${k})`,ms+430);
  e.animate([{transform:from},{transform:`translate(${-dx*48}%,${-dy*48}%) scale(1.09)`,offset:.5},{transform:'none'}],{duration:ms,easing:'cubic-bezier(.35,.05,.2,1)'});
  await z(ms*.78);if(!ok())return;if(v)this.out(v,dx,dy);await z(ms*.22);if(!ok())return;e.style.zIndex='';hit();
  if(k=='great'){this.wave(mv.to,{color:'var(--great)',max:3,gap:70,hop:.07,tile:.9,peak:.8});this.tilt(mv.to,1.6);this.label(mv.to,k,true);snd('good');this.chk(1);await z(900)}
  else if(k=='best'){this.wave(mv.to,{color:'var(--best)',max:1,gap:60,hop:0,tile:.92,peak:.6});this.label(mv.to,k,true);this.chk(1);await z(500)}
  else if(k=='inacc'){e.animate([0,-5,4,-2,0].map(a=>({transform:`translateX(${a}%)`})),{duration:420});this.label(mv.to,k,true);snd('bad');this.chk(1);await z(600)}
  else if(k=='mistake'){ /* le case attorno cedono */
   const d=this.dist(mv.to);this.sq.forEach((s,i)=>d[i]<=2&&s.animate([{transform:'none'},{transform:`scale(${d[i]?.84+.05*d[i]:.8})`,offset:.3},{transform:`scale(${d[i]?.84+.05*d[i]:.8})`,offset:.6},{transform:'none'}],{duration:760,delay:d[i]*45,easing:'ease-out'}));e.animate([{transform:'none'},{transform:'scale(.84)',offset:.3},{transform:'scale(.84)',offset:.6},{transform:'none'}],{duration:760});this.label(mv.to,k,true);snd('bad');this.chk(1);await z(950)}
  else if(k=='blunder'){ /* il contrario del geniale: il colore scappa via e la scacchiera si crepa */
   snd('slam');snd('bad');this.shake(1.1);this.crack(mv.to);const vl=this.veil([mv.from,mv.to],.6),D2=this.dist(mv.to);[...vl.children].forEach((x,i)=>x.animate([{opacity:0},{opacity:x.style.opacity}],{duration:170,delay:D2[i]*38,fill:'backwards'}));this.label(mv.to,k,true);await z(1050);if(!ok())return;this.unveil(vl,mv.to,42,true);this.chk(1);await z(600)}
  else if(k=='mate'){const c=this.g.turn(),ks=this.king(c),R=this.at[ks];if(!R)return;this.chk(1);await z(260);if(!ok())return;const vl=this.veil([ks,mv.to],.8,260);this.top.append(R,e);await z(420);if(!ok())return;
   R.style.transformOrigin='50% 88%';const s=XY(ks)[0]>4?-1:1;R.animate([{transform:'none'},{transform:`rotate(${-7*s}deg)`,offset:.28,easing:'cubic-bezier(.6,0,1,.7)'},{transform:`rotate(${92*s}deg)`,offset:.68},{transform:`rotate(${80*s}deg)`,offset:.82},{transform:`rotate(${90*s}deg)`}],{duration:760,fill:'forwards'});await z(520);if(!ok())return;snd('slam');this.tilt(ks,3);this.unveil(vl,ks,70);this.wave(ks,{color:'#fff',gap:74,hop:.16,tile:.84,peak:.8,skip:[ks]});snd('mate');await z(160);if(!ok())return;this.label(mv.to,k,true);await z(900);if(!ok())return;this.pc.append(e);
   for(let n=0;n<2&&ok();n++){Object.values(this.at).filter(x=>x.p.color!=c).forEach((x,i)=>x.animate([{transform:'none'},{transform:'translateY(-10%)',offset:.45},{transform:'none'}],{duration:380,delay:i*45,easing:'ease-in-out'}));await z(760)}}
  else{this.chk(1);await z(120)}}
}


/* muovere: tocca e tocca, oppure trascina */
function handle(B,may,done){const el=B.el;let sel=null;const at=e=>{const b=el.getBoundingClientRect(),f=Math.floor((e.clientX-b.left)/b.width*8),r=Math.floor((e.clientY-b.top)/b.height*8);return f>=0&&f<8&&r>=0&&r<8?NM(f,r):null};
 const pick=s=>{B.sq.forEach(x=>x.classList.remove('dot','cap'));sel=s;if(s)B.g.moves({square:s,verbose:true}).forEach(m=>{const c=B.sq[IX(m.to)].classList;c.add('dot');if(m.captured)c.add('cap')})},isT=s=>B.sq[IX(s)].classList.contains('dot'),fin=(a,b)=>{pick(null);done(a,b)};
 el.addEventListener('pointerdown',e=>{if(!may())return;const s=at(e);if(!s)return;if(sel&&sel!=s&&isT(s))return fin(sel,s);const p=B.g.get(s);if(!p||p.color!=B.g.turn())return pick(null);pick(s);const b=B.at[s],x0=e.clientX,y0=e.clientY;let mv=false;e.preventDefault();
  const mm=q=>{const X=q.clientX-x0,Y=q.clientY-y0;if(!mv&&Math.hypot(X,Y)<6)return;mv=true;b.style.zIndex=9;b.style.transform=`translate(${X}px,${Y}px) scale(1.1)`},up=q=>{removeEventListener('pointermove',mm);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);b.style.transform='';b.style.zIndex='';if(mv){const t=at(q);if(t&&t!=s&&isT(t))fin(s,t)}};addEventListener('pointermove',mm);addEventListener('pointerup',up);addEventListener('pointercancel',up)})}
