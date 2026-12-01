/* Матчи: футбол, хоккей, баскетбол (открытые ленты ESPN) */

import { cached, fetchJson } from './util.js';

const FEEDS = [
  { id: 'soccer/all', league: 'Футбол' },
  { id: 'hockey/nhl', league: 'НХЛ' },
  { id: 'basketball/nba', league: 'НБА' },
];

function pick(event, league) {
  const comp = event.competitions?.[0];
  if (!comp) return null;
  const teams = (comp.competitors || []).map((team) => ({
    name: team.team?.shortDisplayName || team.team?.displayName || team.team?.name || '—',
    score: team.score ?? '',
    home: team.homeAway === 'home',
  }));
  if (teams.length < 2) return null;
  const home = teams.find((team) => team.home) || teams[0];
  const away = teams.find((team) => team !== home) || teams[1];
  const state = event.status?.type?.state || 'pre';
  return {
    league,
    name: `${away.name} — ${home.name}`,
    score: state === 'pre' ? '' : `${away.score} : ${home.score}`,
    detail: event.status?.type?.shortDetail || event.status?.displayClock || '',
    live: state === 'in',
    starts: event.date || '',
  };
}

export async function matches() {
  return cached('sports:v1', async () => {
    const lists = await Promise.all(
      FEEDS.map(async (feed) => {
        try {
          const data = await fetchJson(
            `https://site.api.espn.com/apis/site/v2/sports/${feed.id}/scoreboard`,
            { timeoutMs: 7000 },
          );
          return (data?.events || []).map((event) => pick(event, feed.league)).filter(Boolean);
        } catch {
          return [];
        }
      }),
    );
    const items = lists.flat().filter((item) => item && item.name);
    const ordered = [...items.filter((item) => item.live), ...items.filter((item) => !item.live)];
    return { items: ordered.slice(0, 8) };
  });
}
