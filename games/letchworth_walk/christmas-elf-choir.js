/* Christmas overlay for A Walk Round Letchworth: the Elf Choir from the Festive Walk (games/festive_walk)
   visits the town centre and sings Carol of the Bells on the paved square where Eastcheap meets Leys Avenue.
   Across the fountain from them stand a Christmas tree, Santa and Ant, as in the Festive Walk: clicking Ant
   opens the site's "Ask AI Ant" chat (chat-widget.js, loaded by this file only while the overlay shows).

   It shows from 1 December to 6 January (SEASON below). Preview it at other times with ?elves=on,
   or hide it with ?elves=off.

   To remove it for good, delete this file and the two lines marked "Christmas Elf Choir" in index.html.

   The arrangement, words and synthesised voices are the same as on the Elf Choir page
   (music/carol_of_the_bells) and in the Festive Walk. The singing fades in as you walk up to the choir;
   M or the music-note button turns it on and off. With reduced motion the elves stand still and sing. */

const SEASON={from:'12-01',to:'01-06'}; // inclusive, MM-DD; may wrap over the new year

export function inSeason(date=new Date()){
  try{const q=new URLSearchParams(location.search).get('elves');if(q==='on')return true;if(q==='off')return false}catch(e){}
  const md=s=>{const[m,d]=s.split('-');return+m*100+ +d},today=(date.getMonth()+1)*100+date.getDate(),from=md(SEASON.from),to=md(SEASON.to);
  return from<=to?today>=from&&today<=to:today>=from||today<=to;
}

// where they stand: on the paved square at the corner of Eastcheap and Leys Avenue, just north of its fountain,
// facing the junction (map metres; rot turns them to face the way their +z points)
const SPOT={x:46.5,z:-228.5,rot:2.2};

