import {test} from 'node:test';import assert from 'node:assert/strict';
import {playerStats,teamScoring,validateRoster} from '../public/ui/player-stats.js';
import {validateBackup} from '../public/ui/core.js';
import {analysisFile,parseAnalysis} from '../public/ui/analysis-file.js';
import {reconcileGoals,retainBetterGoalBreakdown} from '../public/ui/official-rosters.js';
import {rankingsMarkup} from '../public/ui/rankings.js';
const player=(name,fields={})=>({number:1,name,goals:0,...fields});
const match=(id,date,home,away)=>({id,date,home:'SHUM',away:'Rival',score:[2,1],rosters:{home,away}});
test('stats sum played records, keep teams separate and leave unknown minutes and cards unknown',()=>{const games=[match('1','2026-10-01',[player('A',{goals:2,minutes:10,age:12,cards:{blue:1,red:0,yellow:0}})],[player('A',{goals:1})]),match('2','2026-10-08',[player('A',{goals:3,age:13})],[])];const stats=playerStats(games);const a=stats.scorers.find(p=>p.team==='SHUM');assert.equal(a.goals,5);assert.equal(a.minutes,10);assert.equal(a.minutesKnown,1);assert.equal(a.appearances,2);assert.equal(a.age,13);assert.equal(a.cards.blue,1);assert.equal(a.cardsKnown.blue,1);assert.equal(stats.players.length,2);assert.equal(stats.sidesCovered,3);assert.equal(stats.sidesTotal,4);});
test('goalkeeper conceded comes from the rival score only when one keeper is listed, and manual values win',()=>{const single=match('1','2026-10-01',[player('P',{keeper:true})],[]);const one=playerStats([single]);assert.equal(one.keepers.length,1);assert.equal(one.keepers[0].conceded,1);assert.equal(one.keepers[0].rate,null);const two=match('2','2026-10-08',[player('P',{keeper:true}),{...player('Q',{keeper:true}),number:2}],[]);assert.equal(playerStats([two]).keepers.length,0);const manual=match('3','2026-10-15',[player('P',{keeper:true,minutes:20,conceded:0})],[]);const both=playerStats([single,manual]).keepers[0];assert.equal(both.conceded,1);assert.equal(both.appearances,2);assert.equal(both.average,0.5);assert.equal(both.rate,null);assert.equal(playerStats([manual]).keepers[0].rate,0);});
test('rich rosters preserve goalkeeper flags, unknowns, cards and ages through both backup formats',()=>{const roster=[player('P',{keeper:true,minutes:12.5,conceded:0,age:13,cards:{blue:0,red:1,yellow:null}})];const game=match('1','2026-10-01',roster,[]);const backup=validateBackup({version:1,overrides:{'1':{rosters:game.rosters}}},['1']);assert.equal(backup.overrides['1'].rosters.home[0].keeper,true);assert.equal(backup.overrides['1'].rosters.home[0].cards.yellow,null);const file=analysisFile(game,[]);assert.equal(parseAnalysis(JSON.parse(JSON.stringify(file)),'1').rosters.home[0].minutes,12.5);for(const fields of [{minutes:-1},{age:12.5},{cards:{red:-1}},{conceded:200}])assert.throws(()=>validateRoster([player('P',fields)]));assert.throws(()=>validateRoster([player('A'),player('B')]));});
test('goalkeepers never appear in the scorers ranking',()=>{const stats=playerStats([match('1','2026-10-01',[player('P',{keeper:true,goals:0}),{...player('J',{goals:2}),number:7}],[])]);assert.deepEqual(stats.scorers.map(p=>p.name),['J']);assert.equal(stats.keepers.length,1);});

test('team scoring keeps tied leaders and counts complete reports for the selected side', () => {
  const first = match('1', '2026-10-01', [player('A', {goals: 2})], []);
  const second = {
    ...match('2', '2026-10-08', [player('Rival', {goals: 5})], [player('B', {goals: 2})]),
    home: 'Rival',
    away: 'SHUM',
    score: [5, 3],
  };
  const unplayed = {...first, date: null, score: null};
  const otherTeams = {...first, home: 'Altre rival'};
  const stats = teamScoring([first, second, unplayed, otherTeams], 'SHUM');
  assert.deepEqual(stats.leaders.map(({name, goals}) => [name, goals]), [['A', 2], ['B', 2]]);
  assert.equal(stats.played, 2);
  assert.equal(stats.complete, 1);
  assert.equal(stats.creditedGoals, 4);
  assert.equal(stats.totalGoals, 5);
});

