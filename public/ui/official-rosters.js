export function playerName(name){return name.replace(/\s*\(C\)\s*\.?\s*$/,'').replace(/\s+\.\s*$/,'').trim();}
export function reconcileGoals(rosters,score){const result={};for(const [i,side] of ['home','away'].entries()){const list=rosters[side]||[],sum=list.reduce((n,p)=>n+(p.goals??0),0),complete=list.length>0&&list.every(p=>p.goals!=null)&&sum===score?.[i];result[side]=list.map(p=>({...p,name:playerName(p.name),goals:complete?p.goals:null}));}return result;}

export function retainBetterGoalBreakdown(current, verified, score) {
  const attributed = (players, limit) => {
    const goals = players.filter(player => Number.isInteger(player.goals) && player.goals >= 0);
    const sum = goals.reduce((total, player) => total + player.goals, 0);
    return goals.length && sum <= limit ? sum : -1;
  };
  return Object.fromEntries(['home', 'away'].map((side, index) => {
    const roster = current?.[side] ?? [];
    const fallback = verified?.[side] ?? [];
    const useFallback = !roster.length || attributed(fallback, score[index]) > attributed(roster, score[index]);
    return [side, useFallback ? fallback : roster];
  }));
}

export function fillConceded(match) {
  if (!Array.isArray(match?.score) || !match.rosters) return match;

  const rosters = {};
  for (const [index, side] of ['home', 'away'].entries()) {
    const players = match.rosters[side] ?? [];
    const confirmedName = match.fullMatchKeepers?.[side];
    const sameName = (player, name) => player.name.localeCompare(name, 'ca', {sensitivity: 'base'}) === 0;
    const confirmed = confirmedName && players.find(player => sameName(player, confirmedName));
    const marked = players.filter(player => player.keeper);
    const keeper = confirmed || (marked.length === 1 ? marked[0] : null);
    const roleSources = Object.entries(match.keeperRoleSources?.[side] ?? {});
    rosters[side] = keeper || roleSources.length ? players.map(player => {
      if (player === keeper) return {...player, keeper: true, conceded: player.conceded ?? match.score[1 - index]};
      const source = roleSources.find(([name]) => sameName(player, name))?.[1];
      return typeof source === 'string' && source.startsWith('https://jok.cat/acta/') ?
        {...player, keeperRoleSource: source} : player;
    }) : players;
  }
  return {...match, rosters};
}
