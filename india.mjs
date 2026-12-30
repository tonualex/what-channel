// Exact Indian TV channels, read from the programme guides of five Indian TV operators (mirrored daily by epgforge/iptv-epg).
// A channel is used only if the programme is marked live, names both teams, starts at the match's start time, and no other operator contradicts it.
import {execFile} from 'node:child_process';import {promisify} from 'node:util';import {gunzipSync} from 'node:zlib';
const run=promisify(execFile),ops={tataplay:'Tata Play',airtel:'Airtel',dishtv:'Dish TV',sundirectgo:'Sun Direct',jiotv:'JioTV'};
const un=s=>s.replace(/<!\[CDATA\[|\]\]>/g,'').replace(/&amp;/g,'&').replace(/&apos;|&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const ts=s=>{const m=s.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d) ?([+-]\d\d)(\d\d)/);return m?Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7]}:${m[8]}`):NaN};
export const channel=raw=>{let s=raw.toLowerCase().replace(/\b(digital|stb|sd)\b/g,' ').replace(/ - /g,' ').replace(/^sony ten/,'sony sports ten').replace(/\bhd(\d)/,'$1 hd').replace(/\s+/g,' ').trim();
  const hd=/\bhd\b/.test(s);s=s.replace(/\bhd\b/,'').replace(/\s+/g,' ').trim().replace(/^star sports hindi 1$/,'star sports 1 hindi').replace(/^star sports telugu$/,'star sports 1 telugu');
  return [s.replace(/\b[a-z]/g,c=>c.toUpperCase()).replace(/^Dd /,'DD '),hd]};
const alias={utd:'united',man:'manchester',nottm:'nottingham',sa:'south africa',w:'women',nz:'new zealand',aus:'australia',eng:'england',ind:'india',zim:'zimbabwe',wolves:'wolverhampton wanderers',spurs:'tottenham hotspur'};
const nick={'northern districts':'northern brave','central districts':'central stags hinds','wellington':'firebirds blaze','otago':'volts sparks','auckland':'aces hearts','canterbury':'kings magicians','internazionale':'inter milan'};
const weak=new Set('united city town county fc afc cf real athletic club women the and albion rovers wanderers al'.split(' '));
const toks=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(Boolean).flatMap(t=>(alias[t]||t).split(' ')).filter(t=>!/^(fc|afc|cf|and)$/.test(t));
const same=(side,team)=>{const base=team.toLowerCase().replace(/ women$/,''),ok=new Set(toks(team+' '+(nick[base]||''))),t=toks(side);return t.length>0&&t.every(x=>ok.has(x))&&t.some(x=>!weak.has(x))};
const sides=t=>{if(!/^live\b/i.test(t)||/highlight|\bHLs\b|pre[ -]?show|post[ -]?show|mid[ -]?show|cricket live/i.test(t))return;
  let s=t.replace(/^live[\s:-]*/i,'').replace(/^.*\b20\d\d[-\/]\d\d\b\s*/,'').replace(/^[^:]*:\s*/,'').replace(/^\d+(st|nd|rd|th)\s+(t20i?|odi|test)\s*/i,'');
  const m=s.match(/^(.+?)\s+vs?\.?\s+(.+?)(?:\s*[-;|,(].*)?$/i);return m&&[m[1],m[2]]};
export async function guide(){const all=[];const got=[];
  await Promise.all(Object.keys(ops).map(async op=>{try{
    const x=gunzipSync((await run('curl',['-sSfL','--retry','2','-m','60',`https://raw.githubusercontent.com/epgforge/iptv-epg/HEAD/epg/${op}.xml.gz`],{maxBuffer:1e8,encoding:'buffer'})).stdout).toString(),ch={};
    for(const m of x.matchAll(/<channel id="([^"]*)"[^>]*>[\s\S]*?<display-name[^>]*>([^<]*)</g))ch[m[1]]=un(m[2]);
    for(const m of x.matchAll(/<programme\b([^>]*)>([\s\S]*?)<\/programme>/g)){const a=k=>m[1].match(new RegExp(`\\b${k}="([^"]*)"`))?.[1]||'',n=ch[a('channel')]||'';if(!/sports|sony ten|eurosport|unite8/i.test(n))continue;
      const title=un(m[2].match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1]||''),sd=sides(title);if(!sd)continue;const [c,hd]=channel(n);all.push({op,c,hd,s:ts(a('start')),e:ts(a('stop')),title,sd,w:/women/i.test(title)||/\bW\b/.test(title),day:+(title.match(/\bday (\d)/i)?.[1]||0)})}
    got.push(ops[op])}catch(e){console.warn('guide failed:',op,String(e.message).slice(0,120))}}));
  if(got.length<2||!all.length)throw Error('Indian TV guides unavailable, keeping the old file');
  console.log('guides read:',got.join(', '),'live programmes:',all.length);
  const is=(p,r)=>(same(p.sd[0],r.h)&&same(p.sd[1],r.a)||same(p.sd[0],r.a)&&same(p.sd[1],r.h))&&p.w===/women/i.test(r.h);
  // Channels that join a football match after it has started, for example once an earlier match ends.
  const joins=r=>{if(r.c[0]!=='s'||r.t.length<=10)return [];const t=Date.parse(r.t),out={};
    for(const p of all){if(!(p.s>t+15*6e4&&p.s<t+105*6e4&&p.e-p.s>=15*6e4&&is(p,r)))continue;if(all.some(q=>q.c===p.c&&q.s<p.e&&q.e>p.s&&!is(q,r)))continue;const o=out[p.c]??={hd:0,s:p.s,op:new Set};o.hd||=p.hd;o.s=Math.max(o.s,p.s);o.op.add(ops[p.op])}
    return Object.keys(out).sort().map(c=>({n:c+(out[c].hd?' / HD':''),t:new Date(out[c].s).toISOString().slice(0,16)+'Z',by:[...out[c].op].sort()}))};
  const find=r=>{const timed=r.t.length>10,t=Date.parse(r.t),day=+(r.r?.match(/day (\d)/)?.[1]||0);
    const near=timed?p=>p.s>=t-35*6e4&&p.s<=t+15*6e4&&p.e>t+3e5:p=>day&&p.day===day&&new Date(p.s).toISOString().slice(0,10)===r.t&&p.e-p.s>36e5;
    const hit=all.filter(p=>near(p)&&(!day||!p.day||p.day===day)&&is(p,r)),out={};
    for(const p of hit){if(all.some(q=>q.c===p.c&&near(q)&&!is(q,r)))continue;const o=out[p.c]??={hd:0,op:new Set};o.hd||=p.hd;o.op.add(ops[p.op])}
    const cs=Object.keys(out).sort();if(!cs.length)return;
    return {ch:cs.map(c=>c+(out[c].hd?' / HD':'')),by:[...new Set(cs.flatMap(c=>[...out[c].op]))].sort()}};
  return Object.assign(find,{joins})}