export function addElfChoir({THREE,scene,camera,player,makePerson,pm,gadd,reduceMotion,started,modalOpen}){
  const RM=()=>reduceMotion(),rand=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
  const hex=n=>'#'+n.toString(16).padStart(6,'0');
  const cs=Math.cos(SPOT.rot),sn=Math.sin(SPOT.rot),toW=(lx,lz)=>({x:SPOT.x+lx*cs+lz*sn,z:SPOT.z-lx*sn+lz*cs});
  const mat=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.8,flatShading:true,...o});
  const mesh=(geo,m,x,y,z,parent,shadow=true)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=shadow;o.receiveShadow=true;parent.add(o);return o};
  const box=(w,h,d,m,x,y,z,p,s)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p,s);
  const cyl=(rt,rb,h,m,x,y,z,p,seg=8)=>mesh(new THREE.CylinderGeometry(rt,rb,h,seg),m,x,y,z,p);
  const sph=(r,m,x,y,z,p,seg=8)=>mesh(new THREE.SphereGeometry(r,seg,Math.max(4,seg>>1)),m,x,y,z,p,false);
  const matWood=mat(0x7a5232),matSnow=mat(0xf4f6fa,{roughness:.95}),matGold=mat(0xd8ae48,{metalness:.5,roughness:.35}),matGreen=mat(0x2f6a3a),matDark=mat(0x2a1a10);
  const stripe=(()=>{const c=document.createElement('canvas');c.width=16;c.height=64;const x=c.getContext('2d');x.fillStyle='#f4f1e8';x.fillRect(0,0,16,64);x.fillStyle='#c0202a';
    for(let i=0;i<4;i++){x.beginPath();x.moveTo(0,i*16);x.lineTo(16,i*16+8);x.lineTo(16,i*16+16);x.lineTo(0,i*16+8);x.fill()}const t=new THREE.CanvasTexture(c);t.wrapT=THREE.RepeatWrapping;t.repeat.set(1,3);t.colorSpace=THREE.SRGBColorSpace;return t})();
  const matStripe=new THREE.MeshStandardMaterial({map:stripe,roughness:.5});

  const PARTS=[
    {id:'S',name:'Sopranos',col:0xff6b6b,dark:0xb8394a,level:1,male:false,elves:[['Noelle',0xc98a2b],['Merry',0x2b1b12]]},
    {id:'A',name:'Altos',col:0xffc94a,dark:0xb8861c,level:.85,male:false,elves:[['Ivy',0xb5532a],['Clementine',0x6b3e1f]]},
    {id:'T',name:'Tenors',col:0x5ec8ff,dark:0x2a7fb3,level:.85,male:true,elves:[['Rowan',0x3d2a1c],['Tannen',0x8f8a84]]},
    {id:'B',name:'Basses',col:0xb18cff,dark:0x6d48c4,level:1.1,male:true,elves:[['Bram',0x2b1b12],['Garland',0xc98a2b]]}];
  const PART=Object.fromEntries(PARTS.map(p=>[p.id,p]));

  // ---------- the score: 35 bars of 3/4, built exactly as on the Elf Choir page ----------
  const SYL=[['Shche-','dryk,','shche-','dryk,','shched-','ri-','voch-','ka,'],['Pry-','le-','ti-','la','la-','sti-','voch-','ka,'],['Sta-','la','so-','bi','shche-','be-','ta-','ty,'],['Ho-','spo-','da-','rya','vy-','kly-','ka-','ty:'],
   ['Viy-','dy,','viy-','dy,','ho-','spo-','da-','ryu,'],['Po-','dy-','vy-','sya','na','ko-','sha-','ry:'],['Tam','o-','vech-','ky','po-','ko-','ty-',"lys',"],['A','yah-','nych-','ky','na-','ro-','dy-',"lys'."],
   ['V te-','be','to-','var',"ves'",'kho-','ro-','shyi,'],['Bu-','desh','ma-','ty','mir-','ku','hro-','shei.'],['Khoch','ne','hro-','shi,','to','po-','lo-','va,'],['V te-','be','zhin-','ka','chor-','no-','bro-','va.']];
  const NOTES=[],BPS=144/60;let TOTAL=0;
  {const midi=n=>{const m=/^([A-G])(b|#)?(\d)$/.exec(n);return 12*(+m[3]+1)+{C:0,D:2,E:4,F:5,G:7,A:9,B:11}[m[1]]+(m[2]==='b'?-1:m[2]==='#'?1:0)};
   const down8=n=>n.replace(/\d$/,d=>String(+d-1)),vowel=s=>{s=s.toLowerCase();if(s==='oo')return'u';const m=/[aeiou]/.exec(s);return m?m[0]:'y'};
   const R_OST=[1,.5,.5,1],R_RUN=[1,1,.5,.5],four=(a,d)=>[a,a,a,d||a],seq=rows=>c=>rows[c][0].map((n,i)=>({n,d:rows[c][1][i]})),hold=arr=>c=>[{n:arr[c],d:3,pad:true}];
   const BELL=['Bb4','A4','Bb4','G4'],S_MEL=[[['D5','D5','C5','Bb4'],R_RUN],[['C5','A4','Bb4','C5'],R_OST],[['Bb4','G4','Bb4','C5'],R_RUN],[['A4','G4','F#4','A4'],R_OST]];
   const GEN={sBell:seq(four([BELL,R_OST])),sHigh:seq(four([['D5','C5','D5','Bb4'],R_OST],[['D5','C5','D5','A4'],R_OST])),aBell:seq(four([BELL,R_OST],[['Bb4','A4','Bb4','F#4'],R_OST])),
    tBell:seq(four([['Bb3','A3','Bb3','G3'],R_OST],[['Bb3','A3','Bb3','F#3'],R_OST])),sMel:seq(S_MEL),
    aMel:seq([[['Bb4','Bb4','A4','G4'],R_RUN],[['A4','F4','G4','A4'],R_OST],[['G4','Eb4','G4','G4'],R_RUN],[['F#4','E4','D4','F#4'],R_OST]]),tMel:seq(S_MEL.map(([ns,r])=>[ns.map(down8),r])),
    aHum:hold(['D4','D4','Eb4','D4']),tHum:hold(['Bb3','A3','G3','F#3']),bHum:hold(['G2','F2','Eb2','D2']),
    bWords:seq([['G2','G2','D3','G2'],['F2','F2','C3','F2'],['Eb2','Eb2','Bb2','Eb2'],['D2','D2','A2','D2']].map(ns=>[ns,R_OST]))};
   const FULL={S:'sBell',A:'aHum',T:'tHum',B:'bHum'},MID={S:'sMel',A:'aMel',T:'tBell',B:'bHum'},PEAK={S:'sHigh',A:'aBell',T:'tMel',B:'bWords'};
   const SECTIONS=[{lines:[0,1],dyn:[.5,.56],parts:{S:'sBell'}},{lines:[2,3],dyn:[.6,.64],parts:{S:'sBell',A:'aHum'}},{lines:[4,5],dyn:[.68,.72],parts:FULL},{lines:[6,7],dyn:[.78,.82],parts:MID},
    {lines:[8,9],dyn:[.9,.95],parts:PEAK},{lines:[8,9],dyn:[1,1],parts:PEAK},{lines:[10,11],dyn:[.8,.72],parts:MID},{lines:[0,1],dyn:[.6,.5],parts:FULL},{lines:[0],dyn:[.4],parts:FULL}];
   const note=(part,n,start,dur,syl,dyn,pad,fin)=>NOTES.push({part,midi:midi(n),start,dur,vowel:vowel(syl),vel:dyn*(start%3===0?1.06:.95),pad:!!pad,final:!!fin});
   let beat=0;
   for(const sec of SECTIONS)sec.lines.forEach((li,k)=>{for(let h=0;h<2;h++){const c=(beat/3)%4;
    for(const pid in sec.parts){let t=beat;GEN[sec.parts[pid]](c).forEach((x,j)=>{note(pid,x.n,t,x.d,x.pad?'oo':SYL[li][h*4+j],sec.dyn[k],x.pad);t+=x.d})}beat+=3}});
   for(const[p,n]of[['S','G4'],['A','D4'],['T','Bb3'],['B','G2']])note(p,n,beat,3,'oo',.38,true,true);
   TOTAL=beat+3;NOTES.sort((a,b)=>a.start-b.start)}
  const LOOP=TOTAL+6; // two quiet bars, then from the top
  const BY=Object.fromEntries(PARTS.map(p=>[p.id,NOTES.filter(n=>n.part===p.id)]));

  // ---------- the riser, an arch of four bells (one per part) and the singers ----------
  const g=new THREE.Group();g.position.set(SPOT.x,0,SPOT.z);g.rotation.y=SPOT.rot;scene.add(g);
  box(4.2,.25,1.1,matWood,0,.125,.45,g);box(4.2,.65,1.1,matWood,0,.325,-.62,g);box(4.24,.06,1.12,matSnow,0,.67,-.62,g,false);box(4.24,.04,.2,matSnow,0,.27,.9,g,false);
  for(const sx of[-1,1]){cyl(.1,.1,3.1,matStripe,sx*2.3,1.55,-.7,g,10);sph(.16,matGold,sx*2.3,3.18,-.7,g,10)}
  box(4.7,.16,.16,matGreen,0,3,-.7,g);
  const BULB_COLS=[0xff4a4a,0xffd24a,0x4ad2ff,0x7aff6a],bulbMats=BULB_COLS.map(c=>new THREE.MeshBasicMaterial({color:c}));
  for(let i=0;i<=14;i++)sph(.06,bulbMats[i%4],-2.2+i*4.4/14,2.92,-.58,g,6);
  const bells={};
  PARTS.forEach((P,i)=>{const pv=new THREE.Group();pv.position.set(-1.35+i*.9,2.92,-.7);g.add(pv);const bm=mat(P.col,{metalness:.55,roughness:.3,emissive:P.dark,emissiveIntensity:.25});
    cyl(.015,.015,.14,matDark,0,-.07,0,pv,4);cyl(.07,.2,.28,bm,0,-.28,0,pv,12);sph(.05,mat(P.dark),0,-.44,0,pv,8);bells[P.id]=pv});
  // solid for walkers and the camera
  {const c=[[-2.45,-1.25],[2.45,-1.25],[2.45,1.05],[-2.45,1.05]].map(([a,b])=>{const w=toW(a,b);return[w.x,w.z]}),xs=c.map(p=>p[0]),zs=c.map(p=>p[1]);
   gadd(Math.min(...xs)-1,Math.min(...zs)-1,Math.max(...xs)+1,Math.max(...zs)+1,{poly:c,h:.7})}

  const OPEN={a:1,o:.8,e:.75,u:.55,i:.5,y:.55},mouthMat=mat(0x5b1622),SKIN=['#f0c8a0','#c98b62','#e8b48f','#a86b45'],ELF=.7;
  const slots={S:[[-1.35,.45],[-.45,.45]],A:[[.45,.45],[1.35,.45]],T:[[-1.55,-.62],[-.6,-.62]],B:[[.6,-.62],[1.55,-.62]]};
  const hatG=new THREE.ConeGeometry(.21,.55,8).translate(0,.27,0),earG=new THREE.ConeGeometry(.05,.16,5),mouthG=new THREE.BoxGeometry(.11,.05,.02),bellG=new THREE.SphereGeometry(.05,6,4);
  const elves=[];
  for(const P of PARTS)P.elves.forEach(([name,hair],k)=>{const[lx,lz]=slots[P.id][k],front=lz>0;
    const m=makePerson(hex(P.col),hex(hair),hex(P.dark),'#f4f1e8',true),u=m.userData;m.scale.setScalar(ELF);
    m.position.set(lx,front?.25:.65,lz);g.add(m);
    const skin=SKIN[(k+P.id.charCodeAt(0))%4];m.traverse(o=>{if(o.isMesh&&o.geometry.type==='IcosahedronGeometry'&&o.position.y===1.8){o.material=pm(skin);u.head=o}});
    const hat=new THREE.Mesh(hatG,pm(hex(P.col)));hat.position.set(0,.12,-.02);hat.rotation.x=-.35;hat.castShadow=true;u.head.add(hat);
    const pom=new THREE.Mesh(bellG,matGold);pom.position.y=.55;hat.add(pom);
    for(const s of[-1,1]){const e=new THREE.Mesh(earG,pm(skin));e.position.set(s*.21,.02,0);e.rotation.z=-s*1.25;u.head.add(e)}
    const mouth=new THREE.Mesh(mouthG,mouthMat);mouth.position.set(0,-.08,.19);u.head.add(mouth);
    const book=new THREE.Group();book.position.set(0,1.2,.62);book.rotation.x=-.75;m.add(book);box(.44,.3,.03,mat(P.dark),0,0,0,book,false);box(.4,.27,.02,mat(0xfaf6ec),0,0,.02,book,false);
    u.armL.rotation.set(-1.05,0,.38);u.armR.rotation.set(-1.05,0,-.38); // both hands on the songbook
    elves.push({part:P.id,m,u,mouth,base:m.position.y,open:0,sing:0,ph:rand(0,6.283),gusto:rand(.85,1.1)})});

  // floating notes over whichever part is singing
  const noteTex=PARTS.map(P=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.fillStyle=hex(P.col);x.font='700 52px Georgia, serif';x.textAlign='center';x.textBaseline='middle';
    x.fillText(Math.random()<.5?'♪':'♫',32,36);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t});
  const floats=[];for(let i=0;i<10;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({transparent:true,depthWrite:false,opacity:0}));s.scale.setScalar(.32);s.visible=false;scene.add(s);floats.push({s,t:1})}
  let floatN=0;const wp=new THREE.Vector3();
  function floatNote(pid){if(RM()||Math.random()<.35)return;const es=elves.filter(e=>e.part===pid),e=es[(Math.random()*es.length)|0],f=floats[floatN++%floats.length];
    f.s.material.map=noteTex[PARTS.indexOf(PART[pid])];f.s.material.needsUpdate=true;f.t=0;e.u.head.getWorldPosition(wp);f.x=wp.x+rand(-.15,.15);f.y=wp.y+.45;f.z=wp.z+rand(-.15,.15);f.dx=rand(-.3,.3);f.s.visible=true}

  // ---------- voices: sawtooth "singers" through vowel formant filters and a little reverb, as on the Elf Choir page ----------
  let AC=null,master=null,bus=null,pan=null,T0=null,onAC=false,loopN=0,idx=0,soundOn=true;const lvl={},vib={};
  const FORM={a:[800,1150,2900],e:[500,1750,2500],i:[330,2000,2800],y:[400,1700,2500],o:[450,800,2830],u:[325,700,2530]};
  function initAudio(){try{AC=new(window.AudioContext||window.webkitAudioContext)();master=AC.createGain();master.connect(AC.destination);
    const comp=AC.createDynamicsCompressor();comp.threshold.value=-18;comp.ratio.value=4;bus=AC.createGain();bus.gain.value=0;comp.connect(bus);
    if(AC.createStereoPanner){pan=AC.createStereoPanner();bus.connect(pan).connect(master)}else bus.connect(master);
    const verb=AC.createConvolver(),len=Math.floor(AC.sampleRate*2.4),ir=AC.createBuffer(2,len,AC.sampleRate);
    for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3.2)}verb.buffer=ir;const wet=AC.createGain();wet.gain.value=.3;verb.connect(wet).connect(comp);
    for(const P of PARTS){const l=AC.createGain();l.gain.value=P.level;l.connect(comp);l.connect(verb);lvl[P.id]=l;
      const lfo=AC.createOscillator(),dep=AC.createGain();lfo.frequency.value=5+Math.random()*.8;dep.gain.value=16;lfo.connect(dep);lfo.start();vib[P.id]=dep}}catch(e){AC=null;bus=null}}
  // browsers only allow sound after a click or key press
  const wake=()=>{if(!soundOn)return;if(!AC)initAudio();if(AC&&AC.state==='suspended')AC.resume().catch(()=>{})};
  addEventListener('pointerdown',wake,true);addEventListener('keydown',wake,true);
  function voice(n,when,dur){const P=PART[n.part],f0=440*Math.pow(2,(n.midi-69)/12),env=AC.createGain(),peak=.2*n.vel,atk=n.pad?.14:.03,rel=n.final?1.4:n.pad?.12:.06,end=when+dur,stopAt=end+rel*2+.05;
    env.gain.setValueAtTime(0,when);env.gain.linearRampToValueAtTime(peak,when+atk);env.gain.setTargetAtTime(peak*.78,when+atk,.25);env.gain.setTargetAtTime(0,end,rel/3);
    const src=AC.createGain();src.gain.value=.34;
    const oscs=[-8,0,8].map(c=>{const o=AC.createOscillator();o.type='sawtooth';o.frequency.value=f0;o.detune.value=c;vib[n.part].connect(o.detune);o.connect(src);o.start(when);o.stop(stopAt);return o});
    const fm=FORM[n.vowel]||FORM.a,k=P.male?.88:1;
    [3,2,1].forEach((gn,i)=>{const bp=AC.createBiquadFilter();bp.type='bandpass';bp.frequency.value=Math.max(fm[i]*k,i===0?f0*1.1:0);bp.Q.value=6+i*2;const bg=AC.createGain();bg.gain.value=gn;src.connect(bp).connect(bg).connect(env)});
    const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=Math.min(1200,f0*4);const lg=AC.createGain();lg.gain.value=.45;src.connect(lp).connect(lg).connect(env);env.connect(lvl[n.part]);
    oscs[0].onended=()=>{for(const o of oscs)try{vib[n.part].disconnect(o.detune)}catch(e){}env.disconnect()}}
  const clock=()=>AC?AC.currentTime:performance.now()/1000;
  function active(pid,at){const a=BY[pid];for(let i=0;i<a.length;i++){const n=a[i];if(n.start>at)break;if(at<n.start+n.dur*(n.pad?.99:.9))return i}return-1}
  const state=Object.fromEntries(PARTS.map(P=>[P.id,{idx:-1,note:null,onset:-10}]));
  const right=new THREE.Vector3();

  // ---------- a sound on/off button with the camera controls, and M ----------
  const btn=document.createElement('button');btn.type='button';btn.className='cb';btn.id='choirBtn';btn.innerHTML='<span aria-hidden="true">&#9835;</span>';
  const setSound=on=>{soundOn=on;btn.setAttribute('aria-pressed',String(on));btn.setAttribute('aria-label',`Elf Choir singing (M): ${on?'on':'off'}`);btn.title=`Elf Choir singing: ${on?'on':'off'} (M)`;if(on)wake()};
  setSound(true);btn.onclick=()=>setSound(!soundOn);document.getElementById('controls')?.appendChild(btn);
  addEventListener('keydown',e=>{if(e.key.toLowerCase()!=='m'||e.ctrlKey||e.metaKey||e.altKey||!started()||modalOpen()||document.querySelector('dialog[open]'))return;setSound(!soundOn)});

  // ---------- a line in the intro's key list and a credit in the info dialog ----------
  const keysDl=document.querySelector('#intro .keys');
  if(keysDl){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent='Elf Choir';
    dd.innerHTML='For Christmas, the Elf Choir from the Festive Walk is singing Carol of the Bells where Eastcheap meets Leys Avenue, and Santa and Ant are by the tree on the other side of the fountain. Walk up close to hear the choir; <kbd>M</kbd> or the &#9835; button turns their singing on and off. Click Ant to ask anything about this site.';
    keysDl.insertBefore(dd,keysDl.lastElementChild.previousElementSibling);keysDl.insertBefore(dt,dd)}
  const infoDl=document.querySelector('#site-info-dialog dl');
  if(infoDl){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent='Elf Choir';
    dd.innerHTML='Visiting from the <a href="../festive_walk/" style="color:inherit">Festive Walk</a>, singing Mykola Leontovych&rsquo;s <i lang="uk-Latn">Shchedryk</i> (Carol of the Bells), public domain';infoDl.append(dt,dd)}

  // ---------- across the fountain from the choir: a Christmas tree, Santa, and Ant, who opens the "Ask AI Ant" chat ----------
  // The tree, Santa and Ant are built as in the Festive Walk. Ant turns to face you and waves every few seconds; click Ant,
  // or the Ask AI Ant button that shows when you are right next to him, to open the site's chat (chat-widget.js, loaded only with this overlay).
  const matBlack=mat(0x111111),matRed=mat(0xb3202a),matPine=mat(0x1d4a30),matFur=mat(0xf6f4ee);
  const cone=(r,h,m,x,y,z,p,seg=8)=>mesh(new THREE.ConeGeometry(r,h,seg),m,x,y,z,p);
  const limb=(w,h,d,m,y)=>{const p=new THREE.Group();box(w,h,d,m,0,y,0,p);return p};
  function makeFigure(o){const g=new THREE.Group(),inner=new THREE.Group();g.add(inner);
    const coat=mat(o.coat),pants=mat(o.pants||0x2a2a2a),skin=mat(o.skin||0xf0c8a0),boot=mat(o.boot||0x1a1a1a),bw=o.belly?1.45:1;
    const lL=limb(.2,.75,.22,pants,-.37),lR=limb(.2,.75,.22,pants,-.37);lL.position.set(-.13,.8,0);lR.position.set(.13,.8,0);inner.add(lL,lR);
    for(const L of[lL,lR])box(.24,.16,.32,boot,0,-.72,.04,L);
    box(.6*bw,.78,.38*bw,coat,0,1.2,0,inner);box(.62*bw,.12,.4*bw,mat(0x1a1410),0,.98,0,inner);box(.14,.1,.03,matGold,0,.98,.2*bw+.01,inner,false);
    if(o.fur){box(.64*bw,.1,.42*bw,matFur,0,.83,0,inner);box(.12,.78,.02,matFur,0,1.2,.19*bw+.01,inner,false)}
    const head=new THREE.Group();head.position.y=1.79;inner.add(head);box(.36,.38,.34,skin,0,0,0,head);
    for(const sx of[-1,1])box(.05,.05,.02,matBlack,sx*.08,.04,.175,head,false);sph(.045,mat(0xe89880),0,-.02,.18,head,6);
    if(o.beard){box(.4,.3,.12,matFur,0,-.2,.16,head);box(.3,.08,.05,matFur,0,-.04,.19,head,false)}
    if(o.hair)box(.38,.14,.36,mat(o.hair),0,.17,-.02,head); // the hair on top of the head
    if(o.shortHair){const hm=mat(o.hair);box(.38,.26,.06,hm,0,.05,-.17,head);for(const sx of[-1,1])box(.03,.16,.24,hm,sx*.185,.1,-.05,head,false);
      for(let i=0;i<5;i++)box(.07,.06,.07,hm,-.14+i*.07,.25+(i%2)*.02,.08-(i%3)*.03,head,false)} // short, slightly spiky on top
    if(o.glasses){const gm=mat(o.glasses,{roughness:.4});
      for(const sx of[-1,1]){const x=sx*.085;box(.14,.025,.02,gm,x,.095,.185,head,false);box(.14,.02,.02,gm,x,-.01,.185,head,false);
        for(const ex of[-1,1])box(.02,.125,.02,gm,x+ex*.06,.043,.185,head,false);box(.02,.02,.2,gm,sx*.185,.08,.08,head,false)}
      box(.05,.02,.02,gm,0,.075,.185,head,false)}
    if(o.smile){const mm=mat(0x6a1e1e);box(.13,.025,.02,mm,0,-.1,.175,head,false);for(const sx of[-1,1])box(.03,.025,.02,mm,sx*.07,-.085,.175,head,false)}
    if(o.hat){const hat=new THREE.Group();hat.position.y=.2;head.add(hat);box(.42,.1,.4,matFur,0,0,0,hat);const c=cone(.19,o.hatLen||.55,mat(o.hat),0,(o.hatLen||.55)/2+.03,0,hat,8);c.rotation.z=-.25;c.position.x=.06;sph(.07,matFur,.18,(o.hatLen||.55)-.02,0,hat,8)}
    const aL=limb(.16,.66,.18,coat,-.3),aR=limb(.16,.66,.18,coat,-.3);aL.position.set(-.33*bw-.04,1.55,0);aR.position.set(.33*bw+.04,1.55,0);inner.add(aL,aR);
    for(const A of[aL,aR]){box(.18,.1,.2,matFur,0,-.6,0,A,false);box(.13,.13,.13,o.gloves?mat(o.gloves):skin,0,-.7,0,A)}
    if(o.band){const bm=mat(o.band);box(.62*bw,.09,.4*bw,bm,0,1.36,0,inner,false);for(const A of[aL,aR])box(.18,.08,.2,bm,0,-.36,0,A,false)} // a festive jumper band
    g.scale.setScalar(o.scale||1);g.userData={aL,aR,head};return g}

  // the tree, scaled down from the Festive Walk's to fit the square
  const TREE={x:45,z:-249,k:.62},tg=new THREE.Group();tg.position.set(TREE.x,0,TREE.z);tg.scale.setScalar(TREE.k);scene.add(tg);
  cyl(.5,.7,2,matDark,0,1,0,tg);
  for(const[r,h,y]of[[4.6,3.6,2],[3.8,3.2,4.2],[3,2.8,6.2],[2.2,2.4,8],[1.4,2,9.6]])cone(r,h,matPine,0,y,0,tg,14).rotation.y=y;
  const starShape=new THREE.Shape();for(let i=0;i<10;i++){const r=i%2?.32:.8,a=i*Math.PI/5+Math.PI/2;i?starShape.lineTo(Math.cos(a)*r,Math.sin(a)*r):starShape.moveTo(Math.cos(a)*r,Math.sin(a)*r)}
  const star=new THREE.Mesh(new THREE.ExtrudeGeometry(starShape,{depth:.18,bevelEnabled:false}),new THREE.MeshBasicMaterial({color:0xffd04a}));star.position.set(0,11.3,-.09);tg.add(star);
  {const m4=new THREE.Matrix4(),c=new THREE.Color(),at=[[],[],[],[]];
   for(let i=0;i<110;i++){const y=1.3+i/110*9.4,f=1-(y-1)/10.3,a=i*2.4,r=4.4*f+.05;at[i%4].push([Math.cos(a)*r,y,Math.sin(a)*r])}
   const lg=new THREE.SphereGeometry(.11,8,6);at.forEach((ps,k)=>{const im=new THREE.InstancedMesh(lg,bulbMats[k],ps.length);ps.forEach((p,i)=>{m4.makeTranslation(...p);im.setMatrixAt(i,m4)});tg.add(im)});
   const baubles=new THREE.InstancedMesh(new THREE.SphereGeometry(.22,12,8),mat(0xffffff,{metalness:.8,roughness:.25,flatShading:false}),40);
   for(let i=0;i<40;i++){const y=1.6+Math.random()*8,f=1-(y-1)/10.3,a=Math.random()*6.283,r=4.3*f;m4.makeTranslation(Math.cos(a)*r,y-.1,Math.sin(a)*r);baubles.setMatrixAt(i,m4);baubles.setColorAt(i,c.set([0xc4202a,0xd8ae48,0x2a5aa8,0xe8e8f0][i%4]))}
   baubles.castShadow=true;tg.add(baubles);
   const cols=[0xc4202a,0x2f7a3a,0x2a5aa8,0xd8ae48,0x8a2a8a,0xf2efe6];
   for(let i=0;i<14;i++){const a=i/14*6.283+Math.random()*.2,r=5+Math.random()*.6,s=.6+Math.random()*.35,col=cols[i%cols.length],rib=col===0xd8ae48?matRed:matGold;
     const p=new THREE.Group();p.position.set(Math.cos(a)*r,0,Math.sin(a)*r);p.rotation.y=Math.random()*3;tg.add(p);const w=s*(.8+Math.random()*.5),h=s*(.6+Math.random()*.6),d=s*(.8+Math.random()*.5);
     box(w,h,d,mat(col),0,h/2,0,p);box(w+.02,h+.02,d*.18,rib,0,h/2,0,p,false);box(w*.18,h+.02,d+.02,rib,0,h/2,0,p,false)}}
  gadd(TREE.x-5,TREE.z-5,TREE.x+5,TREE.z+5,{tree:[TREE.x,TREE.z,4.6*TREE.k+.5]});

  // Santa, and Ant beside him, in front of the tree and facing the fountain
  const SANTA={x:49.4,z:-245,rot:.76},ANT={x:51.3,z:-243.8,rot:.5};
  const santa=makeFigure({coat:0xc4202a,pants:0xc4202a,boot:0x111111,hat:0xc4202a,beard:true,fur:true,belly:true,scale:1.12,gloves:0x1a1a1a,hatLen:.5});
  santa.position.set(SANTA.x,0,SANTA.z);santa.rotation.y=SANTA.rot;scene.add(santa);gadd(SANTA.x-2,SANTA.z-2,SANTA.x+2,SANTA.z+2,{tree:[SANTA.x,SANTA.z,.5]});
  const ant=makeFigure({coat:0x2f6fb5,pants:0x2a3a5a,boot:0x4a3020,skin:0xeec0a0,hair:0x3a2e28,shortHair:true,glasses:0x3a1216,smile:true,band:0xf2efe6});
  ant.position.set(ANT.x,0,ANT.z);ant.rotation.y=ANT.rot;scene.add(ant);gadd(ANT.x-2,ANT.z-2,ANT.x+2,ANT.z+2,{tree:[ANT.x,ANT.z,.45]});
  const antHit=new THREE.Mesh(new THREE.SphereGeometry(.75,8,6),new THREE.MeshBasicMaterial({visible:false}));antHit.position.y=1.1;ant.add(antHit);
  const bubble=(()=>{const c=document.createElement('canvas');c.width=512;c.height=176;const x=c.getContext('2d'),W=512,H=176;
    const rr=(X,Y,w,h,r)=>{x.beginPath();x.roundRect(X,Y,w,h,r)};
    x.fillStyle='#fff6e0';rr(8,8,W-16,H-48,40);x.fill();x.beginPath();x.moveTo(W/2-22,H-42);x.lineTo(W/2,H-6);x.lineTo(W/2+22,H-42);x.fill();
    x.strokeStyle='#d8b56a';x.lineWidth=6;rr(8,8,W-16,H-48,40);x.stroke();
    x.fillStyle='#1d3523';x.textAlign='center';x.textBaseline='middle';x.font='700 60px Fraunces, Georgia, serif';x.fillText('Ask me anything!',W/2,(H-40)/2+4);
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthWrite:false,fog:false}));s.scale.set(1.7,.585,1);s.visible=false;ant.add(s);s.position.set(0,2.75,0);return s})();

  // the chat: the site-wide "Ask AI Ant" panel, themed to match the walk and opened from Ant instead of its avatar button
  {const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('../../chat-widget.css',import.meta.url).href;document.head.appendChild(css);
   const js=document.createElement('script');js.src=new URL('../../chat-widget.js',import.meta.url).href;js.setAttribute('data-launcher','none');document.head.appendChild(js);
   const st=document.createElement('style');st.textContent=`
.site-chat{--paper:#1d3523;--panel:#2f5236;--ink:#f6efdf;--grid:#d8b56a88;--blue:#d8b56a;--muted:#e3dccb;--sage:#d8b56a;--body:system-ui,-apple-system,"Segoe UI",Arial,sans-serif;--head:Fraunces,Georgia,serif}
.site-chat .button{display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:6px 12px;border:1px solid #d8b56a99;border-radius:999px;background:transparent;color:#f6efdf;font:600 13px/1.2 system-ui,sans-serif;cursor:pointer}
.site-chat .button:hover{background:#5e2416;border-color:#d8b56a}
.site-chat .button--primary{min-height:44px;background:#8c3a26;border:2px solid #f6efdf;color:#f6efdf}
.site-chat .button--primary:hover{background:#5e2416}
.site-chat .button:disabled{opacity:.55;cursor:default}
.site-chat :focus-visible{outline:3px solid #d8b56a;outline-offset:2px}
#askAnt{position:absolute;right:14px;bottom:296px;pointer-events:auto;padding:9px 18px}
#askAnt[hidden]{display:none} /* .btn sets display, which would otherwise override the hidden attribute */`;document.head.appendChild(st)}
  // keys typed in the chat are for the chat, not for walking
  document.addEventListener('keydown',e=>{if(e.target.closest&&e.target.closest('.site-chat'))e.stopPropagation()});
  const askBtn=document.createElement('button');askBtn.type='button';askBtn.className='btn';askBtn.id='askAnt';askBtn.textContent='Ask AI Ant';askBtn.hidden=true;
  document.getElementById('hud')?.appendChild(askBtn);
  const chatOpen=()=>!!(window.siteChat&&window.siteChat.isOpen());
  function openChat(){if(window.siteChat)window.siteChat.open()}
  askBtn.onclick=openChat;
  // click (or tap) Ant to open the chat; the pointer becomes a hand over Ant
  const canvas=document.getElementById('c'),ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
  const overAnt=(cx,cy)=>{const r=canvas.getBoundingClientRect();ndc.set((cx-r.left)/r.width*2-1,-((cy-r.top)/r.height)*2+1);ray.setFromCamera(ndc,camera);return ray.intersectObject(antHit,false).length>0};
  let down=null;
  canvas.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY}});
  canvas.addEventListener('pointerup',e=>{if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<6&&started()&&!modalOpen()&&overAnt(e.clientX,e.clientY))openChat();down=null});
  canvas.addEventListener('pointermove',e=>{if(!e.buttons&&e.pointerType==='mouse'&&started()&&overAnt(e.clientX,e.clientY))canvas.classList.add('squirrel')});

  const WAVE_EVERY=4.5,WAVE_FOR=1.8,ASK_NEAR=3;let askShown=false; // the Ask AI Ant button shows only within ASK_NEAR metres of Ant
  function updateGrotto(dt,t){const rm=RM(),k=rm?.2:1;
    bulbMats.forEach((m,i)=>m.color.set(BULB_COLS[i]).multiplyScalar(1.2+.8*(.5+.5*Math.sin(t*1.7*k+i*1.57))));
    star.rotation.y=rm?0:t*.4;
    santa.userData.aR.rotation.z=rm?0:Math.max(0,Math.sin(t*1.3))*.5*(Math.sin(t*.4)>.6?1:0); // Santa waves now and then
    // Ant turns to face you when you are about, and waves with an "Ask me anything!" bubble
    const dx=player.position.x-ANT.x,dz=player.position.z-ANT.z,d=Math.hypot(dx,dz);
    let dy=(d<30?Math.atan2(dx,dz):ANT.rot)-ant.rotation.y;dy=Math.atan2(Math.sin(dy),Math.cos(dy));ant.rotation.y+=rm?dy:dy*Math.min(1,dt*5);
    const u=ant.userData,chatting=chatOpen()&&d<30;
    if(chatting){u.aR.rotation.z=0;u.head.rotation.z=0;bubble.visible=false}
    else if(rm){u.aR.rotation.z=0;u.head.rotation.z=0;bubble.visible=true;bubble.position.y=2.75}
    else{const ph=t%WAVE_EVERY,e=clamp(Math.min(ph/.3,(WAVE_FOR-ph)/.3),0,1);u.aR.rotation.z=e*(2.55+Math.sin(t*11)*.35);u.head.rotation.z=e*Math.sin(t*11)*-.06;
      bubble.visible=ph<WAVE_FOR+.6;bubble.position.y=2.75+(bubble.visible?Math.min(ph,.3)*.3:0)}
    const show=started()&&!modalOpen()&&d<ASK_NEAR&&!chatOpen()&&!!window.siteChat;if(show!==askShown){askShown=show;askBtn.hidden=!show}}

  const front=toW(0,4.5),lbl=toW(0,0);
  const place={key:'elfchoir',name:'The Elf Choir',text:'Visiting from the Festive Walk for Christmas: eight elves, two to a part, singing Carol of the Bells on the square where Eastcheap meets Leys Avenue. M turns their singing on and off.',
    x:front.x,z:front.z,lx:lbl.x,lz:lbl.z,ly:4};
  const places=[place,{key:'santa',name:'Santa and AI Ant',text:'Santa is visiting for Christmas, with Ant beside him by the tree. Ask Ant anything about this site: click Ant, or the Ask AI Ant button when you stand right next to him.',
    x:52.6,z:-241.7,lx:TREE.x,lz:TREE.z,ly:11.6*TREE.k+.4}];

  function update(dt,t){
    if(T0===null||onAC!==!!AC){onAC=!!AC;T0=clock()+.1;loopN=0;idx=0} // the song starts again from the top once the sound comes on
    const nowB=(clock()-T0)*BPS,at=((nowB%LOOP)+LOOP)%LOOP;
    // sound: full volume up close, fading out over the next few dozen metres, panned to the side the choir is on
    const dx=SPOT.x-player.position.x,dz=SPOT.z-player.position.z,d=Math.hypot(dx,dz)||1;
    const near=Math.pow(clamp((70-d)/58,0,1),1.5);
    const vol=!started()||!soundOn||document.hidden?0:near;
    const audible=!!bus&&vol>.01&&AC.state==='running';
    if(bus){bus.gain.setTargetAtTime(vol*.9,AC.currentTime,.15);
      if(pan){right.setFromMatrixColumn(camera.matrixWorld,0);pan.pan.setTargetAtTime(clamp((dx*right.x+dz*right.z)/d*.7,-.7,.7),AC.currentTime,.1)}}
    // schedule the next few notes (and skip ahead if the tab was asleep)
    const ab=()=>loopN*LOOP+(idx<NOTES.length?NOTES[idx].start:LOOP);
    if(nowB-ab()>1){loopN=Math.floor(nowB/LOOP);const r=nowB-loopN*LOOP;idx=NOTES.findIndex(n=>n.start>=r);if(idx<0)idx=NOTES.length}
    const horizon=nowB+.25*BPS;
    for(let guard=0;guard<400;guard++){if(idx>=NOTES.length){idx=0;loopN++}const n=NOTES[idx],b=loopN*LOOP+n.start;if(b>=horizon)break;idx++;
      if(audible&&b>=nowB-.2)voice(n,Math.max(AC.currentTime,T0+b/BPS),n.dur/BPS*(n.pad?.98:.88))}
    if(d<300)updateGrotto(dt,t);
    // bells swing, notes float up and the singers move with their part (only when you are near enough to see)
    if(d>260)return;
    const rm=RM();
    for(const Pt of PARTS){const st=state[Pt.id],i=active(Pt.id,at);if(i!==-1&&i!==st.idx){st.onset=t;floatNote(Pt.id)}st.idx=i;st.note=i>=0?BY[Pt.id][i]:null;
      const e=t-st.onset;bells[Pt.id].rotation.z=rm?0:.32*Math.exp(-e*2.4)*Math.sin(e*10)}
    for(const f of floats){if(!f.s.visible)continue;f.t+=dt/1.6;if(f.t>=1||rm){f.s.visible=false;continue}f.s.position.set(f.x+f.dx*f.t,f.y+f.t*.9,f.z);f.s.material.opacity=Math.min(1,f.t*6)*(1-f.t)}
    for(const e of elves){const n=state[e.part].note,sing=!!n;let target=0,round=false;
      if(sing){target=(OPEN[n.vowel]||.7)*(.7+.3*Math.exp(-(at-n.start)/BPS*5))*e.gusto;round=n.vowel==='o'||n.vowel==='u'}
      e.open+=(target-e.open)*Math.min(1,dt*20);e.mouth.scale.set(round?.75:1+e.open*.3,.4+e.open*2.4,1);
      e.sing+=((sing?1:0)-e.sing)*(1-Math.exp(-dt*6));
      if(rm){e.m.position.y=e.base;e.u.head.rotation.z=0;continue}
      const s=Math.sin(at*Math.PI);e.m.position.y=e.base+lerp(Math.sin(t*1.3+e.ph)*.008+.008,s*s*.035,e.sing);e.u.head.rotation.z=Math.sin(at*Math.PI*2/3+e.ph)*.07*e.sing}
  }
  return{places,update};
}
