import {initFavorites,readFavorites} from './favorites.js';
import {preferredTeam} from './favorites-core.js';
import {mountWeekly} from './weekly.js';
import './install.js';
import {videoSource} from './video-core.js';
import {rankingMatches} from './ranking-scope.js';
import {fetchCompetition,readCompetitionCache,refreshTeam} from './fecapa-browser.js';
import {markTry,readLastTry,shouldRefresh} from './live-refresh.js';
import {shortGroup} from './fecapa.js';
import {fillConceded,retainBetterGoalBreakdown} from './official-rosters.js';
import {rankingsMarkup} from './rankings.js';
import {readVideos} from './review-store.js';
import {safeURL,standings} from './core.js';
import {teamCrest} from './crests.js';
import {teamScoring} from './player-stats.js';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let favorites,config,team,league,sharedVideos=Object.create(null),overrides=Object.create(null),view='inici',onlySHUM=false,round='',search='',filter='all';
const storageKey=base=>team.id==='infantil-or'?base:`${base}:${team.id}`;
const own=()=>league.team,isSHUM=m=>m.home===own()||m.away===own(),isOwnTeam=t=>t===own();
const titles={setmana:'Partits de la setmana',inici:'El nostre equip',calendari:'Calendari i resultats',classificacio:'Classificació',rival:'Equip de la lliga',golejadors:'Rànquing de golejadors',porters:'Estadístiques dels porters',targetes:'Rànquing de targetes'};
function leaguePage(page, opponent) {
  const params = new URLSearchParams({equip: team.id});
  if (opponent) params.set('rival', opponent);
  return `?${params}#${page}`;
}

function selectedRival() {
  const name = new URL(location.href).searchParams.get('rival');
  return name !== own() && league.teams.includes(name) ? name : null;
}

function retainPublishedReports(cached, published) {
  const sources = new Map(published.matches.filter(match =>
    match.reportSource || match.okmobReportSource || match.fullMatchKeepers || match.keeperRoleSources).map(match => [match.id, match]));
  return cached.map(match => {
    const source = sources.get(match.id);
    if (!source || source.home !== match.home || source.away !== match.away) return match;
    const reportDetails = {
      ...(source.fullMatchKeepers && {fullMatchKeepers: {...match.fullMatchKeepers, ...source.fullMatchKeepers}}),
      ...(source.keeperRoleSources && {keeperRoleSources: {...match.keeperRoleSources, ...source.keeperRoleSources}}),
      ...(source.okmobReportSource && {okmobReportSource: source.okmobReportSource}),
    };
    if (!(source.reportSource || source.okmobReportSource) || String(source.score) !== String(match.score)) {
      return {...match, ...reportDetails};
    }
    const rosters = retainBetterGoalBreakdown(match.rosters, source.rosters, match.score);
    return {...match, officialId: match.officialId || source.officialId, reportSource: source.reportSource || match.reportSource, rosters, ...reportDetails};
  });
}
const tell=s=>{$('#notice').textContent=s;};
function matchData(m){return fillConceded({...m,...overrides[m.id],own:own(),video:overrides[m.id]?.video||sharedVideos[m.id]||m.video||'',coaches:overrides[m.id]?.coaches||m.coaches||{home:league.teamCoaches?.[m.home]||'',away:league.teamCoaches?.[m.away]||''},rosters:overrides[m.id]?.rosters||m.rosters});}
const matches=()=>league.matches.map(matchData),date=d=>!d?'Data pendent':new Intl.DateTimeFormat('ca-ES',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Madrid'}).format(new Date(d+'T12:00:00Z'));
const short=t=>t===own()&&league.teams.filter(x=>x.startsWith('SHUM')).length===1?'SHUM':t;
const score=m=>m.score?m.score.join(' – '):'vs';
$('#content').addEventListener('error', event => {
  if (event.target.matches('.team-crest img')) event.target.remove();
}, true);
function teamBadge(t) {
  return `<div class="next-team">${teamCrest(t)}<div class="team-name">${esc(short(t))}</div></div>`;
}
function detailButton(m,label='Fitxa del partit →'){return `<button class="secondary" data-match="${esc(m.id)}">${label}</button>`;}
function matchActions(m){return `<div class="match-actions">${detailButton(m)}${m.video?`<a class="secondary video-link" href="${esc(safeURL(m.video))}" target="_blank" rel="noopener" aria-label="Vídeo del partit ${esc(short(m.home))} – ${esc(short(m.away))}">▷ Vídeo ↗</a>`:m.score&&team.videos&&isSHUM(m)?'<span class="video-pending">Vídeo pendent</span>':''}</div>`;}
function download(name,content,type){const u=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);}
function teamScorer(played, selectedTeam) {
  function card(title, body) {
    return `<section class="team-overview-card">
      <div class="section-title"><h2>${title}</h2></div>
      <div class="panel team-scorer">${body}</div>
    </section>`;
  }
  if (!team.playerGoals) {
    return card('Golejadors de l’equip', '<p>La federació agrupa els gols al capità en aquesta categoria. Les actes no permeten identificar els golejadors.</p>');
  }

  const {leaders, scorers, creditedGoals, totalGoals, complete, played: total} = teamScoring(played, selectedTeam);
  if (!total) return card('Golejadors de l’equip', '<p>Encara no hi ha partits amb resultat.</p>');

  const coverage = `Detall complet dels gols de l’equip en ${complete} de ${total} ${total === 1 ? 'partit' : 'partits'}.`;
  if (creditedGoals < totalGoals) {
    const tally = `Gols amb golejador identificat: ${creditedGoals} de ${totalGoals}.`;
    const list = scorers.length ? `<ul class="team-scorers-partial" aria-label="Gols registrats per jugador">
      ${scorers.map(player => `<li><span>${esc(player.name)}</span><strong>${player.goals}</strong></li>`).join('')}
    </ul>` : '';
    return card('Golejadors · recompte parcial', `<p>${tally}</p>${list}<p class="help">${coverage}</p>`);
  }
  if (!leaders.length) {
    const message = complete === total ? 'L’equip encara no ha marcat.' : 'Encara no hi ha gols individuals registrats a les actes disponibles.';
    return card('Golejadors de l’equip', `<p>${message}</p><p class="help">${coverage}</p>`);
  }

  const goals = leaders[0].goals;
  const title = leaders.length > 1 ? 'Màxims golejadors' : 'Màxim golejador';
  return card(title, `<div class="team-scoring-leader">
    <ul class="team-scorer-names">${leaders.map(player => `<li>${esc(player.name)}</li>`).join('')}</ul>
    <div class="team-scorer-tally"><strong>${goals}</strong> ${goals === 1 ? 'gol' : 'gols'}</div>
  </div>
  <p class="help">${coverage}</p>`);
}

