// Exact UK TV channels, read from a UK programme guide (built daily by acidjesuz/EPGTalk).
// A channel is used only if the programme is marked live, names both teams, and is on air at the match's start time.
// If the guide is missing or out of date, this returns nothing and the page shows the UK rights holders instead.
import {execFile} from 'node:child_process';import {promisify} from 'node:util';import {gunzipSync} from 'node:zlib';
const run=promisify(execFile),H=36e5,M=6e4;
const un=s=>s.replace(/<!\[CDATA\[|\]\]>/g,'').replace(/&amp;/g,'&').replace(/&apos;|&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const clean=s=>un(s||'').replace(/[^\x20-\x7e\u00c0-\u024f\u2019]+\s*\[[^\]]*\]\s*/g,'').replace(/^\s*\[live\]/i,'Live').replace(/\s+/g,' ').trim();
const ts=s=>{const m=s.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d) ?([+-]\d\d)(\d\d)/);return m?Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7]}:${m[8]}`):NaN};
// One name per channel; the UHD copies and box office channels are left out.
export const channel=n=>{n=un(n).replace(/\s+HD$/i,'').trim();return /UHD|box office|racing|news/i.test(n)||!/^(sky sports|tnt sports|premier sports)\b/i.test(n)?'':n.replace(/^sky/i,'Sky').replace(/^tnt sports/i,'TNT Sports')};
const alias={man:'manchester',utd:'united',nottm:'nottingham',bmouth:'bournemouth',bham:'birmingham',sheff:'sheffield',acc:'accrington',qpr:'queens park rangers',cc:'central coast',wsw:'western sydney',brom:'bromwich',wolves:'wolverhampton wanderers',spurs:'tottenham hotspur',sa:'south africa',nz:'new zealand',eng:'england',ind:'india',aus:'australia',pak:'pakistan',wi:'west indies',sl:'sri lanka',ban:'bangladesh',ire:'ireland',sco:'scotland'};
const weak=new Set('united city town county real athletic club rovers rangers wanderers albion sporting al the'.split(' '));
const toks=s=>s.normalize('NFD').replace(/[\u0300-\u036f'\u2019]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().split(' ').flatMap(t=>(alias[t]||t).split(' ')).filter(t=>t&&!/^(fc|afc|cf|and|women|w)$/.test(t));
// Every word must belong to the team's name. A single letter may stand for a word: "Sydney S" is Sydney Sixers, "A. Villa" is Aston Villa.
const same=(side,team)=>{const ok=toks(team),t=toks(side);if(t.length&&t.join(' ')===ok.join(' '))return true;return t.length>0&&t.every(x=>ok.includes(x)||x.length===1&&ok.some(o=>o[0]===x&&!t.includes(o)))&&t.some(x=>x.length>1&&!weak.has(x))};
const women=/\bwomen|\bwsl\b|\bW\b/i;
export const parse=(title,sub)=>{title=clean(title);sub=clean(sub);if(!/^live\b/i.test(title)||/highlight|preview|review|scores/i.test(title))return;
  const m=[sub,title.replace(/^live\b[\s:-]*/i,'').replace(/^.* - /,'').replace(/^(\d+(st|nd|rd|th) )?women'?s?\s+(\d+(st|nd|rd|th) )?(t20i?|odi|test)\s+/i,'').replace(/^\d+(st|nd|rd|th) women'?s? (t20i?|odi|test) /i,'')].map(s=>s.match(/^(.+?)\s+vs?\.?\s+(.+)$/i)).find(Boolean);
  return m&&{sd:[m[1],m[2]],w:women.test(title)||women.test(sub),day:+(title.match(/\bday (\d)/i)?.[1]||0)}};
export async function guide(){const all=[];let last=0;const now=Date.now();
  try{const x=gunzipSync((await run('curl',['-sSfL','--retry','2','-m','60','https://raw.githubusercontent.com/acidjesuz/EPGTalk/master/UK_guide.xml.gz'],{maxBuffer:1e8,encoding:'buffer'})).stdout).toString(),ch={};
    for(const m of x.matchAll(/<channel id="([^"]*)"[^>]*>[\s\S]*?<display-name[^>]*>([^<]*)</g)){const c=channel(m[2]);if(c)ch[m[1]]=c}
    for(const m of x.matchAll(/<programme\b([^>]*)>([\s\S]*?)<\/programme>/g)){const a=k=>m[1].match(new RegExp(`\\b${k}="([^"]*)"`))?.[1]||'',c=ch[a('channel')];if(!c)continue;const s=ts(a('start')),e=ts(a('stop'));last=Math.max(last,s||0);
      const p=parse(m[2].match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1],m[2].match(/<sub-title[^>]*>([\s\S]*?)<\/sub-title>/)?.[1]);if(p&&e>s)all.push({c,s,e,...p})}
    if(last<now+24*H)throw Error('guide is out of date')}
  catch(e){console.warn('UK guide not used:',String(e.message).slice(0,120));all.length=0}
  console.log('UK guide live programmes:',all.length);
  const is=(p,r,w)=>p.w===w&&(same(p.sd[0],r.h)&&same(p.sd[1],r.a)||same(p.sd[0],r.a)&&same(p.sd[1],r.h));
  // Returns {ch: channels from the start, jn: football channels that join later}
  return Object.assign((r,comp)=>{const w=/women/i.test(r.h+' '+r.a+' '+comp),timed=r.t.length>10,t=Date.parse(r.t),day=+(r.r?.match(/day (\d)/)?.[1]||0),mine=all.filter(p=>(!day||!p.day||p.day===day)&&is(p,r,w));
    const ch=[...new Set(mine.filter(p=>timed?p.s<=t+10*M&&p.s>=t-3*H&&p.e>=t+55*M:day&&p.day===day&&new Date(p.s).toISOString().slice(0,10)===r.t&&p.e-p.s>H).map(p=>p.c))].sort(),late={};
    if(timed&&r.c[0]==='s')for(const p of mine)if(!ch.includes(p.c)&&p.s>t+15*M&&p.s<t+105*M&&p.e-p.s>=15*M)late[p.c]=Math.min(late[p.c]||1/0,p.s);
    return {ch,jn:Object.keys(late).sort().map(n=>({n,t:new Date(late[n]).toISOString().slice(0,16)+'Z'}))}},{all,is})}