test('a team with complete goalless reports has no leading scorer', () => {
  const game = {...match('1', '2026-10-01', [player('A')], []), score: [0, 1]};
  assert.deepEqual(teamScoring([game], 'SHUM'), {leaders: [], scorers: [], creditedGoals: 0, totalGoals: 0, complete: 1, played: 1});
});

test('refreshes preserve the better goal breakdown for each side of an unchanged score', () => {
  const verified = {home: [player('A', {goals: 1})], away: [player('B', {goals: null})]};
  const fresh = {home: [player('A', {goals: null})], away: [player('B', {goals: 2})]};
  assert.deepEqual(retainBetterGoalBreakdown(fresh, verified, [3, 2]), {home: verified.home, away: fresh.away});
});

test('refreshes keep verified keeper marks when fresh goal totals match but position is missing', () => {
  const game = {home: [player('A', {goals: 1}), player('B', {number: 2, keeper: false})], away: []};
  const verified = {home: [game.home[0], {...game.home[1], keeper: true}], away: []};
  assert.deepEqual(retainBetterGoalBreakdown(game, verified, [1, 0]), verified);
});

test('a fresh report keeps reported scorers when some goals remain unattributed', () => {
  const rosters = {
    home: [player('A', {goals: 2}), player('B', {number: 2})],
    away: [player('C', {goals: 3})],
  };
  const result = reconcileGoals(rosters, [4, 1], {fromReport: true});
  assert.deepEqual(result.home.map(p => p.goals), [2, null]);
  assert.equal(result.away[0].goals, null);
});

test('keeper cards show proven goals and explain each missing match', () => {
  const games = [
    {...match('one', '2026-10-01', [player('A', {keeper: true})], []), round: 1},
    {...match('none', '2026-10-08', [player('A')], []), round: 2},
    {...match('two', '2026-10-15', [player('A', {keeper: true}), player('B', {number: 2, keeper: true})], []), round: 3},
  ];
  const markup = rankingsMarkup(games, 'porters', {own: 'SHUM'});
  const [first, second] = markup.split('<li class="rank-player').slice(1);
  assert.match(first, /Gols encaixats atribuïts<\/dt><dd>1<\/dd>/);
  assert.match(first, /Actes amb dades<\/dt><dd>1 de 3<\/dd>/);
  assert.match(first, /Jornada 2.*Cap porter identificat a l’acta/s);
  assert.match(first, /Jornada 3.*no detalla el repartiment/s);
  assert.match(second, /Gols encaixats atribuïts<\/dt><dd>—<\/dd>/);
  assert.doesNotMatch(markup, /Dades pendents de completar/);
});

test('a manually confirmed full-match keeper counts when the roster has no keeper mark', () => {
  const confirmed = player('A');
  const home = {...match('one', '2026-10-24', [confirmed], []), fullMatchKeepers: {home: 'A'}};
  const away = {
    ...match('two', '2026-11-01', [], [confirmed]),
    home: 'Rival',
    away: 'SHUM',
    score: [5, 0],
    fullMatchKeepers: {away: 'A'},
  };
  const [keeper] = playerStats([home, away]).keepers;
  assert.equal(keeper.name, 'A');
  assert.equal(keeper.appearances, 2);
  assert.equal(keeper.conceded, 6);
});

test('a keeper identified in another report is listed with goals unknown for this match', () => {
  const source = 'https://jok.cat/acta/123456/example';
  const game = {
    ...match('one', '2026-11-01', [player('A')], []),
    round: 6,
    keeperRoleSources: {home: {A: source}},
  };
  const stats = playerStats([game]);
  assert.equal(stats.players[0].keeper, true);
  assert.equal(stats.players[0].concededKnown, 0);
  assert.equal(stats.keepers.length, 0);
  assert.equal(stats.scorers.length, 0);
  const markup = rankingsMarkup([game], 'porters', {own: 'SHUM'});
  assert.match(markup, /href="https:\/\/jok\.cat\/acta\/123456\/example"/);
  assert.match(markup, /Gols encaixats atribuïts<\/dt><dd>—<\/dd>/);
});
