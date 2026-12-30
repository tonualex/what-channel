// Rebuilds fixtures.json with the next 60 days. Run: node build.mjs [YYYY-MM-DD]
// Fixtures and US channels come from ESPN's public scoreboards; channels.json holds rights by country; overrides.json holds per-match picks.
import {readFileSync as rd,writeFileSync} from 'node:fs';import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import {guide} from './india.mjs';import {guide as ukGuide} from './uk.mjs';
const run=promisify(execFile),J=f=>JSON.parse(rd(new URL(f,import.meta.url)));
const from=process.argv[2]||new Date().toISOString().slice(0,10),days=[...Array(60)].map((_,i)=>new Date(Date.parse(from)+i*864e5).toISOString().slice(0,10));
const get=async u=>JSON.parse((await run('curl',['-sSf','--compressed','--retry','2','-m','30','https://site.api.espn.com/apis/'+u],{maxBuffer:5e7})).stdout);
const all=async f=>{const out=[];let i=0;await Promise.all([...Array(6)].map(async()=>{while(i<days.length){const k=i++;out[k]=await f(days[k].replace(/-/g,''))}}));return out};
const [soc,hdr,cri]=await Promise.all([all(d=>get(`site/v2/sports/soccer/all/scoreboard?dates=${d}&limit=500`)),all(d=>get(`personalized/v2/scoreboard/header?sport=soccer&dates=${d}`)),all(d=>get(`site/v2/sports/cricket/scorepanel?dates=${d}`))]);
const extra={s745:'Argentine Primera División',s3903:'Argentine Primera Nacional',s650:'Colombian Primera A',s680:'Uruguayan Primera División',s19721:'Supercopa do Brasil',s3939:'Russian Premier League'};
const {comps:known}=J('channels.json'),comps={},rows=new Map,fix=J('overrides.json'),used=new Set;
const kits={},hex=x=>/^#?[0-9a-f]{6}$/i.test(x||'')?x.replace('#','').toLowerCase():'',kit=(t,g)=>{if(t?.id)kits[g+t.id]=[hex(t.color),hex(t.alternateColor),t.abbreviation||'']};
const names={...extra};for(const h of hdr)for(const l of h.sports?.[0]?.leagues||[])names['s'+l.id]=l.name;
const tv={'USA Net':'USA Network','Tele':'Telemundo','ESPN+':'ESPN Select','beIn Sports':'beIN Sports',CBSSN:'CBS Sports Network'};
const put=(id,r,s,n)=>{comps[r.c]??={s,n:known[r.c]?.n||n};rows.set(id,r)};
const us=c=>{const l=[...new Set((c.broadcasts||[]).flatMap(b=>b.names).map(x=>tv[x]||x))];return l.length?{US:l}:null};
const cup=s=>/^(regular|\d{4}|torneo|apertura|clausura|first-phase|1st-phase|sprint|taca)/.test(s)?'':(s[0].toUpperCase()+s.slice(1)).replace(/---/g,' ').replace(/-/g,' ');
for(const d of soc)for(const e of d.events||[]){const c=e.competitions[0],t=c.competitors,h=t.find(x=>x.homeAway==='home'),a=t.find(x=>x.homeAway==='away');
  if(!h||!a||e.status?.type?.completed||/POSTPONED|CANCEL/.test(e.status?.type?.name))continue;
  kit(h.team,'s');kit(a.team,'s');const k='s'+e.uid.match(/~l:(\d+)/)[1],H=h.team.displayName,A=a.team.displayName,o=fix[`${k}|${H}|${A}`],r={c:k,r:cup(e.season?.slug||''),h:H,a:A,p:['s'+h.team.id,'s'+a.team.id],v:c.venue?.fullName||'',t:c.timeValid===false?e.date.slice(0,10):e.date};
  let ch=us(c);if(o){used.add(`${k}|${H}|${A}`);ch={...ch,...o}}
  if(ch)r.ch=ch;put('s'+e.id,r,'f',names[k]||k)}
