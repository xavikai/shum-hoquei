import {fillConceded} from './official-rosters.js';
const nullableNumber=(value,max,integer=false)=>{if(value==null||value==='')return null;const n=Number(value);if(!Number.isFinite(n)||n<0||n>max||(integer&&!Number.isInteger(n)))throw Error('Estadística fora de rang.');return n;};
export function validateRoster(list){if(!Array.isArray(list)||list.length>30)throw Error('Alineació no vàlida (màxim 30 jugadors).');const seen=new Set();return list.map(p=>{if(!p||!Number.isInteger(Number(p.number))||Number(p.number)<0||Number(p.number)>999||typeof p.name!=='string'||!p.name.trim()||p.name.length>120)throw Error('Cal indicar dorsal i nom a cada fila.');if(seen.has(Number(p.number)))throw Error('Hi ha dorsals repetits a l’alineació.');seen.add(Number(p.number));return {number:Number(p.number),name:p.name.trim(),keeper:p.keeper===true,goals:nullableNumber(p.goals,99,true),minutes:nullableNumber(p.minutes,240),age:nullableNumber(p.age,100,true),conceded:nullableNumber(p.conceded,99,true),cards:{blue:nullableNumber(p.cards?.blue,20,true),red:nullableNumber(p.cards?.red,20,true),yellow:nullableNumber(p.cards?.yellow,20,true)}};});}
export function validateRosters(rosters){if(rosters===undefined)return undefined;if(!rosters||typeof rosters!=='object')throw Error('Alineacions no vàlides.');return {home:validateRoster(rosters.home),away:validateRoster(rosters.away)};}

export function teamScoring(matches, team) {
  const played = matches.filter(match => Array.isArray(match.score) && (match.home === team || match.away === team));
  let complete = 0;
  let totalGoals = 0;
  const reports = played.map(match => {
    const side = match.home === team ? 'home' : 'away';
    const teamGoals = match.score[side === 'home' ? 0 : 1];
    const roster = match.rosters?.[side] ?? [];
    const goals = roster.map(player => player.goals);
    const credited = goals.reduce((sum, goal) => sum + Number(goal ?? 0), 0);
    totalGoals += teamGoals;
    if (goals.length && credited === teamGoals && goals.every(goal => goal != null)) complete++;
    return {...match, date: match.date ?? '', rosters: {[side]: credited <= teamGoals ? roster : []}};
  });
  const {players} = playerStats(reports);
  const scorers = players.filter(player => player.goals > 0)
    .sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name, 'ca'));
  return {
    leaders: scorers.filter(player => player.goals === scorers[0].goals),
    scorers,
    creditedGoals: scorers.reduce((sum, player) => sum + player.goals, 0),
    totalGoals,
    complete,
    played: played.length,
  };
}
export function playerStats(matches){const map=new Map();const finished=matches.filter(m=>Array.isArray(m.score)).map(fillConceded);let sidesCovered=0;for(const m of [...finished].sort((a,b)=>a.date.localeCompare(b.date)))for(const side of ['home','away']){const list=m.rosters?.[side]||[];if(list.length)sidesCovered++;for(const raw of list){const p=validateRoster([raw])[0],key=(m.group||8)+'|'+m[side]+'|'+p.name.toLocaleUpperCase('ca').replace(/\s+/g,' ');let r=map.get(key);if(!r){r={name:p.name,group:m.group||8,number:p.number,team:m[side],keeper:p.keeper,age:null,appearances:0,goals:0,goalsKnown:0,minutes:0,minutesKnown:0,conceded:0,concededKnown:0,cards:{blue:0,red:0,yellow:0},cardsKnown:{blue:0,red:0,yellow:0}};map.set(key,r);}r.appearances++;r.number=p.number;r.keeper ||= p.keeper || Boolean(raw.keeperRoleSource);if(p.age!=null)r.age=p.age;for(const field of ['goals','minutes','conceded'])if(p[field]!=null){r[field]+=p[field];r[field+'Known']++;}for(const color of ['blue','red','yellow'])if(p.cards[color]!=null){r.cards[color]+=p.cards[color];r.cardsKnown[color]++;}}}const players=[...map.values()];const byName=(a,b)=>a.name.localeCompare(b.name);return {players,sidesCovered,sidesTotal:finished.length*2,scorers:players.filter(p=>p.goalsKnown&&!p.keeper).sort((a,b)=>b.goals-a.goals||byName(a,b)),keepers:players.filter(p=>p.keeper&&p.concededKnown>0&&p.concededKnown===p.appearances).map(p=>({...p,average:p.conceded/p.appearances,rate:p.minutes>0&&p.minutesKnown===p.appearances?p.conceded/p.minutes*60:null})).sort((a,b)=>a.conceded-b.conceded||a.average-b.average||b.appearances-a.appearances||byName(a,b)),disciplined:players.filter(p=>Object.values(p.cardsKnown).some(Boolean)&&Object.values(p.cards).some(n=>n>0)).sort((a,b)=>Object.values(b.cards).reduce((x,y)=>x+y,0)-Object.values(a.cards).reduce((x,y)=>x+y,0)||b.cards.red-a.cards.red||b.cards.blue-a.cards.blue||byName(a,b))};}
