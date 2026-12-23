// Pure rules: dates, records, luck, seasons. Nothing here touches the page or storage.
export const TZ = 'America/Phoenix';
const DAY = 864e5;
const fmt = o => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...o });
const F = {
  short: fmt({ month: 'short', day: 'numeric' }), long: fmt({ weekday: 'long', month: 'short', day: 'numeric' }),
  full: fmt({ month: 'long', day: 'numeric', year: 'numeric' }), time: fmt({ hour: 'numeric', minute: '2-digit' }),
  iso: new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }),
};
const noon = d => new Date(`${d}T12:00:00-07:00`);
export const today = (now = new Date()) => F.iso.format(now);
export const shortDate = d => F.short.format(noon(d));
export const longDate = d => F.long.format(noon(d));
export const fullDate = d => F.full.format(noon(d));
export const timeOf = iso => F.time.format(new Date(iso)).replace(/\u202f/g, ' ');

export const norm = s => String(s).toLowerCase().replace(/[.'’]/g, '').split(/\s+/).filter(w => w && !['jr', 'sr', 'ii', 'iii', 'iv'].includes(w)).join(' ');
export const played = g => g.us != null && g.them != null;
export const result = g => !played(g) ? '' : g.us > g.them ? 'W' : g.us < g.them ? 'L' : 'T';
export const score = g => played(g) ? `${g.us}-${g.them}` : '';
export const versus = g => g.home || g.neutral ? g.opp : `at ${g.opp}`;
export const matchup = g => g.neutral ? `Dolphins vs. ${g.opp}` : g.home ? `${g.opp} at Dolphins` : `Dolphins at ${g.opp}`;
export const round = g => ({ WC: 'Wild card', DIV: 'Divisional round', CON: 'AFC Championship', SB: 'Super Bowl', OLD: 'My older game' })[g.type] || `Week ${g.week}`;
// The league sets the real Week 18 time only a few days ahead.
export const timeMayChange = g => !played(g) && g.type === 'REG' && g.week === 18;
export const startOf = g => new Date(g.kickoff || `${g.date}T10:00:00-07:00`);
export const the = opp => opp === 'Washington' ? opp : `the ${opp}`;
export function outcome(g) {
  const away = !g.home && !g.neutral;
  return `${{ W: away ? 'Won at' : 'Beat', L: away ? 'Lost at' : 'Lost to', T: 'Tied' }[result(g)]} ${the(g.opp)}`;
}

export function tally(games) {
  const t = { w: 0, l: 0, t: 0, n: 0 };
  for (const g of games) { const r = result(g); if (r) { t[r.toLowerCase()]++; t.n++; } }
  t.pct = t.n ? (t.w + t.t / 2) / t.n : 0;
  return t;
}
export const recordText = t => `${t.w}-${t.l}${t.t ? `-${t.t}` : ''}`;
export const regular = games => games.filter(g => g.type === 'REG');

// The game to count down to. It stays up for 12 hours after kickoff while the final score is on its way.
export const nextGame = (games, now = new Date()) => games.find(g => !played(g) && startOf(g).getTime() + DAY / 2 > now.getTime()) || null;
export const lastGame = games => games.filter(played).at(-1) || null;
export function parts(to, now = new Date()) {
  const ms = Math.max(0, to - now), min = Math.ceil(ms / 6e4);
  return { days: Math.floor(min / 1440), hours: Math.floor(min / 60) % 24, min: min % 60, over: ms === 0 };
}
export const daysUntil = (d, now = new Date()) => Math.round((noon(d) - noon(today(now))) / DAY);

// The season you can still predict: the first one whose opening game hasn't kicked off.
export function nextSeason(games, now = new Date()) {
  const latest = Math.max(...games.map(g => g.season));
  const first = regular(games).find(g => g.season === latest);
  return first && startOf(first) > now ? latest : latest + 1;
}
export const seasonOfDate = d => +d.slice(0, 4) - (+d.slice(5, 7) < 3 ? 1 : 0);

export const WHERE = { home: 'Home', bar: 'A bar', stadium: 'The stadium', other: 'Somewhere else' };
export const watched = (games, logs) => games.filter(g => logs[g.id]?.where && played(g));
function groups(games, namesOf) {
  const m = new Map();
  for (const g of games) for (const n of new Set(namesOf(g))) if (n) m.set(n, [...(m.get(n) || []), g]);
  return [...m].map(([name, gs]) => ({ name, ...tally(gs) })).sort((a, b) => b.pct - a.pct || b.n - a.n || a.name.localeCompare(b.name));
}
export function watchRecord(games, logs) {
  const mine = watched(games, logs), L = g => logs[g.id];
  const out = {
    all: tally(mine), where: groups(mine, g => [WHERE[L(g).where]]), places: groups(mine, g => [L(g).where === 'stadium' ? '' : L(g).place]),
    who: groups(mine, g => L(g).who), wore: groups(mine, g => L(g).wore),
  };
  // Something needs two games and at least one win before it counts as lucky.
  const lucky = list => list.find(x => x.n >= 2 && x.w > 0) || null;
  out.lucky = { place: lucky([...out.where, ...out.places].sort((a, b) => b.pct - a.pct || b.n - a.n)), who: lucky(out.who), wore: lucky(out.wore) };
  return out;
}

const margin = g => g.us - g.them;
export function bestAndWorst(games, logs, picks = {}) {
  const mine = games.filter(g => logs[g.id] && played(g)), by = id => mine.find(g => g.id === id);
  const wins = mine.filter(g => margin(g) > 0).sort((a, b) => margin(b) - margin(a));
  const losses = mine.filter(g => margin(g) < 0).sort((a, b) => margin(a) - margin(b));
  return { best: by(picks.best) || wins[0] || null, worst: by(picks.worst) || losses[0] || null };
}
export function commonest(lists) {
  const n = new Map();
  for (const l of lists) for (const x of l || []) if (x) n.set(x, (n.get(x) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}

export function onThisDay(games, monthDay, before) {
  return games.filter(g => played(g) && g.date.slice(5) === monthDay && g.date < before).reverse();
}
// Steps to the nearest day of the year, either way, that has a past game.
export function gameDay(games, monthDay, step) {
  const days = [...new Set(games.filter(played).map(g => g.date.slice(5)))].sort();
  if (!days.length) return monthDay;
  return step > 0 ? days.find(d => d > monthDay) || days[0] : days.findLast(d => d < monthDay) || days.at(-1);
}

// My picks beside the real ones, round by round.
export function draftRows(mine, real) {
  const rows = [], called = p => real.some(r => norm(r.name) === norm(p.name));
  const rounds = [...new Set([...mine, ...real].map(p => p.round))].sort((a, b) => a - b);
  for (const n of rounds) {
    const a = mine.filter(p => p.round === n), b = real.filter(p => p.round === n);
    // A correct call sits beside the player it named.
    const left = [...a], pairs = b.map(r => { const i = left.findIndex(p => norm(p.name) === norm(r.name)); return i < 0 ? null : left.splice(i, 1)[0]; });
    b.forEach((r, i) => rows.push({ round: n, mine: pairs[i] || left.shift() || null, real: r }));
    left.forEach(p => rows.push({ round: n, mine: p, real: null }));
  }
  return { rows, right: mine.filter(p => !p.late && called(p)).length, called };
}
export const moveKey = (year, m) => `${year}|${m.dir}|${norm(m.name)}`;
