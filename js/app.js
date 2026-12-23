import * as L from './logic.js';
import * as S from './store.js';
import { LAND, LINES } from './map.js';

const $ = s => document.querySelector(s), view = $('#view'), sheet = $('#sheet');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const icon = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const BACK = icon('<path d="m15 5-7 7 7 7"/>');
const TABS = [
  ['home', 'Home', '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>'],
  ['games', 'Games', '<path d="M4.5 19.500C3 12 7 4.500 19.500 4.500 21 17 12 21 4.500 19.500zM9 15l6-6M10.500 10.500l3 3"/>'],
  ['record', 'Record', '<path d="M5 20v-7M12 20V4M19 20v-11"/>'],
  ['stadiums', 'Stadiums', '<path d="M12 21s7-6.300 7-11.500a7 7 0 0 0-14 0C5 14.700 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>'],
  ['offseason', 'Offseason', '<path d="M4 6h16v14H4zM4 10.500h16M8.500 3.500v4M15.500 3.500v4"/>'],
];
// The league announced this date in 2026. Otis can change it in the app.
const KNOWN_DATES = { 2027: { draft: '2027-04-29' } };
const KEY_DATES = [['draft', 'Draft night', 'Usually late April'], ['schedule', 'Schedule release', 'Usually mid-May'], ['camp', 'Training camp', 'Usually late July'], ['week1', 'Week 1', 'Usually early September']];

let data = null, loadedAt = 0, loadError = false;
let moveDir = 'out', backDay = null, backup = null;
const st = () => S.state;

const siteOf = g => data.stadiums[g.site] || { name: 'Stadium not listed', city: '' };
function allGames() {
  const mine = Object.entries(st().manual).map(([id, g]) => ({ id, season: L.seasonOfDate(g.date), type: 'OLD', week: 0, kickoff: null, neutral: false, ot: false, ...g }));
  return [...data.games, ...mine].sort((a, b) => a.date.localeCompare(b.date));
}
const gameById = id => allGames().find(g => g.id === id);
const logged = () => allGames().filter(g => st().logs[g.id]);
const dates = year => ({ ...KNOWN_DATES[year], ...st().dates[year] });
function save() { if (!S.save()) toast('Your phone is out of room, so that change was not saved.'); }
let toastTimer, toastAt = 0;
function toast(t) { const e = $('#toast'); toastAt = Date.now(); e.textContent = t; e.className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { e.className = ''; }, 4000); }
function openSheet(html) { sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); }
const closeSheet = () => sheet.close();

