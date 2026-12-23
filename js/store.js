// Everything Otis saves. Words live in localStorage, photos in IndexedDB, both only on this phone.
const KEY = 'finlog.v1';
export const GEAR = ['Aqua jersey', 'White jersey', 'Orange jersey', 'Lucky hat'], PEOPLE = ['Just me', 'Family', 'Friends'];
export const MOODS = ['Thrilled', 'Happy', 'Okay', 'Let down', 'Furious'], GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F'];
const blank = () => ({ version: 1, logs: {}, people: [...PEOPLE], gear: [...GEAR], manual: {}, best: {}, draft: {}, moveNotes: {}, movesAdded: [], predictions: {}, dates: {}, lastBackup: null });

const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (x, max = 4000) => typeof x === 'string' ? x.slice(0, max) : '';
const list = x => Array.isArray(x) ? [...new Set(x.filter(s => typeof s === 'string' && s.trim()).map(s => s.slice(0, 80)))] : [];
const isDate = x => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x));
const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const each = (o, keyOk, make) => { const out = {}; if (isObj(o)) for (const [k, v] of Object.entries(o)) if (keyOk.test(k) && isObj(v)) { const c = make(v); if (c) out[k] = c; } return out; };
const ID = /^[\w-]{1,60}$/, YEAR = /^\d{4}$/;

// Accepts only what the app writes, so a wrong or damaged backup can't break it.
export function clean(raw) {
  if (!isObj(raw) || raw.version !== 1 || !isObj(raw.logs)) return null;
  const out = blank();
  out.logs = each(raw.logs, ID, l => ({
    where: ['home', 'bar', 'stadium', 'other'].includes(l.where) ? l.where : '', place: str(l.place, 120), who: list(l.who), wore: list(l.wore),
    doing: str(l.doing), food: str(l.food), mood: MOODS.includes(l.mood) ? l.mood : '', play: str(l.play), seat: str(l.seat, 200), photo: l.photo === true,
  }));
  if (Array.isArray(raw.people)) out.people = list(raw.people);
  if (Array.isArray(raw.gear)) out.gear = list(raw.gear);
  out.manual = each(raw.manual, /^my-\d+$/, g => isDate(g.date) && int(g.us, 0, 150) && int(g.them, 0, 150) && str(g.opp) ? { date: g.date, opp: str(g.opp, 40), home: g.home === true, us: g.us, them: g.them, site: str(g.site, 20) } : null);
  out.best = each(raw.best, YEAR, b => ({ best: str(b.best, 60), worst: str(b.worst, 60) }));
  for (const [y, picks] of Object.entries(isObj(raw.draft) ? raw.draft : {})) if (YEAR.test(y) && Array.isArray(picks))
    out.draft[y] = picks.filter(p => isObj(p) && int(p.id, 0, 9e15) && int(p.round, 1, 7) && str(p.name)).map(p => ({ id: p.id, round: p.round, name: str(p.name, 80), pos: str(p.pos, 20), grade: GRADES.includes(p.grade) ? p.grade : '', late: p.late === true }));
  if (isObj(raw.moveNotes)) for (const [k, v] of Object.entries(raw.moveNotes)) if (/^\d{4}\|(in|out)\|/.test(k) && isObj(v) && str(v.note)) out.moveNotes[k.slice(0, 120)] = { name: str(v.name, 80), how: str(v.how, 120), note: str(v.note) };
  if (Array.isArray(raw.movesAdded)) out.movesAdded = raw.movesAdded.filter(m => isObj(m) && int(m.id, 0, 9e15) && int(m.year, 1960, 2200) && ['in', 'out'].includes(m.dir) && str(m.name)).map(m => ({ id: m.id, year: m.year, dir: m.dir, name: str(m.name, 80), how: str(m.how, 120) }));
  out.predictions = each(raw.predictions, YEAR, p => int(p.wins, 0, 17) ? { wins: p.wins, locked: p.locked === true } : null);
  out.dates = each(raw.dates, YEAR, d => Object.fromEntries(['draft', 'schedule', 'camp', 'week1'].filter(k => isDate(d[k])).map(k => [k, d[k]])));
  if (isDate(raw.lastBackup)) out.lastBackup = raw.lastBackup;
  return out;
}

export let state = blank();
export function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { return; }
  if (!raw) { state = blank(); return; }
  let good = null;
  try { good = clean(JSON.parse(raw)); } catch { /* handled below */ }
  // Keep an unreadable copy to one side rather than writing over it.
  if (!good) { try { localStorage.setItem(KEY + '.damaged', raw); } catch { /* nothing more to do */ } }
  state = good || blank();
}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}
export const newLog = () => ({ where: '', place: '', who: [], wore: [], doing: '', food: '', mood: '', play: '', seat: '', photo: false });
export const isEmpty = l => !l.where && !l.place && !l.who.length && !l.wore.length && !l.doing && !l.food && !l.mood && !l.play && !l.seat && !l.photo;

let opening = null;
const db = () => opening ||= new Promise((ok, no) => {
  const r = indexedDB.open('finlog', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('photos');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { opening = null; no(r.error); };
});
async function photos(mode, work) {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction('photos', mode), req = work(t.objectStore('photos'));
    t.oncomplete = () => ok(req?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}
export const getPhoto = id => photos('readonly', s => s.get(id));
export const putPhoto = (id, url) => photos('readwrite', s => s.put(url, id));
export const dropPhoto = id => photos('readwrite', s => s.delete(id));

export async function makeBackup() {
  const pics = {};
  for (const [id, l] of Object.entries(state.logs)) if (l.photo) { const p = await getPhoto(id); if (p) pics[id] = p; }
  return JSON.stringify({ app: 'Fin Log', ...state, photos: pics });
}
export function readBackup(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { return null; }
  const next = raw?.app === 'Fin Log' ? clean(raw) : null;
  if (!next) return null;
  const pics = {};
  if (isObj(raw.photos)) for (const [id, p] of Object.entries(raw.photos)) if (next.logs[id] && typeof p === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p)) pics[id] = p;
  for (const [id, l] of Object.entries(next.logs)) l.photo = !!pics[id];
  return { state: next, photos: pics };
}
export async function restore(b) {
  const before = state;
  state = b.state;
  if (!save()) { state = before; save(); return false; }
  try {
    // One transaction: either every photo is swapped or none is.
    await photos('readwrite', s => { s.clear(); for (const [id, p] of Object.entries(b.photos)) s.put(p, id); });
  } catch { state = before; save(); return false; }
  return true;
}