function matchCard(match, resultTeam = null) {
  const matchIsOwn = isSHUM(match);
  let outcome = '';
  if (match.score && (match.home === resultTeam || match.away === resultTeam)) {
    const side = match.home === resultTeam ? 0 : 1;
    const difference = match.score[side] - match.score[1 - side];
    const [label, status] = difference > 0 ? ['Victòria', 'win'] : difference < 0 ? ['Derrota', 'loss'] : ['Empat', 'draw'];
    outcome = `<span class="team-outcome team-outcome--${status}">${label}</span>`;
  }
  return `<article class="match-card ${matchIsOwn ? 'shum-match' : ''}">
    <div class="date-block">
      <span>JORNADA ${match.round}</span>
      <strong>${date(match.date)}</strong>
      ${outcome || `<span>${match.time ? `${match.time} h` : 'Hora pendent'}</span>`}
    </div>
    <div class="team-name match-team">${teamCrest(match.home)}<span>${esc(match.home)}</span></div>
    <div class="score">${score(match)}</div>
    <div class="team-name match-team away">${teamCrest(match.away)}<span>${esc(match.away)}</span></div>
    ${matchActions(match)}
  </article>`;
}

function home() {
  return teamOverview(own());
}

function teamOverview(selectedTeam) {
  const ourTeam = isOwnTeam(selectedTeam);
  const teamMatches = matches().filter(match => match.home === selectedTeam || match.away === selectedTeam);
  const stats = standings(teamMatches, league.teams).find(row => row.team === selectedTeam);
  const matchTime = match => (match.date || '') + (match.time || '');
  const played = teamMatches.filter(match => match.score).sort((a, b) => matchTime(b).localeCompare(matchTime(a)) || b.round - a.round);
  const next = teamMatches.filter(match => !match.score && match.date).sort((a, b) => matchTime(a).localeCompare(matchTime(b)))[0];
  const metrics = [
    ['Partits jugats', stats?.pj ?? 0, '▦'],
    ['Punts', stats?.pts ?? 0, '↗'],
    ['Gols a favor', stats?.gf ?? 0, '◎'],
    ourTeam && team.videos ? ['Vídeos desats', teamMatches.filter(match => match.video).length, '▷'] : ['Gols en contra', stats?.gc ?? 0, '◈'],
  ];

  return `<section class="hero team-overview-hero">
    <div>
      <span class="red-tag">${esc(config.season)}</span>
      <h2>${esc(ourTeam ? team.label : selectedTeam)}</h2>
      <p>${esc(league.league)}</p>
      ${ourTeam ? '<button class="primary" data-view="calendari">Veure el calendari <span>↗</span></button>' : `<a class="primary" href="${esc(leaguePage('classificacio'))}">← Tornar a la classificació</a>`}
    </div>
    ${ourTeam ? `<img class="hero-badge" src="${new URL('./badge.png', import.meta.url).href}" alt="SHUM">` : `<span class="league-profile-crest">${teamCrest(selectedTeam)}</span>`}
  </section>
  <div class="stats">${metrics.map(([label, value, icon]) => `<div class="stat"><div><span>${label}</span><strong>${value}</strong></div><em aria-hidden="true">${icon}</em></div>`).join('')}</div>
  <div class="grid-two team-overview-grid">
    ${teamScorer(played, selectedTeam)}
    <section class="team-overview-card">
      <div class="section-title"><h2>El proper partit</h2>${next ? `<span class="tiny">JORNADA ${next.round}</span>` : ''}</div>
      ${next ? `<div class="panel next">
        <div class="next-date"><strong>${date(next.date)}</strong><span class="tiny">${next.time ? `${next.time} h · ` : ''}${next.home === selectedTeam ? 'A CASA' : 'A FORA'}</span></div>
        <div class="teams-vs">${teamBadge(next.home)}<span class="vs">VS</span>${teamBadge(next.away)}</div>
        <div class="next-bottom">${detailButton(next)}</div>
      </div>` : '<div class="empty">No hi ha partits pendents al calendari.</div>'}
    </section>
  </div>
  <section class="team-results">
    <div class="section-title"><h2>Resultats de l’equip</h2><span class="tiny">${played.length} ${played.length === 1 ? 'partit jugat' : 'partits jugats'}</span></div>
    ${played.length ? `<div class="match-list">${played.map(match => matchCard(match, selectedTeam)).join('')}</div>` : '<div class="empty">Encara no hi ha resultats d’aquest equip.</div>'}
  </section>`;
}
function calendar() {
  const allMatches = matches();
  const rounds = [...new Set(allMatches.map(match => match.round))].sort((a, b) => a - b);
  const roundMatches = round ? allMatches.filter(match => match.round === Number(round)) : allMatches;
  const roundTeams = new Set(roundMatches.flatMap(match => [match.home, match.away]));
  const ownBye = round && roundMatches.length > 0 && !roundTeams.has(own()) &&
    roundMatches.length * 2 === roundTeams.size &&
    league.teams.every(name => name === own() || roundTeams.has(name));
  const query = search.trim().toLowerCase();
  const scopeMatches = roundMatches.filter(match => (!onlySHUM || isSHUM(match)) &&
    (!query || `${match.home} ${match.away}`.toLowerCase().includes(query)));
  const played = scopeMatches.filter(match => match.score).length;
  const pending = scopeMatches.length - played;
  const list = scopeMatches.filter(match => filter === 'all' || Boolean(match.score) === (filter === 'played'));
  const order = match => `${match.date || '9999'}${match.time || ''}`;
  list.sort((a, b) => order(a).localeCompare(order(b)));

  const summary = `${played} ${played === 1 ? 'partit finalitzat' : 'partits finalitzats'} · ${pending} ${pending === 1 ? 'pendent' : 'pendents'}`;
  const empty = ownBye && onlySHUM ? '' : '<div class="empty">Cap partit coincideix amb aquests filtres.</div>';
  return `<div class="controls">
    <label><input id="only-shum" type="checkbox"${onlySHUM ? ' checked' : ''}> Només el nostre equip</label>
    <select id="round" aria-label="Jornada"><option value="">Totes les jornades</option>
      ${rounds.map(value => `<option value="${value}"${round === String(value) ? ' selected' : ''}>Jornada ${value}</option>`).join('')}
    </select>
    <select id="filter" aria-label="Estat del partit">
      ${[['all', 'Tots els partits'], ['played', 'Finalitzats'], ['next', 'Pendents']].map(([value, label]) =>
        `<option value="${value}"${value === filter ? ' selected' : ''}>${label}</option>`).join('')}
    </select>
    <input id="search" type="search" aria-label="Cerca equip" placeholder="Cerca un equip" value="${esc(search)}">
  </div>
  <p class="help"><strong>${onlySHUM ? esc(own()) : 'Tot el grup'}</strong> · ${summary}</p>
  ${ownBye ? `<p class="muted">${esc(own())} descansa a la jornada ${Number(round)}.</p>` : ''}
  <div class="match-list">${list.length ? list.map(match => matchCard(match)).join('') : empty}</div>`;
}
function classification() {
  const rows = standings(matches(), league.teams);
  const statistics = [
    ['PJ', 'Partits jugats', row => row.pj],
    ['PG', 'Partits guanyats', row => row.pg],
    ['PE', 'Partits empatats', row => row.pe],
    ['PP', 'Partits perduts', row => row.pp],
    ['GF', 'Gols a favor', row => row.gf],
    ['GC', 'Gols en contra', row => row.gc],
    ['DG', 'Diferència de gols', row => row.gf - row.gc],
  ];
  return `<p class="help standings-instruction">Toca un equip per veure’n els resultats i els golejadors.</p>
  <div class="panel standings-panel">
    <table class="standings-table" aria-labelledby="page-title" aria-describedby="standings-note">
      <thead><tr>
        <th scope="col" class="standings-rank" aria-label="Posició">#</th>
        <th scope="col" class="standings-team">Equip</th>
        ${statistics.map(([label, title]) => `<th scope="col" class="standings-stat" aria-label="${title}"><abbr title="${title}">${label}</abbr></th>`).join('')}
        <th scope="col" class="standings-points" aria-label="Punts"><abbr title="Punts">Pts</abbr></th>
      </tr></thead>
      <tbody>
        ${rows.map((row, index) => `<tr class="${isOwnTeam(row.team) ? 'shum-row' : ''}">
          <td class="standings-rank">${index + 1}</td>
          <th scope="row" class="standings-team">
            <a class="standings-team-label standings-team-link" href="${esc(isOwnTeam(row.team) ? leaguePage('inici') : leaguePage('rival', row.team))}">${teamCrest(row.team)}<span>${esc(row.team)}</span></a>
          </th>
          ${statistics.map(([, , value]) => `<td>${value(row)}</td>`).join('')}
          <td class="standings-points">${row.pts}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>
  <p class="help standings-note" id="standings-note">Cada victòria val 3 punts i cada empat, 1. L’ordre en cas d’empat a punts és provisional i es basa en la diferència de gols.</p>`;
}
let rankingScope='group',rankingGroup='all',cardColor='all',keeperOrder='total',orData={matches:[]},orBusy=false,orStatus='';
async function loadOr(force=false){if(team.provider==='rfep'){orData={matches:[],ownGroup:1,phases:[{group:1,name:team.group}]};orStatus='La categoria correspon a una única lliga regular de la RFEP.';render();return;}if(orBusy)return;if(!force&&orData.updatedAt&&Date.now()-Date.parse(orData.updatedAt)<3600000){orStatus='Dades desades de la categoria · '+new Date(orData.updatedAt).toLocaleString('ca-ES');render();return;}orBusy=true;orStatus='Carregant tots els grups de la categoria…';render();try{orData=await fetchCompetition(team,orData,progress=>{orData={...orData,matches:progress.matches};orStatus=`Actes d’altres grups: ${progress.done} de ${progress.total} consultades.`;if(rankingScope==='or')render();});orStatus=`${orData.phases.length} grups disponibles.`+(orData.failed?` ${orData.failed} actes no s’han pogut consultar; es conserven les dades disponibles.`:'');}catch(e){orStatus='No s’ha pogut actualitzar la categoria: '+e.message;}finally{orBusy=false;render();}}
function ranking(kind){const ownGroup=orData.ownGroup||1,groups=orData.phases?.length?orData.phases.map(p=>({group:p.group,name:shortGroup(p.name)})):[{group:ownGroup,name:team.group||'Grup'}];return rankingsMarkup(rankingMatches(matches().map(m=>({...m,group:ownGroup})),orData.matches,rankingScope,rankingGroup,own(),ownGroup),kind,{onlySHUM:rankingScope==='shum',own:own(),team,groups,ownGroup,source:league.source,scope:rankingScope,group:rankingGroup,status:rankingScope==='or'?orStatus:'',color:cardColor,keeperOrder});}
function scorers(){return ranking('golejadors');}
function keepers(){return ranking('porters');}
function cards(){return ranking('targetes');}
function render(){if(!league)return;const rival=view==='rival'?selectedRival():null;if(view==='rival'&&!rival)view='classificacio';if(!team.rankings&&['golejadors','porters','targetes'].includes(view)||view==='golejadors'&&!team.playerGoals)view='inici';$('#page-title').textContent=titles[view];document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===(rival?'classificacio':view)));$('#content').innerHTML=({inici:home,setmana:()=>'',calendari:calendar,classificacio:classification,rival:()=>teamOverview(rival),golejadors:scorers,porters:keepers,targetes:cards}[view]||home)();$('#updated').textContent=(league.calendarSource||(team.provider==='rfep'?'RFEP':'FECAPA'))+' · actualitzat '+new Intl.DateTimeFormat('ca-ES',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Madrid'}).format(new Date(league.updatedAt));
$('#refresh').hidden=view==='setmana';$('#pill-label').textContent=view==='setmana'?'Tots els equips':team.label;$('#pill-group').textContent=view==='setmana'?'':team.group||'';if(view==='setmana'){ $('#updated').textContent='Calendaris dels equips del SHUM';mountWeekly($('#content'),config,{asset,active:{id:team.id,data:league},teamIds:null});}
$('#ranking-scope')?.addEventListener('change',e=>{rankingScope=e.target.value;render();if(rankingScope==='or')loadOr();});$('#ranking-group')?.addEventListener('change',e=>{rankingGroup=e.target.value;render();});$('#refresh-or')?.addEventListener('click',()=>loadOr(true));if($('#refresh-or'))$('#refresh-or').disabled=orBusy;$('#ranking-color')?.addEventListener('change',e=>{cardColor=e.target.value;render();});$('#keeper-order')?.addEventListener('change',e=>{keeperOrder=e.target.value;render();});$('#only-shum')?.addEventListener('change',e=>{onlySHUM=e.target.checked;render();});$('#round')?.addEventListener('change',e=>{round=e.target.value;render();});$('#filter')?.addEventListener('change',e=>{filter=e.target.value;render();});$('#search')?.addEventListener('input',e=>{const pos=e.target.selectionStart;search=e.target.value;render();$('#search').focus();if(pos!=null)$('#search').setSelectionRange(pos,pos);});}
function cardChips(c){if(!c)return '—';const out=[['yellow','groga'],['blue','blava'],['red','vermella']].filter(([k])=>c[k]>0).map(([k,l])=>`<span class="card-chip ${k}" title="${c[k]} ${l}${c[k]>1?(l==='groga'?'s':'es'):''}">${c[k]}</span>`).join('');return out||'—';}
function rosterTable(list){const show=v=>v==null?'—':esc(v);return list?.length?`<div class="table-wrap"><table><thead><tr>${['#','Jugador','Posició','Gols','Encaixats','Targetes'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${list.map(p=>`<tr><td>${p.number}</td><td>${esc(p.name)}</td><td>${p.keeper?'Porter':'Jugador'}</td><td>${show(p.goals)}</td><td>${p.keeper?show(p.conceded):'—'}</td><td>${cardChips(p.cards)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="help">Alineació pendent de l’acta de FECAPA.</p>';}
function videoBlock(m){if(!team.videos)return '';if(!m.video)return m.score&&isSHUM(m)?'<section class="video-review"><h3>Vídeo del partit</h3><p class="help">Vídeo pendent de publicar.</p></section>':'';const src=videoSource(m.video);return `<section class="video-review"><div class="section-title"><h3>Vídeo del partit</h3><div class="match-actions"><a class="secondary" href="${esc(src.url||m.video)}" target="_blank" rel="noopener">Obre el vídeo ↗</a></div></div>${src.kind==='drive'?`<div class="video-frame"><iframe src="${esc(src.embed)}" title="Vídeo ${esc(m.home)} – ${esc(m.away)}" allow="autoplay; fullscreen" allowfullscreen loading="lazy"></iframe></div>`:src.kind==='native'?`<video class="video-frame" src="${esc(src.url)}" controls preload="metadata"></video>`:''}</section>`;}
function openMatch(id){const m=matches().find(x=>x.id===id);if(!m)return;$('#match-content').innerHTML=`<div class="dialog-top"><span class="tiny">JORNADA ${m.round} · ${date(m.date)}${m.time?` · ${m.time} h`:''}</span><h2 id="dialog-title">${esc(short(m.home))} – ${esc(short(m.away))}</h2><strong class="score-big">${score(m)}</strong> <span class="tiny">${m.score?'FINALITZAT':'PENDENT'}</span></div>${videoBlock(m)}<div class="roster-grid"><div class="panel"><h3>${esc(short(m.home))}</h3>${rosterTable(m.rosters?.home)}${m.coaches?.home?`<p class="help"><strong>Entrenador:</strong> ${esc(m.coaches.home)}</p>`:''}</div><div class="panel"><h3>${esc(short(m.away))}</h3>${rosterTable(m.rosters?.away)}${m.coaches?.away?`<p class="help"><strong>Entrenador:</strong> ${esc(m.coaches.away)}</p>`:''}</div></div><p class="help">${m.rosters?.home?.length?'Alineacions i gols de l’acta oficial de FECAPA. «—» indica dades no disponibles.':'Dades detallades pendents de l’acta de FECAPA.'}</p>${m.fullMatchKeepers ? '<p class="help">El porter que ha disputat tot el partit s’ha confirmat manualment.</p>' : ''}${team.playerGoals?'':'<p class="help captain-note"><strong>Gols al capità.</strong> En aquesta categoria, l’acta de FECAPA apunta tots els gols de l’equip al capità; no són gols individuals.</p>'}<div class="form-row">${m.okmobReportSource?.startsWith('https://okmob.app/c/') ? `<a class="secondary" href="${esc(m.okmobReportSource)}" target="_blank" rel="noopener">Acta a OKMob ↗</a>` : ''}${m.reportSource?.startsWith("https://jok.cat/acta/") ? `<a class="secondary" href="${esc(m.reportSource)}" target="_blank" rel="noopener">Acta a JOK.cat ↗</a>` : ""}${m.date&&m.time?'<button type="button" class="secondary" id="ical">↓ Afegeix al calendari</button>':''}<a class="secondary" href="${esc(league.source)}" target="_blank" rel="noopener">${team.provider==='rfep'?'RFEP':'FECAPA'} ↗</a></div>`;
$('#ical')?.addEventListener('click',()=>{const dt=m.date.replaceAll('-','')+'T'+m.time.replace(':','')+'00';download(`SHUM-${team.id}-jornada-${m.round}.ics`,['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SHUM//Hoquei patins//CA','BEGIN:VEVENT',`UID:${m.id}@shum-partits`,`DTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')}`,`DTSTART;TZID=Europe/Madrid:${dt}`,`SUMMARY:${m.home} - ${m.away}`,'END:VEVENT','END:VCALENDAR',''].join('\r\n'),'text/calendar');});if(!$('#match-dialog').open)$('#match-dialog').showModal();}
document.addEventListener('click',e=>{const v=e.target.closest('[data-view]');if(v){view=v.dataset.view;location.hash=view;render();}const m=e.target.closest('[data-match]');if(m)openMatch(m.dataset.match);});$('#close-dialog').addEventListener('click',()=>$('#match-dialog').close());window.addEventListener('hashchange',()=>{view=titles[location.hash.slice(1)]?location.hash.slice(1):'inici';render();});
function pickTeam(id){try{localStorage.setItem('shum-team',id);}catch{}const u=new URL(location.href);u.searchParams.set('equip',id);u.searchParams.delete('rival');location.href=u.pathname+u.search+'#inici';}
function teamPicker(){const sel=$('#team-select');
// El desplegable sempre mostra tots els equips; els favorits, a dalt de tot.
const favIds=favorites?.ids||[],favs=config.teams.filter(t=>favIds.includes(t.id)),rest=config.teams.filter(t=>!favIds.includes(t.id));
const opt=t=>`<option value="${esc(t.id)}" ${t.id===team.id?'selected':''}>${esc(t.label)}</option>`;
const sections=[...new Set(rest.map(t=>t.section))];
sel.innerHTML=(favs.length?`<optgroup label="★ Els meus favorits">${favs.map(opt).join('')}</optgroup>`:'')+sections.map(sec=>`<optgroup label="${esc(sec)}">${rest.filter(t=>t.section===sec).map(opt).join('')}</optgroup>`).join('');sel.onchange=()=>pickTeam(sel.value);}
function applyTeamLabels(){$('#refresh').textContent=team.provider==='rfep'?'↻ Recarrega RFEP':'↻ Actualitza FECAPA';const category=team.label.split(' · ')[0];$('#brand-category').textContent=category.toUpperCase();$('#pill-label').textContent=team.label;$('#pill-group').textContent=team.group||'';$('#footer-label').textContent=`SHUM · ${league.league} · ${config.season}`;document.title=`SHUM · ${team.label}`;for(const v of ['golejadors','porters','targetes']){const b=document.querySelector(`nav [data-view="${v}"]`);if(b)b.hidden=!team.rankings||(v==='golejadors'&&!team.playerGoals);}}
async function refreshNow(silent=false){const b=$('#refresh');if(b.disabled)return;b.disabled=true;markTry(team.id);try{if(!silent)tell(team.provider==='rfep'?'Consultant el calendari oficial de RFEP…':'Consultant el calendari oficial de FECAPA…');else tell('Hi ha partits jugats sense resultat: consultant '+(team.provider==='rfep'?'RFEP':'FECAPA')+'…');const {data,failed,published}=await refreshTeam(team,league);league={...data,teamCoaches:{...league.teamCoaches,...data.teamCoaches}};try{localStorage.setItem(storageKey('shum-league'),JSON.stringify(league));}catch{}render();tell((published?'S’ha carregat l’últim calendari publicat.':'Calendari actualitzat des de '+(team.provider==='rfep'?'RFEP':'FECAPA')+'.')+(failed?` No s’han pogut importar ${failed} actes; es conserven les ja disponibles.`:''));}catch(e){tell('No s’ha pogut actualitzar: '+e.message+' Es mantenen les dades actuals.');}finally{b.disabled=false;}}
$('#refresh').addEventListener('click',()=>refreshNow());

const asset=path=>new URL('./'+path+new URL(import.meta.url).search,import.meta.url);
try{
  config=await (await fetch(asset('teams.json'),{cache:'no-store'})).json();
  const wanted=new URL(location.href).searchParams.get('equip');let saved=null;try{saved=localStorage.getItem('shum-team');}catch{}
  team=preferredTeam(config.teams,{wanted,saved,favorites:readFavorites(config.teams).ids,fallback:config.default});
  if(wanted&&team.id===wanted){try{localStorage.setItem('shum-team',team.id);}catch{}}
  const response=await fetch(asset(team.file),{cache:'no-store'});if(!response.ok)throw Error();league=await response.json();
  try{const cached=JSON.parse(localStorage.getItem(storageKey('shum-league')));if(cached?.matches?.length&&cached.team===league.team&&cached.updatedAt>league.updatedAt)league={...cached,teamCoaches:{...league.teamCoaches,...cached.teamCoaches},matches:retainPublishedReports(cached.matches,league)};}catch{}
  orData=readCompetitionCache(team)||{matches:[]};
  favorites=initFavorites(config,team.id,(state,edited)=>{favorites=state;if(state.mode==='favorites'&&state.ids.length&&!state.ids.includes(team.id)){pickTeam(state.ids[0]);return;}teamPicker();render();},pickTeam);teamPicker();applyTeamLabels();
  try{const shared=await readVideos();for(const row of shared)if(row?.video&&league.matches.some(m=>m.id===row.match_id)){try{sharedVideos[row.match_id]=safeURL(row.video);}catch{}}}catch(e){tell('No s’han pogut consultar els vídeos compartits: '+e.message);}
  view=titles[location.hash.slice(1)]?location.hash.slice(1):'inici';render();
  const liveCheck=()=>{if(document.visibilityState!=='hidden'&&shouldRefresh(team,league,{lastTry:readLastTry(team.id)}))refreshNow(true);};
  liveCheck();setInterval(liveCheck,60000);document.addEventListener('visibilitychange',liveCheck);
}catch{$('#content').textContent='No s’ha pogut carregar el calendari. Torna a obrir la pàgina.';}
