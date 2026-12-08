import {scopesFor} from './ranking-scope.js';
import {playerStats} from './player-stats.js';
import {teamCrest} from './crests.js';
import {fillConceded} from './official-rosters.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[char]);
const colors = [['blue', 'Blaves'], ['red', 'Vermelles'], ['yellow', 'Grogues']];
const number = value => value.toLocaleString('ca-ES', {maximumFractionDigits: 2});
const matchDate = new Intl.DateTimeFormat('ca-ES', {dateStyle: 'short', timeZone: 'Europe/Madrid'});
const known = (value, count, played) => count ? `${value}${count < played ? ' · parcial' : ''}` : '—';
const playerKey = p => JSON.stringify([p.team, p.group, p.name]);
const cardTotal = p => Object.values(p.cards).reduce((sum, value) => sum + value, 0);
const hasCardsData = p => Object.values(p.cardsKnown).some(Boolean);
const byName = (a, b) => a.name.localeCompare(b.name, 'ca') || a.team.localeCompare(b.team, 'ca');
const options = (values, active) => values.map(([value, name]) =>
  `<option value="${esc(value)}"${String(value) === active ? ' selected' : ''}>${esc(name)}</option>`).join('');
export const minutesText = p => p.minutesKnown ? `${number(p.minutes)} min${p.minutesKnown < p.appearances ? ' · parcial' : ''}` : '—';

function playerCard(player, groupName, metrics, {position, highlight, status = '', details = ''} = {}) {
  return `<li class="rank-player${highlight ? ' rank-player--own' : ''}">
    <div class="rank-player-header">
      ${teamCrest(player.team)}
      <div class="rank-player-identity">
        <h3>${esc(player.name)}</h3>
        <p>${esc(player.team)} · ${esc(groupName)} · Dorsal ${player.number}</p>
        <p>${player.appearances} ${player.appearances === 1 ? 'acta' : 'actes'}</p>
      </div>
      ${position ? `<span class="rank-place" aria-label="Posició ${position}">${position}</span>` : ''}
    </div>
    ${status ? `<p class="rank-status">${status}</p>` : ''}
    <dl class="rank-metrics">
      ${metrics.map(([label, value, color]) => `<div class="rank-metric${color ? ` rank-metric--${color}` : ''}">
        <dt>${label}</dt><dd>${value}</dd>
      </div>`).join('')}
    </dl>
    ${details}
  </li>`;
}

function playerCards(rows, card, emptyText) {
  return rows.length ? `<ul class="rank-grid">${rows.map(card).join('')}</ul>` :
    `<div class="empty"><p>${emptyText}</p></div>`;
}

const comparableName = name => name.trim().toLocaleUpperCase('ca').replace(/\s+/g, ' ');

function keeperGapsMarkup(player, matches, ownGroup) {
  if (player.concededKnown === player.appearances) return '';
  const missing = [];
  const name = comparableName(player.name);
  for (const match of matches) {
    if ((match.group || 8) !== player.group) continue;
    const side = match.home === player.team ? 'home' : match.away === player.team ? 'away' : null;
    if (!side) continue;
    const roster = match.rosters?.[side] ?? [];
    const row = roster.find(entry => comparableName(entry.name) === name);
    if (!row || row.conceded != null) continue;
    const keepers = roster.filter(entry => entry.keeper).length;
    const reason = !keepers ? 'Cap porter identificat a l’acta.' :
      row.keeper ? 'L’acta indica diversos porters i no detalla el repartiment.' : 'L’acta no l’identifica com a porter.';
    const opponent = side === 'home' ? match.away : match.home;
    const date = match.date ? ` · ${matchDate.format(new Date(match.date + 'T12:00:00Z'))}` : '';
    const detail = (match.group || ownGroup) === ownGroup ?
      ` <button type="button" class="quiet" data-match="${esc(match.id)}">Fitxa del partit</button>` : '';
    const roleSource = row.keeperRoleSource?.startsWith('https://jok.cat/acta/') ?
      ` <a class="quiet" href="${esc(row.keeperRoleSource)}" target="_blank" rel="noopener">Posició en una altra acta</a>` : '';
    missing.push(`<li><strong>Jornada ${esc(match.round)} · ${esc(opponent)}${date}</strong><br>${reason}${detail}${roleSource}</li>`);
  }
  if (!missing.length) return '';
  return `<details class="rank-gaps">
    <summary>${missing.length} ${missing.length === 1 ? 'acta sense atribució de gols' : 'actes sense atribució de gols'}</summary>
    <ul>${missing.join('')}</ul>
  </details>`;
}

function keepersMarkup(matches, stats, choose, renderCard, order, ownGroup) {
  let sorted = choose(stats.keepers);
  if (order === 'average') {
    sorted.sort((a, b) => a.average - b.average || b.appearances - a.appearances || byName(a, b));
  }
  if (order === 'rate') {
    sorted = sorted.filter(player => player.rate != null).sort((a, b) => a.rate - b.rate || b.minutes - a.minutes);
  }

  const ranked = new Set(sorted.map(playerKey));
  const measuredAverage = p => p.concededKnown ? p.conceded / p.concededKnown : Infinity;
  const pending = choose(stats.players.filter(p => p.keeper && !ranked.has(playerKey(p)))).sort((a, b) => {
    const withData = Number(b.concededKnown > 0) - Number(a.concededKnown > 0);
    const difference = order === 'average' ? measuredAverage(a) - measuredAverage(b) : a.conceded - b.conceded;
    return withData || difference || byName(a, b);
  });
  const rows = [...sorted, ...pending];
  const reports = matches.filter(match => Array.isArray(match.score)).map(fillConceded);
  return playerCards(rows, (p, index) => {
    const position = index < sorted.length ? index + 1 : undefined;
    const metrics = [
      ['Gols encaixats atribuïts', p.concededKnown ? number(p.conceded) : '—'],
      ['Mitjana registrada', p.concededKnown ? number(measuredAverage(p)) : '—'],
      ['Actes amb dades', `${p.concededKnown} de ${p.appearances}`],
    ];
    if (order === 'rate') metrics.push(['Gols per 60 min', position ? number(p.rate) : '—']);
    return renderCard(p, metrics, {position, details: keeperGapsMarkup(p, reports, ownGroup)});
  }, 'Encara no consta cap porter a les alineacions d’aquest àmbit.');
}