const back = (to, text) => `<a class="back" href="#${to}">${BACK}${text}</a>`;
const options = (list, now) => list.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(now) ? ' selected' : ''}>${esc(t)}</option>`).join('');
const chip = (act, v, on, text = v) => `<button data-act="${act}" data-v="${esc(v)}" aria-pressed="${on}">${esc(text)}</button>`;
const yearPick = (act, years, now) => `<select class="in year" data-change="${act}" aria-label="Choose a year">${options(years.map(y => [y, y]), now)}</select>`;
const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => b - i);

function gameRow(g, extra) {
  const r = L.result(g), log = st().logs[g.id], now = new Date();
  const when = g.type === 'OLD' ? L.fullDate(g.date) : `${L.round(g)}, ${L.shortDate(g.date)}${!r && g.kickoff ? `, ${L.timeOf(g.kickoff)}` : ''}`;
  const to = r ? log ? ['aqua', 'Logged'] : ['hot', 'Add my part'] : L.startOf(g) < now ? ['mut', 'Score coming'] : g === L.nextGame(data.games) ? ['hot', 'Next up'] : ['mut', ''];
  return `<a class="card game" href="#game/${g.id}"${extra ? ` data-act="${extra}" data-v="${g.id}"` : ''}><span class="r ${r || 'none'}">${r}</span><span><b>${esc(L.versus(g))}</b><span class="mut">${when}</span></span><span class="end"><span class="n">${L.score(g)}</span><span class="do ${to[0]}">${to[1]}</span></span></a>`;
}

/* ---------- Home ---------- */
const clock = c => `<div class="clock" id="clock">${[[c.days, 'day'], [c.hours, 'hour'], [c.min, 'minute']].map(([n, t]) => `<div><div class="n">${n}</div><div class="mut">${n === 1 ? t : t + 's'}</div></div>`).join('')}</div>`;
function kickoffCard() {
  const g = L.nextGame(data.games);
  if (g) {
    const c = L.parts(L.startOf(g)), site = siteOf(g);
    const when = `${L.longDate(g.date)}${g.kickoff ? `, ${L.timeOf(g.kickoff)} Phoenix time` : ''}`;
    return `<section class="card kick"><div class="mut">${c.over ? 'Game time' : 'Next kickoff'}</div><div class="n">${esc(L.matchup(g))}</div>${c.over ? '<p>The final score fills in here a few hours after the game.</p>' : g.kickoff ? clock(c) : `<div class="clock"><div><div class="n">${L.daysUntil(g.date)}</div><div class="mut">days</div></div></div>`}<div>${when}</div><div class="mut">${esc(site.name)}</div>${L.timeMayChange(g) ? '<div class="mut">The league can still change this time.</div>' : ''}</section>`;
  }
  const next = keyDates().filter(d => d.left != null && d.left >= 0).sort((a, b) => a.left - b.left)[0];
  return `<a class="card kick" href="#offseason"><div class="mut">Offseason countdown</div>${next ? `<div class="n">${next.name}</div><div class="clock"><div><div class="n">${next.left}</div><div class="mut">${next.left === 1 ? 'day' : 'days'}</div></div></div><div>${L.longDate(next.date)}</div>` : '<div class="n">Set your dates</div><div>Tap to add the schedule release and training camp.</div>'}</a>`;
}
// A win makes a better memory than a loss.
const todayInPast = () => { const past = L.onThisDay(allGames(), L.today().slice(5), L.today()); return past.find(g => L.result(g) === 'W') || past[0]; };
function homeView() {
  const last = L.lastGame(data.games), log = st().logs[last.id], year = last.season;
  const reg = L.regular(data.games.filter(g => g.season === year)), day = todayInPast();
  const due = Object.keys(st().logs).length >= 3 && (!st().lastBackup || L.daysUntil(st().lastBackup) < -30);
  return `<h1>Fin Log</h1>${kickoffCard()}
  <a class="card split" href="#game/${last.id}"><span><span class="mut">Last game</span><br><b>${esc(L.outcome(last))}</b></span><span class="n big">${L.score(last)}</span></a>
  <a class="btn ${log ? 'line' : 'main'}" href="#game/${last.id}">${log ? 'See my part of this game' : 'Log this game'}</a>
  ${due ? '<a class="card split" href="#backup"><span><b class="hot">Time to back up your journal</b><br><span class="mut">It takes a few seconds</span></span></a>' : ''}
  <a class="card split" href="#season/${year}"><span>${year} season</span><span class="n big">${L.recordText(L.tally(reg))}</span></a>
  ${day ? `<a class="card" href="#back"><span class="mut">On this day, ${L.fullDate(day.date)}</span><br><b>${esc(L.outcome(day))}, ${L.score(day)}</b></a>` : ''}
  <a class="btn" href="#backup">Backup and help</a>`;
}

/* ---------- Games ---------- */
const latest = () => Math.max(...data.games.map(g => g.season));
const seasonYears = () => [...new Set([...range(1999, latest()), ...logged().map(g => g.season)])].sort((a, b) => b - a);
function gamesView(y) {
  const year = +y || latest(), games = allGames().filter(g => g.season === year), ahead = games.filter(g => !L.played(g)), done = games.filter(L.played).reverse();
  return `<div class="top"><h1>Games</h1>${yearPick('games-year', seasonYears(), year)}</div><a class="btn line" href="#seasons">All my seasons</a>
  ${done.length && ahead.length ? `<h2>Played</h2>` : ''}${done.map(g => gameRow(g)).join('')}${ahead.length ? `<h2>Coming up</h2>${ahead.map(g => gameRow(g)).join('')}` : ''}`;
}

/* ---------- One game ---------- */
function gameView(id) {
  const g = gameById(id);
  if (!g) return missing('That game is not here any more.', 'games', 'Games');
  const log = st().logs[id] || S.newLog(), site = siteOf(g), done = L.played(g);
  const people = [...new Set([...st().people, ...log.who])], gear = [...new Set([...st().gear, ...log.wore])];
  const field = (k, label, hint, rows = 2) => `<label for="f-${k}">${label}</label><textarea class="in" id="f-${k}" rows="${rows}" data-log="${k}" placeholder="${hint}">${esc(log[k])}</textarea>`;
  const place = { bar: ['Which bar?', 'Name of the bar'], other: ['Where?', 'A friend’s house, the airport'] }[log.where];
  return `${back(`games/${g.season}`, `${g.season} games`)}<h1>${esc(L.matchup(g))}</h1>
  <section class="card split"><span>${g.type === 'OLD' ? '' : `${L.round(g)}, `}${L.fullDate(g.date)}${g.kickoff ? `<br>${L.timeOf(g.kickoff)} Phoenix time` : ''}<br><span class="mut">${esc(site.name)}${site.city ? `, ${esc(site.city)}` : ''}</span></span>${done ? `<span style="text-align:right"><span class="n huge">${L.score(g)}</span><br><span class="mut">${{ W: 'Win', L: 'Loss', T: 'Tie' }[L.result(g)]}${g.ot ? ' in overtime' : ''}</span></span>` : ''}</section>
  ${done ? '' : '<p class="mut">You can fill this in now or after the game.</p>'}
  <div class="lab">Where I watched</div><div class="chips">${Object.entries(L.WHERE).map(([k, t]) => chip('where', k, log.where === k, t)).join('')}</div>
  ${place ? `<label for="f-place">${place[0]}</label><input class="in" id="f-place" data-log="place" value="${esc(log.place)}" placeholder="${place[1]}" autocomplete="off">` : ''}
  ${log.where === 'stadium' ? `<label for="f-seat">My seats</label><input class="in" id="f-seat" data-log="seat" value="${esc(log.seat)}" placeholder="Section, row, seat" autocomplete="off">` : ''}
  <div class="lab">Who I watched with</div><div class="chips">${people.map(p => chip('who', p, log.who.includes(p))).join('')}<button class="plus" data-act="add-opt" data-v="people">+ Add</button></div>
  <div class="lab">What I wore</div><div class="chips">${gear.map(p => chip('wore', p, log.wore.includes(p))).join('')}<button class="plus" data-act="add-opt" data-v="gear">+ Add</button></div>
  <div class="lab">My mood</div><div class="chips">${S.MOODS.map(m => chip('mood', m, log.mood === m)).join('')}</div>
  ${field('food', 'What I ate and drank', 'Wings, iced tea')}${field('doing', 'What I was doing that day', 'Tap to write', 3)}${field('play', 'The play I’ll remember', 'Tap to write', 3)}
  <div class="lab">Photo</div>${log.photo ? `<img class="shot" data-photo="${g.id}" alt="My photo from this game">` : ''}
  <input class="vis" type="file" accept="image/*" id="pick" data-change="photo" aria-label="Choose a photo" tabindex="-1"><button class="btn line" data-act="photo">${log.photo ? 'Change photo' : 'Add a photo'}</button>${log.photo ? '<button class="btn bad" data-act="photo-off">Remove photo</button>' : ''}
  <button class="btn main" data-act="done">Save</button>
  ${g.type === 'OLD' ? `<a class="btn" href="#older/${g.id}">Change the date, team or score</a>` : ''}
  ${st().logs[id] ? `<button class="btn bad" data-act="erase">${g.type === 'OLD' ? 'Delete this game' : 'Erase my part of this game'}</button>` : ''}`;
}
const gameId = () => route()[1];
function edit(change) {
  const id = gameId(), log = st().logs[id] ||= S.newLog();
  change(log);
  if (S.isEmpty(log) && !st().manual[id]) delete st().logs[id];
  save();
}
const flip = (list, v) => list.includes(v) ? list.filter(x => x !== v) : [...list, v];
function flipWho(log, v) {
  const next = flip(log.who, v);
  log.who = v === 'Just me' ? next.filter(x => x === v) : next.filter(x => x !== 'Just me');
}
function optionSheet(kind) {
  const people = kind === 'people';
  openSheet(`<h2>${people ? 'Add a person or group' : 'Add something you wear'}</h2><input class="in" id="opt" maxlength="60" placeholder="${people ? 'Name' : 'Throwback jersey, socks'}" aria-label="Name" autocomplete="off">
  <button class="btn main" data-act="opt-save" data-v="${kind}">Add</button><button class="btn" data-act="close">Cancel</button>
  <h2 style="margin-top:24px">My list</h2><p class="mut">Removing one from this list doesn’t change games you already logged.</p>${st()[kind].map(o => `<div class="opt"><span>${esc(o)}</span><button data-act="opt-drop" data-v="${kind}" data-name="${esc(o)}">Remove</button></div>`).join('')}`);
}
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .82);
  } finally { URL.revokeObjectURL(url); }
}
async function addPhoto(file) {
  const id = gameId();
  try { await S.putPhoto(id, await shrink(file)); } catch { toast('That photo could not be saved. Try a different one.'); return; }
  (st().logs[id] ||= S.newLog()).photo = true;
  save(); render(); toast('Photo saved.');
}
function fillPhotos() {
  for (const img of document.querySelectorAll('[data-photo]')) S.getPhoto(img.dataset.photo).then(p => { if (p) img.src = p; else img.remove(); }, () => img.remove());
}

/* ---------- Watch record ---------- */
const recRow = x => `<div class="rec"><div class="split"><span>${esc(x.name)}</span><span class="n">${L.recordText(x)}</span></div><span class="bar"><i style="width:${Math.round(x.pct * 100)}%"></i></span></div>`;
function recordView() {
  const r = L.watchRecord(allGames(), st().logs);
  if (!r.all.n) return `<h1>My watch record</h1><p>Log a finished game and pick where you watched. Your win-loss record starts here.</p><a class="btn main" href="#games">Pick a game</a>`;
  const luck = (t, x) => `<div class="card split"><span><span class="hot">${t}</span><br><b>${x ? esc(x.name) : 'No winner yet'}</b></span>${x ? `<span class="n big">${L.recordText(x)}</span>` : ''}</div>`;
  const block = (t, list) => list.length ? `<section class="card"><h2>${t}</h2>${list.map(recRow).join('')}</section>` : '';
  return `<h1>My watch record</h1><section class="card"><span class="mut">Dolphins when I watch</span><div class="n huge">${L.recordText(r.all)}</div></section>
  ${luck('Lucky spot', r.lucky.place)}${luck('Lucky gear', r.lucky.wore)}${luck('Lucky company', r.lucky.who)}<p class="mut">It takes at least two games and a win to be lucky.</p>
  ${block('Where I watched', r.where)}${block('By name', r.places)}${block('Who I watched with', r.who)}${block('What I wore', r.wore)}`;
}

/* ---------- Stadiums ---------- */
function stadiumsView() {
  const been = allGames().filter(g => st().logs[g.id]?.where === 'stadium' && (L.played(g) || L.startOf(g) < new Date())), sites = new Map();
  for (const g of been) sites.set(g.site, [...(sites.get(g.site) || []), g]);
  const list = [...sites].map(([id, games]) => ({ id, games, ...(data.stadiums[id] || { name: 'Stadium not listed', city: '' }) })).sort((a, b) => b.games.length - a.games.length || a.name.localeCompare(b.name));
  const far = list.filter(s => s.x == null && s.city);
  return `<h1>Stadiums</h1><section class="card" style="padding:12px 8px"><svg class="map" viewBox="0 0 975 610" role="img" aria-label="Map of the United States with ${plural(list.filter(s => s.x != null).length, 'stadium')} marked"><path class="land" d="${LAND}"/><path class="lines" d="${LINES}"/>${list.filter(s => s.x != null).map(s => `<circle cx="${s.x}" cy="${s.y}" r="19"/>`).join('')}</svg>${far.length ? `<div style="padding:6px 8px 2px"><b class="hot">Beyond this map:</b> ${far.map(s => esc(s.city)).join('; ')}</div>` : ''}</section>
  ${been.length ? `<p class="mut">${plural(list.length, 'stadium')}, ${plural(been.length, 'game')}, ${L.recordText(L.tally(been))} with me there</p>` : '<p>When you mark a game “The stadium”, it goes on this map. Add the ones you’ve already been to.</p>'}
  <a class="btn main" href="#older">Add an older game</a>
  ${list.map(s => `<section class="card"><div class="split"><span><b>${esc(s.name)}</b><br><span class="mut">${esc(s.city)}</span></span><span class="n big">${L.recordText(L.tally(s.games))}</span></div>${s.games.map(g => `<a class="split more" style="display:flex" href="#game/${g.id}"><span>${L.fullDate(g.date)}, ${esc(g.opp)}${st().logs[g.id].seat ? `<br><span class="mut">${esc(st().logs[g.id].seat)}</span>` : ''}</span><span class="n">${L.score(g)}</span></a>`).join('')}</section>`).join('')}`;
}
let olderYear = null;
function olderView(id) {
  const old = id && st().manual[id];
  if (!id) {
    const years = range(1999, latest());
    return `${back('stadiums', 'Stadiums')}<h1>Add an older game</h1><label for="oy">1. Pick the season</label><select class="in" id="oy" data-change="older-year">${options([['', 'Choose a season'], ...years.map(y => [y, y])], olderYear || '')}</select>
    ${olderYear ? `<div class="lab">2. Tap the game you went to</div>${data.games.filter(g => g.season === olderYear && L.played(g)).map(g => gameRow(g, 'was-there')).join('')}` : ''}
    <h2>Was it before 1999?</h2><p class="mut">The free schedule starts in 1999. You can type in anything earlier.</p><a class="btn line" href="#older/new">Type in a game</a>`;
  }
  const g = old || { date: '', opp: '', home: true, us: '', them: '', site: 'ORB' };
  const teams = [...new Set([...data.games.map(x => x.opp), 'Oilers', 'Browns', 'Raiders', 'Rams', 'Cardinals'])].sort();
  const sites = Object.entries(data.stadiums).filter(([, s]) => s.name).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([k, s]) => [k, `${s.name}, ${s.city}`]);
  return `${back(old ? `game/${id}` : 'older', 'Back')}<h1>${old ? 'Change this game' : 'Type in a game'}</h1>
  <label for="m-date">Date</label><input class="in" type="date" id="m-date" max="${L.today()}" value="${g.date}">
  <label for="m-opp">Who they played</label><select class="in" id="m-opp">${options([['', 'Choose a team'], ...teams.map(t => [t, t])], g.opp)}</select>
  <div class="lab">Where they played</div><div class="chips">${chip('m-home', 'home', g.home, 'Dolphins at home')}${chip('m-home', 'away', !g.home, 'Away')}</div>
  <label for="m-site">Stadium</label><select class="in" id="m-site">${options([...sites, ['', 'Not on this list']], g.site)}</select>
  <div class="two"><div><label for="m-us">Dolphins score</label><input class="in" id="m-us" inputmode="numeric" pattern="[0-9]*" maxlength="3" value="${g.us}"></div><div><label for="m-them">Their score</label><input class="in" id="m-them" inputmode="numeric" pattern="[0-9]*" maxlength="3" value="${g.them}"></div></div>
  <button class="btn main" style="margin-top:22px" data-act="m-save">Save this game</button>`;
}
function saveManual() {
  const num = s => /^\d{1,3}$/.test($(s).value.trim()) ? +$(s).value : null, date = $('#m-date').value, opp = $('#m-opp').value, us = num('#m-us'), them = num('#m-them');
  const need = !date ? 'Pick the date first.' : date > L.today() ? 'That date hasn’t happened yet.' : !opp ? 'Choose who they played.' : us == null || them == null ? 'Type both scores as numbers.' : us > 150 || them > 150 ? 'Check the scores. One looks too high.' : '';
  if (need) return toast(need);
  const known = data.games.find(g => g.date === date);
  let id = gameId();
  if (known) { toast('That game is already in the schedule, so I opened it for you.'); if (st().manual[id]) { location.hash = `game/${known.id}`; return; } return wasThere(known.id); }
  if (id === 'new') id = `my-${Date.now()}`;
  st().manual[id] = { date, opp, home: $('[data-act="m-home"][data-v="home"]').getAttribute('aria-pressed') === 'true', us, them, site: $('#m-site').value };
  st().logs[id] ||= { ...S.newLog(), where: 'stadium' };
  save(); location.hash = `game/${id}`;
}
function wasThere(id) {
  (st().logs[id] ||= S.newLog()).where = 'stadium';
  st().logs[id].place = '';
  save(); location.hash = `game/${id}`;
}

/* ---------- Seasons ---------- */
const picksFor = y => L.bestAndWorst(allGames().filter(g => g.season === y), st().logs, st().best[y]);
const seasonLine = (cls, label, g) => `<span class="${cls}">${label}:</span> ${g ? `${esc(L.outcome(g))}, ${L.score(g)}` : 'Nothing yet'}`;
function seasonRecord(y) { return L.recordText(L.tally(L.regular(data.games.filter(g => g.season === y)))); }
function seasonsView() {
  const years = [...new Set(logged().map(g => g.season))].sort((a, b) => b - a);
  return `${back('games', 'Games')}<h1>All my seasons</h1>${years.length ? '' : '<p>Seasons show up here once you log a game from them.</p>'}
  ${years.map(y => { const b = picksFor(y), n = logged().filter(g => g.season === y).length; return `<a class="card" href="#season/${y}"><span class="split"><span class="n big">${y}</span><span class="n big">${y >= 1999 ? seasonRecord(y) : ''}</span></span><span class="mut">${plural(n, 'game')} logged</span><br>${seasonLine('aqua', 'Best', b.best)}<br>${seasonLine('hot', 'Worst', b.worst)}</a>`; }).join('')}
  <label for="py">Add a past season</label><select class="in" id="py" data-change="games-year">${options([['', 'Choose a season'], ...range(1999, latest()).map(y => [y, y])], '')}</select>`;
}
function seasonView(y) {
  const year = +y, mine = logged().filter(g => g.season === year), logs = mine.map(g => st().logs[g.id]), b = picksFor(year), p = st().predictions[year];
  const pics = mine.filter(g => st().logs[g.id].photo), playoffs = data.games.filter(g => g.season === year && g.type !== 'REG' && L.played(g)), w = L.watchRecord(mine, st().logs);
  const fact = (t, v) => v ? `<div class="rec split"><span class="mut">${t}</span><b style="text-align:right">${esc(v)}</b></div>` : '';
  const pick = (cls, k, t, g) => `<button class="card split" data-act="best" data-v="${k}" data-year="${year}"${mine.some(L.played) ? '' : ' disabled'}><span><span class="${cls}">${t}</span><br><b>${g ? `${esc(L.outcome(g))}, ${L.score(g)}` : 'Nothing yet'}</b></span>${mine.some(L.played) ? '<span class="aqua">Change</span>' : ''}</button>`;
  return `${back('seasons', 'All my seasons')}<h1>${year} season recap</h1>
  <section class="card">${year >= 1999 ? `<span class="mut">Dolphins record</span><div class="n huge">${seasonRecord(year)}</div>${playoffs.length ? `<div>Playoffs: ${L.recordText(L.tally(playoffs))}</div>` : ''}` : ''}<div>${mine.length ? `${plural(mine.length, 'game')} logged${w.all.n ? `, ${L.recordText(w.all)} when I watched` : ''}` : 'No games logged yet'}</div>${p ? `<div>My prediction: ${p.wins}-${17 - p.wins}</div>` : ''}</section>
  ${mine.length ? `${pick('aqua', 'best', 'My best game', b.best)}${pick('hot', 'worst', 'My worst game', b.worst)}
  <section class="card"><h2>My season</h2>${fact('Watched most', L.WHERE[L.commonest(logs.map(l => [l.where]))])}${fact('Most often with', L.commonest(logs.map(l => l.who)))}${fact('Wore most', L.commonest(logs.map(l => l.wore)))}${fact('Usual mood', L.commonest(logs.map(l => [l.mood])))}${fact('Games in person', String(logs.filter(l => l.where === 'stadium').length || ''))}</section>` : ''}
  ${pics.length ? `<div class="strip">${pics.map(g => `<a href="#game/${g.id}"><img data-photo="${g.id}" alt="My photo, ${esc(L.matchup(g))}"></a>`).join('')}</div>` : ''}
  ${mine.filter(g => st().logs[g.id].play).map(g => `<a class="card" href="#game/${g.id}"><span class="mut">Play I’ll remember, ${esc(L.versus(g))}</span><br>${esc(st().logs[g.id].play)}</a>`).join('')}
  <a class="btn line" href="#games/${year}">See all ${year} games</a>`;
}
function bestSheet(kind, year) {
  const games = logged().filter(g => g.season === year && L.played(g));
  openSheet(`<h2>Pick my ${kind} game</h2>${games.map(g => `<button class="card split" data-act="best-set" data-v="${g.id}" data-kind="${kind}" data-year="${year}"><span>${esc(L.outcome(g))}</span><span class="n big">${L.score(g)}</span></button>`).join('')}<button class="btn" data-act="close">Cancel</button>`);
}

/* ---------- Offseason ---------- */
const nextYear = () => L.nextSeason(data.games);
function keyDates() {
  const year = nextYear(), d = dates(year), first = L.regular(data.games).find(g => g.season === year);
  return KEY_DATES.map(([k, name, usual]) => {
    const auto = first && k === 'week1' ? first.date : null, date = auto || d[k] || null;
    return { k, name, usual, date, auto: !!auto, out: k === 'schedule' && !!first, left: date ? L.daysUntil(date) : null };
  });
}
function offseasonView() {
  const year = nextYear(), day = todayInPast();
  const right = d => d.out ? '<span class="aqua">It’s out</span>' : d.left == null ? '<span class="aqua">Set date</span>' : d.left < 0 ? '<span class="mut">Done</span>' : `<span style="text-align:right"><span class="n big hot">${d.left}</span><br><span class="mut">${d.left === 1 ? 'day' : 'days'}</span></span>`;
  return `<h1>Offseason</h1><a class="btn line" href="#draft">Draft night</a><a class="btn line" href="#moves">Came and went</a><a class="btn line" href="#predict">My ${year} prediction</a>
  <h2>Countdowns to ${year}</h2>${keyDates().map(d => { const inner = `<span><b>${d.name}</b><br><span class="mut">${d.date ? L.longDate(d.date) : d.usual}</span></span>${right(d)}`; return d.auto || d.out ? `<div class="card split">${inner}</div>` : `<button class="card split" data-act="date" data-v="${d.k}">${inner}</button>`; }).join('')}
  <h2>Looking back</h2><a class="card" href="#back"><span class="hot">On this day</span><br><b>${day ? `${esc(L.outcome(day))}, ${L.score(day)} in ${day.date.slice(0, 4)}` : 'Find games from past years'}</b></a>
  <a class="card" href="#season/${latest()}"><span class="aqua">${latest()} season recap</span><br><b>Dolphins ${seasonRecord(latest())}</b></a>`;
}
function dateSheet(k) {
  const d = keyDates().find(x => x.k === k);
  openSheet(`<h2>${d.name}</h2><p>${d.usual}. Pick the day once it’s announced.</p><input class="in" type="date" id="kd" value="${d.date || ''}" aria-label="Date"><button class="btn main" data-act="date-save" data-v="${k}">Save date</button>${st().dates[nextYear()]?.[k] ? `<button class="btn bad" data-act="date-off" data-v="${k}">Clear my date</button>` : ''}<button class="btn" data-act="close">Cancel</button>`);
}

let draftYear = null;
const realPicks = y => data.draft[y] || [];
// Picks lock at 5 PM Phoenix time on draft night, or as soon as the real picks are in.
const draftStarted = y => realPicks(y).length > 0 || (dates(y).draft && new Date() >= new Date(`${dates(y).draft}T17:00:00-07:00`));
function draftView() {
  const next = nextYear(), y = draftYear ??= next, mine = st().draft[y] || [], started = draftStarted(y), { rows, right, called } = L.draftRows(mine, realPicks(y)), night = dates(y).draft, onTime = mine.filter(p => !p.late).length;
  const years = [...new Set([next, ...Object.keys(data.draft).map(Number), ...Object.keys(st().draft).map(Number)])].sort((a, b) => b - a);
  const my = p => { const t = `<b class="hot">${esc(p.name)}</b><small>${[p.pos, p.grade && `My grade: ${p.grade}`, p.late && 'Added after the draft'].filter(Boolean).map(esc).join('<br>')}</small>${!p.late && called(p) ? '<small class="aqua">I called it!</small>' : ''}`; return started && !p.late ? `<div>${t}</div>` : `<button data-act="pick" data-v="${p.id}">${t}</button>`; };
  return `${back('offseason', 'Offseason')}<div class="top"><h1>Draft night</h1>${yearPick('draft-year', years, y)}</div>
  ${started ? '' : `<p>${night ? `The ${y} draft starts ${L.longDate(night)}. ` : ''}Add your picks and grades before then. They lock when the draft starts.</p>`}
  ${started && onTime && realPicks(y).length ? `<p>I called ${right} out of ${onTime}.</p>` : ''}
  ${started && !realPicks(y).length ? '<p>My picks are locked. The real picks fill in here after the draft.</p>' : ''}
  ${rows.length ? `<div class="pair mut" style="padding:0 16px 8px"><span>My picks</span><span>Who they took</span></div>` : ''}
  ${rows.map(r => `<section class="card"><div class="mut">Round ${r.round}${r.real ? `, pick ${r.real.pick}` : ''}</div><div class="pair">${r.mine ? my(r.mine) : '<span class="mut">No pick from me</span>'}${r.real ? `<div><b class="aqua">${esc(r.real.name)}</b><small>${esc([r.real.pos, r.real.college].filter(Boolean).join(', '))}</small></div>` : '<span class="mut">To come</span>'}</div></section>`).join('')}
  <button class="btn main" data-act="pick" data-v="new">${started ? 'Add a pick from memory' : 'Add a pick'}</button>`;
}
function pickSheet(id) {
  const p = (st().draft[draftYear] || []).find(x => String(x.id) === id) || { round: 1, name: '', pos: '', grade: '' };
  openSheet(`<h2>${id === 'new' ? 'Add a pick' : 'Change my pick'}</h2><label for="p-round">Round</label><select class="in" id="p-round">${options([1, 2, 3, 4, 5, 6, 7].map(n => [n, `Round ${n}`]), p.round)}</select>
  <label for="p-name">Player I’d take</label><input class="in" id="p-name" maxlength="60" value="${esc(p.name)}" autocomplete="off"><div class="two"><div><label for="p-pos">Position</label><input class="in" id="p-pos" maxlength="12" value="${esc(p.pos)}" placeholder="QB" autocomplete="off"></div><div><label for="p-grade">My grade</label><select class="in" id="p-grade">${options([['', 'None'], ...S.GRADES.map(g => [g, g])], p.grade)}</select></div></div>
  <button class="btn main" data-act="pick-save" data-v="${id}">Save pick</button>${id === 'new' ? '' : `<button class="btn bad" data-act="pick-drop" data-v="${id}">Delete this pick</button>`}<button class="btn" data-act="close">Cancel</button>`);
}

let moveYear = null;
function movesView() {
  const now = +L.today().slice(0, 4), years = [...new Set([now, ...Object.keys(data.moves).map(Number), ...st().movesAdded.map(m => m.year)])].sort((a, b) => b - a), y = moveYear ??= now;
  const listed = (data.moves[y] || []).filter(m => m.dir === moveDir), added = st().movesAdded.filter(m => m.year === y && m.dir === moveDir), have = new Set([...listed, ...added].map(m => L.moveKey(y, m)));
  // The source can drop a player later. Notes about them stay.
  const kept = Object.entries(st().moveNotes).filter(([k]) => k.startsWith(`${y}|${moveDir}|`) && !have.has(k)).map(([, v]) => ({ name: v.name, how: v.how, dir: moveDir }));
  const card = m => { const k = L.moveKey(y, m); return `<section class="card"><b>${esc(m.name)}</b>${m.pos ? ` <span class="mut">${esc(m.pos)}</span>` : ''}<br><span class="mut">${esc(m.how)}${m.date ? `, ${L.shortDate(m.date)}` : ''}</span><textarea class="in" style="margin-top:10px" rows="1" data-note="${esc(k)}" data-name="${esc(m.name)}" data-how="${esc(m.how)}" placeholder="My note" aria-label="My note on ${esc(m.name)}">${esc(st().moveNotes[k]?.note)}</textarea>${m.id ? `<button class="more" style="color:#ffa58f" data-act="move-drop" data-v="${m.id}">Remove</button>` : ''}</section>`; };
  const all = [...added, ...kept, ...listed];
  return `${back('offseason', 'Offseason')}<div class="top"><h1>Came and went</h1>${yearPick('move-year', years, y)}</div><div class="chips" style="margin-bottom:14px">${chip('dir', 'out', moveDir === 'out', 'Went')}${chip('dir', 'in', moveDir === 'in', 'Came')}</div>
  <button class="btn main" data-act="move-add">Add a player</button>${all.length ? `<p class="mut">${plural(all.length, 'player')}. Trades come first. The rest come from comparing this roster with the year before. Draft picks are under Draft night.</p>` : `<p>Nobody yet for ${y}. Trades and roster changes fill in here by themselves.</p>`}${all.map(card).join('')}`;
}
function moveSheet() {
  openSheet(`<h2>Add a player who ${moveDir === 'in' ? 'came' : 'went'}</h2><label for="v-name">Player</label><input class="in" id="v-name" maxlength="60" autocomplete="off"><label for="v-how">What happened</label><input class="in" id="v-how" maxlength="100" placeholder="${moveDir === 'in' ? 'Signed as a free agent' : 'Signed with the Jets'}" autocomplete="off"><button class="btn main" data-act="move-save">Save</button><button class="btn" data-act="close">Cancel</button>`);
}

function predictView() {
  const y = nextYear(), p = st().predictions[y] || { wins: 9, locked: false };
  const past = Object.keys(st().predictions).map(Number).filter(n => n < y).sort((a, b) => b - a);
  const check = n => { const t = L.tally(L.regular(data.games.filter(g => g.season === n))), over = L.regular(data.games.filter(g => g.season === n)).every(L.played), off = t.w - st().predictions[n].wins; return `<section class="card split"><span><b>${n}</b><br>I said ${st().predictions[n].wins}-${17 - st().predictions[n].wins}<br><span class="mut">${!over ? 'Season still going' : off === 0 ? 'Right on the number!' : `${plural(Math.abs(off), 'win')} ${off > 0 ? 'better' : 'worse'} than I said`}</span></span><span style="text-align:right"><span class="mut">${over ? 'Real' : 'Real, so far'}</span><br><span class="n big">${L.recordText(t)}</span></span></section>`; };
  return `${back('offseason', 'Offseason')}<h1>My ${y} prediction</h1><section class="card"><div class="wins"><div><div class="mut">Wins</div><div class="n aqua">${p.wins}</div></div><div><div class="mut">Losses</div><div class="n hot">${17 - p.wins}</div></div></div>${p.locked ? '' : `<div class="two"><button class="btn line" style="margin:0" data-act="wins" data-v="-1"${p.wins === 0 ? ' disabled' : ''}>Fewer wins</button><button class="btn line" style="margin:0" data-act="wins" data-v="1"${p.wins === 17 ? ' disabled' : ''}>More wins</button></div>`}</section>
  ${p.locked ? '<p>Locked in. You can still change it until Week 1 kicks off.</p><button class="btn" data-act="lock" data-v="">Change it</button>' : '<button class="btn main" data-act="lock" data-v="1">Lock it in</button>'}
  <h2>How I did before</h2>${past.length ? past.map(check).join('') : `<p class="mut">After the ${y} season starts, the real record shows up here next to your guess.</p>`}`;
}

function backView() {
  const d = backDay ??= L.today().slice(5), games = L.onThisDay(allGames(), d, L.today()), title = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`2024-${d}T12:00:00Z`));
  return `${back('offseason', 'Offseason')}<h1>${d === L.today().slice(5) ? 'On this day, ' : ''}${title}</h1><div class="two"><button class="btn line" data-act="day" data-v="-1">Earlier day</button><button class="btn line" data-act="day" data-v="1">Later day</button></div>
  ${games.length ? games.map(g => { const l = st().logs[g.id]; return `<a class="card" href="#game/${g.id}"><span class="split"><span><span class="mut">${g.date.slice(0, 4)}</span><br><b>${esc(L.outcome(g))}</b></span><span class="n big">${L.score(g)}</span></span>${l ? `<span class="aqua">${esc([L.WHERE[l.where], l.mood].filter(Boolean).join(', ') || 'Logged')}</span>${l.play ? `<br>${esc(l.play)}` : ''}` : ''}${l?.photo ? `<img class="shot" data-photo="${g.id}" alt="My photo from this game" style="margin-bottom:0">` : ''}</a>`; }).join('') : '<p>The Dolphins haven’t played on this day since 1999. Tap Earlier or Later to jump to a day they did.</p>'}
  <h2>Season recaps</h2><a class="btn" href="#seasons">All my seasons</a>`;
}

/* ---------- Backup ---------- */
function backupView() {
  const n = Object.keys(st().logs).length;
  return `${back('home', 'Home')}<h1>Backup and help</h1><section class="card"><h2>Save a copy</h2><p>Your journal lives only on this phone. Save a copy now and then, so you can’t lose it.</p><p class="mut">${plural(n, 'game')} logged. ${st().lastBackup ? `Last copy: ${L.fullDate(st().lastBackup)}.` : 'No copy saved yet.'}</p><button class="btn main" style="margin:0" data-act="backup"${backup ? '' : ' disabled'}>${backup ? 'Back up my journal' : 'Getting it ready'}</button><p class="mut" style="margin:12px 0 0">When the menu opens, tap “Save to Files”.</p></section>
  <section class="card"><h2>Bring a copy back</h2><p>Pick a Fin Log backup file. It replaces what’s in the app now.</p><input class="vis" type="file" accept=".json,application/json" id="restore" data-change="restore" aria-label="Choose a backup file" tabindex="-1"><button class="btn line" style="margin:0" data-act="restore">Restore from a file</button></section>
  <section class="card"><h2>Put Fin Log on your home screen</h2><p>Do this before you log games. The home screen app keeps its own journal, separate from Safari.</p><ol><li>Open this page in Safari.</li><li>Tap the Share button, the square with an arrow pointing up. If you don’t see it, tap the three dots first.</li><li>Scroll down and tap “Add to Home Screen”.</li><li>Tap “Add”.</li></ol></section>
  <section class="card"><h2>About the scores</h2><p>Schedules, scores, draft picks, trades and rosters come from <a href="https://github.com/nflverse/nflverse-data">nflverse</a>, shared under the <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> license. Fin Log picks out the Dolphins parts and reformats them.</p><p class="mut" style="margin:0">Fin Log is a personal fan journal. It isn’t connected to the Miami Dolphins or the NFL.</p></section>`;
}
async function readyBackup() {
  backup = null;
  try { const text = await S.makeBackup(); backup = new File([text], `fin-log-backup-${L.today()}.json`, { type: 'application/json' }); } catch { toast('The backup could not be made. Close the app, open it and try again.'); return; }
  if (route()[0] === 'backup') draw();
}
async function sendBackup() {
  if (navigator.canShare?.({ files: [backup] })) {
    try { await navigator.share({ files: [backup] }); } catch (e) { if (e.name !== 'AbortError') toast('The backup did not go through. Try again.'); return; }
  } else {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(backup), download: backup.name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  }
  st().lastBackup = L.today(); save(); draw(); toast('Backup made.');
}
let pending = null;
async function readRestore(file) {
  pending = S.readBackup(await file.text().catch(() => ''));
  if (!pending) return toast('That isn’t a Fin Log backup file. Nothing was changed.');
  openSheet(`<h2>Replace this journal?</h2><p>The file has ${plural(Object.keys(pending.state.logs).length, 'logged game')}. This phone has ${Object.keys(st().logs).length}. The file will replace what’s here.</p><button class="btn main" data-act="restore-yes">Yes, replace it</button><button class="btn" data-act="close">Cancel</button>`);
}

/* ---------- Pages ---------- */
const missing = (t, to, name) => `${back(to, name)}<p>${t}</p>`;
const VIEWS = { home: homeView, games: gamesView, game: gameView, record: recordView, stadiums: stadiumsView, older: olderView, seasons: seasonsView, season: seasonView, offseason: offseasonView, draft: draftView, moves: movesView, predict: predictView, back: backView, backup: backupView };
const TAB_OF = { game: 'games', seasons: 'games', season: 'games', older: 'stadiums', draft: 'offseason', moves: 'offseason', predict: 'offseason', back: 'offseason', backup: 'home' };
function route() { const [page, arg] = location.hash.slice(1).split('/'); return [Object.hasOwn(VIEWS, page) ? page : 'home', arg]; }
function draw() {
  const [page, arg] = route();
  view.innerHTML = data ? VIEWS[page](arg) : `<h1>Fin Log</h1><p>${loadError ? 'The Dolphins schedule could not load. Check your internet connection.' : 'Loading the schedule'}</p>${loadError ? '<button class="btn main" data-act="retry">Try again</button>' : ''}`;
  $('#nav').innerHTML = TABS.map(([k, t, p]) => `<a href="#${k}"${(TAB_OF[page] || page) === k ? ' aria-current="page"' : ''}>${icon(p)}${t}</a>`).join('');
  if (data) fillPhotos();
}
const render = draw;
function go() {
  if (Date.now() - toastAt > 500) $('#toast').className = '';
  if (sheet.open) closeSheet();
  const page = route()[0];
  if (page !== 'back') backDay = null;
  if (page !== 'older') olderYear = null;
  if (page === 'backup') readyBackup();
  draw(); scrollTo(0, 0);
}
async function loadData() {
  loadError = false;
  try {
    const r = await fetch('data/dolphins.json');
    if (!r.ok) throw new Error(String(r.status));
    data = await r.json(); loadedAt = Date.now();
  } catch { loadError = !data; }
}

const ACTS = {
  close: closeSheet,
  retry: async () => { await loadData(); draw(); },
  where: v => { edit(l => { const next = l.where === v ? '' : v; if (next !== l.where) l.place = ''; l.where = next; if (next !== 'stadium') l.seat = ''; }); render(); },
  who: v => { edit(l => flipWho(l, v)); render(); },
  wore: v => { edit(l => { l.wore = flip(l.wore, v); }); render(); },
  mood: v => { edit(l => { l.mood = l.mood === v ? '' : v; }); render(); },
  'add-opt': optionSheet,
  'opt-save': kind => {
    const v = $('#opt').value.trim();
    if (!v) return toast('Type a name first.');
    const has = st()[kind].find(x => x.toLowerCase() === v.toLowerCase()) || v;
    if (!st()[kind].includes(has)) st()[kind].push(has);
    edit(l => { const k = kind === 'people' ? 'who' : 'wore'; if (l[k].includes(has)) return; if (k === 'who') flipWho(l, has); else l.wore.push(has); });
    closeSheet(); render();
  },
  'opt-drop': (kind, el) => { st()[kind] = st()[kind].filter(x => x !== el.dataset.name); save(); render(); optionSheet(kind); },
  photo: () => $('#pick').click(),
  'photo-off': async () => { const id = gameId(); await S.dropPhoto(id).catch(() => {}); edit(l => { l.photo = false; }); render(); },
  done: () => {
    const log = st().logs[gameId()], g = gameById(gameId());
    if (!log) return toast('Nothing to save yet. Tap a choice or write something first.');
    if (!S.save()) return save();
    toast(log.where || !L.played(g) ? 'Saved.' : 'Saved. Pick where you watched to count it in your record.');
    if (log.where) location.hash = g.type === 'OLD' ? 'stadiums' : `games/${g.season}`;
  },
  erase: () => { const old = !!st().manual[gameId()]; openSheet(`<h2>${old ? 'Delete this game?' : 'Erase my part?'}</h2><p>This removes everything you wrote about this game, and the photo. It can’t be undone.</p><button class="btn main" data-act="erase-yes">Yes, ${old ? 'delete' : 'erase'} it</button><button class="btn" data-act="close">Keep it</button>`); },
  'erase-yes': async () => { const id = gameId(), old = st().manual[id]; await S.dropPhoto(id).catch(() => {}); delete st().logs[id]; delete st().manual[id]; save(); closeSheet(); if (old) location.hash = 'stadiums'; else render(); toast(old ? 'Game deleted.' : 'Erased.'); },
  'was-there': wasThere,
  'm-home': (v, el) => { for (const b of view.querySelectorAll('[data-act="m-home"]')) b.setAttribute('aria-pressed', b === el); },
  'm-save': saveManual,
  best: (v, el) => bestSheet(v, +el.dataset.year),
  'best-set': (v, el) => { const y = el.dataset.year; st().best[y] = { best: '', worst: '', ...st().best[y], [el.dataset.kind]: v }; save(); closeSheet(); render(); },
  date: dateSheet,
  'date-save': k => { const v = $('#kd').value, y = nextYear(); if (!v) return toast('Pick a date first.'); (st().dates[y] ||= {})[k] = v; save(); closeSheet(); render(); },
  'date-off': k => { delete st().dates[nextYear()]?.[k]; save(); closeSheet(); render(); },
  pick: pickSheet,
  'pick-save': id => {
    const name = $('#p-name').value.trim(), late = !!draftStarted(draftYear);
    if (!name) return toast('Type the player’s name first.');
    const p = { id: id === 'new' ? Date.now() : +id, round: +$('#p-round').value, name, pos: $('#p-pos').value.trim(), grade: $('#p-grade').value, late };
    st().draft[draftYear] = [...(st().draft[draftYear] || []).filter(x => x.id !== p.id), p].sort((a, b) => a.round - b.round || a.id - b.id);
    save(); closeSheet(); render();
  },
  'pick-drop': id => { st().draft[draftYear] = st().draft[draftYear].filter(x => x.id !== +id); save(); closeSheet(); render(); },
  dir: v => { moveDir = v; render(); },
  'move-add': moveSheet,
  'move-save': () => { const name = $('#v-name').value.trim(); if (!name) return toast('Type the player’s name first.'); st().movesAdded.push({ id: Date.now(), year: moveYear, dir: moveDir, name, how: $('#v-how').value.trim() || 'Added by me' }); save(); closeSheet(); render(); },
  'move-drop': id => { const m = st().movesAdded.find(x => x.id === +id); st().movesAdded = st().movesAdded.filter(x => x !== m); delete st().moveNotes[L.moveKey(m.year, m)]; save(); render(); },
  wins: v => { const y = nextYear(), p = st().predictions[y] || { wins: 9, locked: false }; st().predictions[y] = { ...p, wins: Math.min(17, Math.max(0, p.wins + +v)) }; save(); render(); },
  lock: v => { const y = nextYear(); st().predictions[y] = { ...(st().predictions[y] || { wins: 9 }), locked: !!v }; save(); render(); if (v) toast('Locked in.'); },
  day: v => { backDay = L.gameDay(allGames().filter(g => g.date < L.today()), backDay, +v); render(); },
  backup: sendBackup,
  restore: () => $('#restore').click(),
  'restore-yes': async () => { const ok = await S.restore(pending); pending = null; closeSheet(); await readyBackup(); toast(ok ? 'Your journal is back.' : 'That did not work. Your journal here was not changed.'); },
};
const CHANGES = {
  'games-year': v => { if (v) location.hash = `games/${v}`; },
  'older-year': v => { olderYear = +v || null; render(); },
  'draft-year': v => { draftYear = +v; render(); },
  'move-year': v => { moveYear = +v; render(); },
  photo: (v, el) => { if (el.files[0]) addPhoto(el.files[0]); el.value = ''; },
  restore: (v, el) => { if (el.files[0]) readRestore(el.files[0]); el.value = ''; },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (el.tagName === 'A') e.preventDefault();
  ACTS[el.dataset.act](el.dataset.v, el);
});
document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (el) CHANGES[el.dataset.change](el.value, el); });
document.addEventListener('input', e => {
  const { log, note, name, how } = e.target.dataset, v = e.target.value;
  if (log) edit(l => { l[log] = v; });
  if (note) { if (v.trim()) st().moveNotes[note] = { name, how, note: v }; else delete st().moveNotes[note]; save(); }
});
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
sheet.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); sheet.querySelector('.btn.main')?.click(); } });
addEventListener('hashchange', go);
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || Date.now() - loadedAt < 6e5) return;
  await loadData();
  // Don't redraw a page someone may be typing on.
  if (['home', 'record', 'stadiums', 'offseason', 'games'].includes(route()[0]) && !sheet.open) draw();
});
setInterval(() => {
  const c = $('#clock'), g = data && L.nextGame(data.games);
  if (!c || !g) return;
  const p = L.parts(L.startOf(g));
  if (p.over) draw(); else c.outerHTML = clock(p);
}, 5000);

S.load();
draw();
loadData().then(go);
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
