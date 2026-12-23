import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../js/logic.js';
import { clean, readBackup, newLog } from '../js/store.js';

const data = JSON.parse(readFileSync(new URL('../data/dolphins.json', import.meta.url)));
const game = (id, us, them, o = {}) => ({ id, season: 2026, type: 'REG', week: 1, date: '2026-09-13', kickoff: '2026-09-13T20:25:00Z', opp: 'Raiders', home: false, us, them, site: 'VEG00', ...o });
const log = o => ({ ...newLog(), ...o });

test('kickoffs show in Phoenix time in both halves of the year', () => {
  const at = (id) => data.games.find(g => g.id === id).kickoff;
  assert.equal(L.timeOf(at('2026_01_MIA_LV')), '1:25 PM'); // 4:25 PM Eastern, daylight time
  assert.equal(L.timeOf(at('2026_16_LAC_MIA')), '11:00 AM'); // 1 PM Eastern, standard time
  assert.equal(L.today(new Date('2026-12-24T06:30:00Z')), '2026-12-23');
});
test('the countdown finds the next kickoff and holds during the game', () => {
  const games = [game('a', 7, 28), game('b', null, null, { kickoff: '2026-12-27T18:00:00Z' }), game('c', null, null, { kickoff: '2027-01-03T18:00:00Z' })];
  assert.deepEqual(L.parts(new Date('2026-12-27T18:00:00Z'), new Date('2026-12-23T14:25:00Z')), { days: 4, hours: 3, min: 35, over: false });
  assert.equal(L.nextGame(games, new Date('2026-12-27T20:00:00Z')).id, 'b');
  assert.equal(L.nextGame(games, new Date('2026-12-28T12:00:00Z')).id, 'c');
});
test('watch record counts only finished games with a place picked', () => {
  const games = [game('a', 20, 10), game('b', 20, 10), game('c', 3, 10), game('d', null, null), game('e', 50, 0)];
  const logs = { a: log({ where: 'bar', place: 'Zipps', who: ['Friends'], wore: ['Lucky hat'] }), b: log({ where: 'bar', wore: ['Lucky hat'] }), c: log({ where: 'home', wore: ['Lucky hat'] }), d: log({ where: 'home' }), e: log({ mood: 'Happy' }) };
  const r = L.watchRecord(games, logs);
  assert.equal(L.recordText(r.all), '2-1');
  assert.equal(r.lucky.place.name, 'A bar');
  assert.equal(L.recordText(r.lucky.wore), '2-1');
  assert.equal(r.lucky.who, null);
});
test('best and worst use the scores until Otis picks his own', () => {
  const games = [game('a', 20, 17), game('b', 35, 7), game('c', 0, 40)], logs = { a: log({}), b: log({}), c: log({}) };
  assert.equal(L.bestAndWorst(games, logs).best.id, 'b');
  assert.equal(L.bestAndWorst(games, logs, { best: 'a', worst: '' }).best.id, 'a');
  assert.equal(L.bestAndWorst(games, logs).worst.id, 'c');
});
test('wording for wins, losses, home and away', () => {
  assert.equal(L.outcome(game('a', 28, 25, { opp: 'Jets' })), 'Won at the Jets');
  assert.equal(L.outcome(game('a', 9, 19, { opp: 'Lions', home: true })), 'Lost to the Lions');
  assert.equal(L.outcome(game('a', 9, 9, { opp: 'Washington' })), 'Tied Washington');
});
test('a correct draft call sits beside the real player', () => {
  const real = [{ round: 1, pick: 12, name: 'Kadyn Proctor' }, { round: 1, pick: 27, name: 'Chris Johnson' }];
  const d = L.draftRows([{ round: 1, name: 'chris johnson jr.' }, { round: 2, name: 'Someone' }], real);
  assert.equal(d.right, 1);
  assert.equal(d.rows[0].mine, null);
  assert.equal(d.rows[1].real.name, 'Chris Johnson');
  assert.equal(d.rows[1].mine.name, 'chris johnson jr.');
  assert.equal(d.rows[2].real, null);
});
test('the season to predict moves on once Week 1 kicks off', () => {
  const games = [game('a', null, null)];
  assert.equal(L.nextSeason(games, new Date('2026-08-01')), 2026);
  assert.equal(L.nextSeason(games, new Date('2026-09-14')), 2027);
});
test('a damaged or foreign backup is refused, a good one round-trips', () => {
  assert.equal(readBackup('nope'), null);
  assert.equal(readBackup('{"app":"Other","version":1,"logs":{}}'), null);
  const good = { version: 1, logs: { a: log({ where: 'home', play: '<b>x</b>', photo: true }) }, people: ['Tricia'], gear: [], predictions: { 2027: { wins: 9, locked: true } } };
  const b = readBackup(JSON.stringify({ app: 'Fin Log', ...good, photos: { a: 'data:image/jpeg;base64,AAAA', b: 'javascript:1' } }));
  assert.equal(b.state.logs.a.photo, true);
  assert.deepEqual(Object.keys(b.photos), ['a']);
  assert.deepEqual(b.state.predictions, good.predictions);
  assert.equal(clean({ version: 1, logs: { a: { where: 'moon' } } }).logs.a.where, '');
});
test('the saved Dolphins data is complete', () => {
  assert.ok(data.games.length >= 463);
  for (const g of data.games) assert.ok(data.stadiums[g.site], g.id);
  const y2023 = L.tally(L.regular(data.games.filter(g => g.season === 2023)));
  assert.equal(L.recordText(y2023), '11-6');
});
