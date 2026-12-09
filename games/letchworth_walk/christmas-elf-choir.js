/* Christmas overlay for A Walk Round Letchworth: the Elf Choir from the Festive Walk (games/festive_walk)
   visits the town centre and sings Carol of the Bells on the paved square where Eastcheap meets Leys Avenue.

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
    dd.innerHTML='For Christmas, the Elf Choir from the Festive Walk is singing Carol of the Bells where Eastcheap meets Leys Avenue. Walk up close to hear them. <kbd>M</kbd> or the &#9835; button turns their singing on and off.';
    keysDl.insertBefore(dd,keysDl.lastElementChild.previousElementSibling);keysDl.insertBefore(dt,dd)}
  const infoDl=document.querySelector('#site-info-dialog dl');
  if(infoDl){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent='Elf Choir';
    dd.innerHTML='Visiting from the <a href="../festive_walk/" style="color:inherit">Festive Walk</a>, singing Mykola Leontovych&rsquo;s <i lang="uk-Latn">Shchedryk</i> (Carol of the Bells), public domain';infoDl.append(dt,dd)}

  const front=toW(0,4.5),lbl=toW(0,0);
  const place={key:'elfchoir',name:'The Elf Choir',text:'Visiting from the Festive Walk for Christmas: eight elves, two to a part, singing Carol of the Bells on the square where Eastcheap meets Leys Avenue. M turns their singing on and off.',
    x:front.x,z:front.z,lx:lbl.x,lz:lbl.z,ly:4};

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
  return{place,update};
}