for(const d of cri)for(const s of d.scores||[])for(const e of s.events||[]){const c=e.competitions[0],l=s.leagues[0],t=c.competitors||[];
  const n=x=>x?.team?.displayName||x?.displayName||x?.team?.name,h=n(t.find(x=>x.homeAway==='home')||t[0]),a=n(t.find(x=>x.homeAway==='away')||t[1]),st=e.status||c.status;
  if(!h||!a||st?.type?.completed||/POSTPONED|CANCEL|ABANDON/.test(st?.type?.name))continue;
  for(const x of t)kit(x.team,'c');const pid=x=>'c'+(x?.team?.id||'');const g=c.class?.generalClassCard||'',k='c'+l.id,base={c:k,h,a,p:[pid(t.find(x=>x.homeAway==='home')||t[0]),pid(t.find(x=>x.homeAway==='away')||t[1])],v:c.venue?.fullName||''},what=c.description||'',ch=us(c);if(ch)base.ch=ch;
  const type=/Test/.test(g)?'T':/ODI|List A/.test(g)?'O':/First-class/.test(g)?'F':/T20|Twenty20/.test(g)?'S':'X';base.k=type;
  if(type==='T')for(let i=0;i<5;i++){const t=new Date(Date.parse(e.date)+i*864e5).toISOString().slice(0,16)+'Z';const timed=!i||k==='c24270';if(t.slice(0,10)>=from)put(`c${e.id}-${i}`,{...base,r:`${what}, day ${i+1}`,t:timed?t:t.slice(0,10),...(timed?{}:{d:1})},'c',l.name)}
  else put('c'+e.id,{...base,r:what,t:c.timeValid===false?e.date.slice(0,10):e.date,...(type==='F'?{e:new Date(Date.parse(e.date)+3*864e5+288e5).toISOString().slice(0,16)+'Z'}:{})},'c',l.name)}
const out=[...rows.values()].sort((a,b)=>a.t<b.t?-1:a.t>b.t?1:0);for(const r of out)for(const k of ['v','r'])if(!r[k])delete r[k];
const tv_in=await guide();let hits=0;for(const r of out){const g=tv_in(r);if(g){r.ch={...r.ch,IN:g.ch};r.by=g.by;hits++;console.log('  ',r.t,r.h,'v',r.a,'|',g.ch.join(', '),'|',g.by.join(', '))}const j=tv_in.joins(r).filter(x=>!g?.ch.includes(x.n));if(j.length){r.jn=j;console.log('   joins later:',r.h,'v',r.a,JSON.stringify(j))}}
console.log(hits,'matches with an exact Indian channel');
// UK: the guide wins over the season's announced picks, unless the two name different broadcasters. Then neither is used.
{const uk=await ukGuide();let n=0;for(const r of out){const g=uk(r,comps[r.c].n);if(!g.ch.length&&!g.jn.length)continue;const pick=r.ch?.GB,fam=x=>x.split(' ')[0];
  if(pick&&![...g.ch,...g.jn.map(j=>j.n)].some(c=>pick.some(p=>fam(p)===fam(c)))){console.warn('UK sources disagree:',r.h,'v',r.a,pick.join(),'/',g.ch.join());delete r.ch.GB;continue}
  if(g.ch.length){r.ch={...r.ch,GB:g.ch};n++}if(g.jn.length)r.gj=g.jn;r.g=1;console.log('   UK',r.t,r.h,'v',r.a,'|',g.ch.join(', '),g.jn.length?JSON.stringify(g.jn):'')}
console.log(n,'matches with an exact UK channel')}
for(const k in fix)if(!used.has(k))console.warn('override not matched:',k);
for(const k in known)if(!comps[k])console.warn('no fixtures for:',k,known[k].n);
{const s=k=>out.filter(r=>r.c[0]===k).length;if(s('s')<1000||s('c')<50)throw Error(`too few fixtures (football ${s('s')}, cricket ${s('c')}), keeping the old file`)}
writeFileSync(new URL('fixtures.json',import.meta.url),`{"updated":"${from}","to":"${days.at(-1)}","comps":${JSON.stringify(comps)},"kits":${JSON.stringify(kits)},"rows":[\n${out.map(r=>JSON.stringify(r)).join(',\n')}\n]}`);
{const now=Date.now(),soon=out.filter(r=>r.t.length>10&&Date.parse(r.t)>now&&Date.parse(r.t)<now+36*36e5&&known[r.c]?.ch.IN);console.log('next 36h, India rights known:',soon.length,'exact channel:',soon.filter(r=>r.by).length)}
console.log(out.length,'rows',out.filter(r=>r.t.length>10).length,'timed',Object.keys(comps).length,'competitions');
