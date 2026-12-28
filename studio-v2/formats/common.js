const $=s=>document.querySelector(s);
const E={out:p=>1-Math.pow(1-p,3),back:p=>{const c=1.9;p--;return 1+(c+1)*p*p*p+c*p*p},lin:p=>p,in:p=>p*p};
const cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)); const k=(t,a,b,f=E.out)=>f(cl((t-a)/(b-a)));
const S=window.CFG.S, LINES=window.CFG.LINES, L=i=>S[i].a, Le=i=>S[i].a+S[i].d;
const HAIR={
 bun:`<path d="M-80,-120 Q-70,-200 0,-196 Q75,-200 82,-118 Q40,-160 -10,-150 Q-50,-150 -80,-120Z" fill="HC"/><circle cx="52" cy="-200" r="34" fill="HC"/>`,
 short:`<path d="M-80,-112 Q-84,-196 0,-194 Q84,-196 80,-112 Q70,-150 30,-158 Q-10,-140 -50,-158 Q-74,-150 -80,-112Z" fill="HC"/>`,
 ponytail:`<path d="M-80,-118 Q-72,-200 0,-196 Q76,-200 82,-116 Q40,-168 -20,-160 Q-60,-150 -80,-118Z" fill="HC"/><path d="M70,-170 Q140,-150 120,-40 Q110,-90 82,-130Z" fill="HC"/>`,
 curly:[...Array(11)].map((_,i)=>{const a=Math.PI*(1.05+i*0.09);return `<circle cx="${Math.cos(a)*74}" cy="${-118+Math.sin(a)*74}" r="30" fill="HC"/>`}).join(''),
 cap:`<path d="M-82,-130 Q-80,-205 0,-204 Q80,-205 82,-130Z" fill="HC"/><path d="M40,-140 L130,-128 L82,-150Z" fill="HC"/>`
};
// character: returns svg string; parts addressable by id prefix
function charSVG(id,o){return `<g id="${id}">
 <g><rect x="-38" y="120" width="30" height="120" rx="14" fill="${o.pants||'#25324f'}"/><rect x="8" y="120" width="30" height="120" rx="14" fill="${o.pants||'#25324f'}"/>
 <ellipse cx="-24" cy="244" rx="30" ry="14" fill="#111"/><ellipse cx="24" cy="244" rx="30" ry="14" fill="#111"/></g>
 <g id="${id}L" transform="translate(-62,-10)"><rect x="-14" y="0" width="28" height="130" rx="14" fill="${o.shirt}"/><circle cx="0" cy="134" r="18" fill="${o.skin}"/></g>
 <g id="${id}R" transform="translate(62,-10)"><rect x="-14" y="0" width="28" height="130" rx="14" fill="${o.shirt}"/><circle cx="0" cy="134" r="18" fill="${o.skin}"/>${o.hold||''}</g>
 <path d="M-70,-20 Q0,-50 70,-20 L60,140 L-60,140 Z" fill="${o.shirt}" stroke="#111" stroke-width="5"/>
 <circle cx="0" cy="-110" r="78" fill="${o.skin}" stroke="#111" stroke-width="5"/>
 ${HAIR[o.hair].replaceAll('HC',o.hairC)}
 ${o.glasses?'<g fill="none" stroke="#111" stroke-width="6"><circle cx="-28" cy="-106" r="22"/><circle cx="28" cy="-106" r="22"/><line x1="-6" y1="-106" x2="6" y2="-106"/></g>':''}
 <g id="${id}E"><ellipse cx="-26" cy="-108" rx="8" ry="11" fill="#111"/><ellipse cx="26" cy="-108" rx="8" ry="11" fill="#111"/></g>
 <path id="${id}M" d="M-22,-70 Q0,-54 22,-70" fill="none" stroke="#111" stroke-width="6" stroke-linecap="round"/></g>`}
const MOUTH={smile:'M-22,-70 Q0,-54 22,-70',sad:'M-22,-60 Q0,-78 22,-60',flat:'M-20,-64 L20,-64',open:'M-18,-70 Q0,-40 18,-70 Z',dead:'M-22,-62 Q0,-70 22,-62'};
function pose(id,x,y,s,o={}){const g=document.getElementById(id);g.setAttribute('transform',`translate(${x},${y}) scale(${s}) rotate(${o.rot||0})`);
 document.getElementById(id+'L').setAttribute('transform',`translate(-62,-10) rotate(${o.l||10})`);document.getElementById(id+'R').setAttribute('transform',`translate(62,-10) rotate(${o.r||-10})`);
 document.getElementById(id+'M').setAttribute('d',MOUTH[o.m||'smile']);
 document.getElementById(id+'E').setAttribute('transform',o.x?'scale(1,0.2) translate(0,-430)':'');}
// captions
function caption(t){let html='';for(let i=0;i<LINES.length;i++){const s=S[i];if(t>=s.a&&t<s.a+s.d+0.12){const ws=LINES[i].w,n=ws.length,per=s.d/n;const idx=Math.min(n-1,Math.floor((t-s.a)/per));const c0=Math.floor(idx/3)*3;
 for(let j=c0;j<Math.min(n,c0+3)&&j<=idx;j++){const p=k(t,s.a+j*per,s.a+j*per+.12,E.back);html+=`<span class="${LINES[i].k.includes(j)?'k':''}" style="transform:scale(${.6+.4*p});opacity:${cl(p)}">${ws[j]}</span>`}}}
 $('#cap').innerHTML=html}
function punch(t){let pz=0;S.forEach(s=>{if(t>=s.a&&t<s.a+.12)pz=1-(t-s.a)/.12});$('#st').style.transform=`scale(${1+.04*pz})`}
function endcard(t,line){const ep=k(t,L(line),L(line)+.3);$('#endc').style.opacity=t>=L(line)?1:0;$('#endc').style.transform=`translateY(${(1-ep)*1920}px)`;$('#phone').style.top=(720+(1-k(t,L(line)+.3,L(line)+.8,E.back))*900)+'px'}
function confetti(cx,cy,u,n=60){let cf='';for(let i=0;i<n;i++){const a=i*2.4,v=300+(i*37)%400;const x=cx+Math.cos(a)*v*u*1.2,y=cy-Math.sin(a)*v*u+700*u*u;cf+=`<rect x="${x}" y="${y}" width="20" height="11" fill="${['#ffb12e','#d94a3a','#1f9e66','#fff','#4aa3ff'][i%5]}" transform="rotate(${i*30+u*400} ${x} ${y})"/>`}return cf}