function cardsMarkup(stats, choose, renderCard, color) {
  const players = choose(stats.players);
  const rows = color === 'all'
    ? players.sort((a, b) => Number(hasCardsData(b)) - Number(hasCardsData(a)) || cardTotal(b) - cardTotal(a) || byName(a, b))
    : players.filter(p => p.cardsKnown[color] && p.cards[color] > 0)
      .sort((a, b) => b.cards[color] - a.cards[color] || byName(a, b));
  return playerCards(rows, p => {
    const partial = hasCardsData(p) && Object.values(p.cardsKnown).some(count => count < p.appearances);
    const metrics = colors.map(([key, label]) => [label, p.cardsKnown[key] ? p.cards[key] : '—', key]);
    metrics.push(['Total registrat', hasCardsData(p) ? cardTotal(p) : '—']);
    return renderCard(p, metrics, {status: partial ? 'Dades parcials' : ''});
  }, color === 'all' ? 'Encara no hi ha alineacions en aquest àmbit.' : 'Cap targeta d’aquest color registrada.');
}

export function rankingsMarkup(matches, kind, {
  onlySHUM = false, own = '', team = {}, groups = [], ownGroup = 8, source = '',
  color = 'all', keeperOrder = 'total', scope = 'group', group = 'all', status = '',
} = {}) {
  const stats = playerStats(matches);
  const isOwn = name => own ? name === own : name.includes('SHUM');
  const choose = list => list.filter(p => !onlySHUM || isOwn(p.team));
  const groupName = p => groups.find(g => g.group === (p.group ?? ownGroup))?.name || `Grup ${p.group ?? ownGroup}`;
  const renderCard = (p, metrics, extra) => playerCard(p, groupName(p), metrics, {highlight: isOwn(p.team), ...extra});

  const controls = `<div class="controls">
    <label>Àmbit del rànquing <select id="ranking-scope" aria-label="Àmbit del rànquing">${options(scopesFor(team), scope)}</select></label>
    ${scope === 'or' ? `<select id="ranking-group" aria-label="Grup de la categoria">${options([['all', 'Tots els grups'], ...groups.map(g => [g.group, g.name])], group)}</select>
      <button id="refresh-or" type="button" class="secondary">↻ Actualitza la categoria</button>` : ''}
    ${kind === 'targetes' ? `<select id="ranking-color" aria-label="Color de targeta">${options([['all', 'Totes les targetes'], ...colors], color)}</select>` : ''}
    ${kind === 'porters' ? `<select id="keeper-order" aria-label="Ordre dels porters">${options([['total', 'Menys gols totals'], ['average', 'Menys gols per partit']], keeperOrder)}</select>` : ''}
  </div>
  <p class="help rank-refresh-status" id="or-status" role="status">${esc(status)}</p>`;
  const coverage = `<p class="help">Alineacions disponibles en ${stats.sidesCovered} de les ${stats.sidesTotal} que corresponen als partits finalitzats.</p>`;

  if (kind === 'porters') {
    return `${controls}
      <p class="muted">La mitjana es calcula amb els partits amb gols encaixats atribuïts. Les posicions del rànquing requereixen dades de tots els partits en què consta el porter.</p>
      ${coverage}${keepersMarkup(matches, stats, choose, renderCard, keeperOrder, ownGroup)}`;
  }
  if (kind === 'targetes') {
    return `${controls}
      <p class="muted">El 0 indica que a l’acta consten zero targetes d’aquell color. El guió indica que falten les dades.</p>
      ${coverage}${cardsMarkup(stats, choose, renderCard, color)}`;
  }

  const finished = matches.filter(m => m.score);
  const complete = (m, side, index) => {
    const players = m.rosters?.[side] ?? [];
    return players.length && players.every(p => p.goals != null) && players.reduce((sum, p) => sum + p.goals, 0) === m.score[index];
  };
  const pending = finished.filter(m => ['home', 'away'].some((side, index) => !complete(m, side, index)));
  const goalSides = finished.reduce((sum, m) => sum + ['home', 'away'].filter((side, index) => complete(m, side, index)).length, 0);
  return `${controls}${coverage}<p class="help">Detall complet dels gols en ${goalSides} de ${stats.sidesTotal} alineacions.</p>
    ${playerCards(choose(stats.scorers), (p, index) =>
      renderCard(p, [['Gols registrats', known(p.goals, p.goalsKnown, p.appearances)]], {position: index + 1}),
      'Encara no hi ha prou dades per mostrar els golejadors.')}
    ${pending.length ? `<div class="panel scoring-pending"><strong>Actes amb golejadors pendents</strong>
      ${pending.map(m => `<p>${esc(m.home)} – ${esc(m.away)} · Jornada ${m.round}
        ${m.group && m.group !== ownGroup ? `<a class="secondary" href="${esc(source)}" target="_blank" rel="noopener">Actes de la lliga ↗</a>` :
      `<button class="secondary" data-match="${esc(m.id)}">Fitxa del partit ↗</button>`}</p>`).join('')}
    </div>` : ''}`;
}
