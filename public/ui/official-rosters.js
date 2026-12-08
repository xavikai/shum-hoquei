export function playerName(name){return name.replace(/\s*\(C\)\s*\.?\s*$/,'').replace(/\s+\.\s*$/,'').trim();}
export function reconcileGoals(rosters, score, {fromReport = false} = {}) {
  const result = {};
  for (const [index, side] of ['home', 'away'].entries()) {
    const players = rosters[side] ?? [];
    const teamGoals = score?.[index];
    const sum = players.reduce((total, player) => total + (player.goals ?? 0), 0);
    const complete = sum === teamGoals && players.every(player => player.goals != null);
    // Els gols que l'acta atribueix segueixen sent útils si falta el detall de la resta.
    const partial = fromReport && sum <= teamGoals;
    result[side] = players.map(player => ({
      ...player,
      name: playerName(player.name),
      goals: complete || (partial && player.goals > 0) ? player.goals : null,
    }));
  }
  return result;
}

const sameName = (player, name) => player.name.localeCompare(name, 'ca', {sensitivity: 'base'}) === 0;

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
    const players = useFallback ? fallback : roster;
    const sourceWithKeepers = roster.some(player => player.keeper) ? roster : fallback;
    if (players === sourceWithKeepers) return [side, players];
    const keepers = sourceWithKeepers.filter(player => player.keeper);
    const matched = new Set(players.filter(player => keepers.some(keeper =>
      player.number === keeper.number && sameName(player, keeper.name))));
    if (!matched.size) return [side, players];
    return [side, players.map(player => {
      const keeper = matched.has(player);
      return keeper === Boolean(player.keeper) ? player : {...player, keeper};
    })];
  }));
}

export function fillConceded(match) {
  if (!Array.isArray(match?.score) || !match.rosters) return match;

  const rosters = {};
  for (const [index, side] of ['home', 'away'].entries()) {
    const players = match.rosters[side] ?? [];
    const confirmedName = match.fullMatchKeepers?.[side];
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
