"""Builds data/dolphins.json from the free nflverse data files (CC BY 4.0).

Run: python3 scripts/update_data.py
Only the Python standard library is needed. If a download fails or looks wrong,
the script stops and the last good file stays in place.
"""
import csv, datetime as dt, io, json, pathlib, sys, time, urllib.error, urllib.request
from zoneinfo import ZoneInfo

BASE = 'https://github.com/nflverse/nflverse-data/releases/download/'
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'dolphins.json'
TEAM = 'MIA'
FIRST_MOVES_YEAR = 2016
EASTERN = ZoneInfo('America/New_York')
NAMES = dict(ARI='Cardinals', ATL='Falcons', BAL='Ravens', BUF='Bills', CAR='Panthers', CHI='Bears', CIN='Bengals',
    CLE='Browns', DAL='Cowboys', DEN='Broncos', DET='Lions', GB='Packers', HOU='Texans', IND='Colts', JAX='Jaguars',
    KC='Chiefs', LA='Rams', LAR='Rams', STL='Rams', LAC='Chargers', SD='Chargers', LV='Raiders', OAK='Raiders', MIA='Dolphins',
    MIN='Vikings', NE='Patriots', NO='Saints', NYG='Giants', NYJ='Jets', PHI='Eagles', PIT='Steelers', SEA='Seahawks',
    SF='49ers', TB='Buccaneers', TEN='Titans', WAS='Commanders')
# The source lists this Madrid game at Hard Rock Stadium.
STADIUM_FIXES = {'2025_11_WAS_MIA': 'MAD01'}


def fetch(path, missing_ok=False):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(BASE + path, timeout=60) as r:
                return list(csv.DictReader(io.StringIO(r.read().decode('utf-8'))))
        except urllib.error.HTTPError as e:
            if e.code == 404 and missing_ok:
                return []
            if attempt == 2:
                raise
        except OSError:
            if attempt == 2:
                raise
        time.sleep(3 * (attempt + 1))


def team_name(code, season):
    if code == 'WAS' and season < 2022:
        return 'Washington'
    return NAMES.get(code, code)


def number(text):
    return int(float(text)) if text not in ('', 'NA', None) else None


def build_games(rows, stadiums):
    games = []
    for r in rows:
        if TEAM not in (r['home_team'], r['away_team']):
            continue
        season, home = int(r['season']), r['home_team'] == TEAM
        kickoff = None
        if r['gametime'] not in ('', 'NA'):
            local = dt.datetime.fromisoformat(f"{r['gameday']}T{r['gametime']}").replace(tzinfo=EASTERN)
            kickoff = local.astimezone(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        us, them = number(r['home_score' if home else 'away_score']), number(r['away_score' if home else 'home_score'])
        site = STADIUM_FIXES.get(r['game_id'], r['stadium_id'])
        if site not in stadiums:
            print(f"New stadium {site} ({r['stadium']}): add it to scripts/stadiums.json to put it on the map")
        games.append({'id': r['game_id'], 'season': season, 'type': r['game_type'], 'week': int(r['week']),
            'date': r['gameday'], 'kickoff': kickoff, 'opp': team_name(r['away_team' if home else 'home_team'], season),
            'home': home, 'neutral': r['location'] == 'Neutral' or r['game_id'] in STADIUM_FIXES, 'us': us, 'them': them,
            'ot': r['overtime'] == '1', 'site': site})
    games.sort(key=lambda g: (g['date'], g['kickoff'] or ''))
    return games


def build_draft(rows):
    draft = {}
    for r in rows:
        if r['team'] == TEAM and int(r['season']) >= 1999:
            draft.setdefault(r['season'], []).append({'round': int(r['round']), 'pick': int(r['pick']),
                'name': r['pfr_player_name'], 'pos': r['position'], 'college': '' if r['college'] == 'NA' else r['college']})
    for picks in draft.values():
        picks.sort(key=lambda p: p['pick'])
    return draft


def same_name(name):
    words = [w for w in name.lower().replace('.', '').replace("'", '').split() if w not in ('jr', 'sr', 'ii', 'iii', 'iv')]
    return ' '.join(words)


def build_moves(trades, rosters):
    """Trades come from the trade list. Other arrivals and departures come from comparing one year's roster with the next."""
    moves = {}
    for r in trades:
        season = int(r['season'])
        if TEAM not in (r['gave'], r['received']) or not r['pfr_name'] or r['pfr_name'] == 'NA' or season < FIRST_MOVES_YEAR:
            continue
        gone = r['gave'] == TEAM
        other = team_name(r['received'] if gone else r['gave'], season)
        moves.setdefault(season, []).append({'dir': 'out' if gone else 'in', 'name': r['pfr_name'], 'pos': '', 'how': f"Traded {'to' if gone else 'from'} the {other}",
            'date': r['trade_date']})
    for season in sorted(rosters):
        before, now = rosters.get(season - 1), rosters[season]
        if not before:
            continue
        # A new season's file starts out part empty, so wait until it holds a real roster.
        old = {i: r for i, r in before.items() if r['team'] == TEAM}
        new = {i: r for i, r in now.items() if r['team'] == TEAM}
        if len(old) < 53 or len(new) < 53:
            continue
        listed = moves.setdefault(season, [])
        known = {(m['dir'], same_name(m['name'])) for y in (season - 1, season) for m in moves.get(y, [])}
        main = ('ACT', 'RES', 'INA', 'PUP', 'NON', 'SUS')
        for i, r in new.items():
            if i not in old and r['status'] in main and number(r['years_exp']) and ('in', same_name(r['full_name'])) not in known:
                was = before.get(i, {}).get('team')
                listed.append({'dir': 'in', 'name': r['full_name'], 'pos': r['position'],
                    'how': f"Was with the {team_name(was, season)}" if was else 'New to the roster', 'date': None})
        for i, r in old.items():
            if i not in new and r['status'] in main and ('out', same_name(r['full_name'])) not in known:
                to = now.get(i, {}).get('team')
                listed.append({'dir': 'out', 'name': r['full_name'], 'pos': r['position'],
                    'how': f"Now with the {team_name(to, season)}" if to else 'Off the roster', 'date': None})
    # A trade row has no position, so borrow it from a roster.
    pos = {same_name(r['full_name']): r['position'] for rows in rosters.values() for r in rows.values()}
    for listed in moves.values():
        for m in listed:
            m['pos'] = m['pos'] or pos.get(same_name(m['name']), '')
        listed.sort(key=lambda m: (m['date'] is None, m['date'] or '', m['name']))
    return {str(y): m for y, m in sorted(moves.items())}


def main():
    stadiums = json.loads((ROOT / 'scripts' / 'stadiums.json').read_text())
    games = build_games(fetch('schedules/games.csv'), stadiums)
    draft = build_draft(fetch('draft_picks/draft_picks.csv'))
    latest = max(g['season'] for g in games)
    this_year = dt.datetime.now(EASTERN).year
    rosters = {}
    for y in range(FIRST_MOVES_YEAR - 1, max(latest, this_year) + 1):
        rows = fetch(f'rosters/roster_{y}.csv', missing_ok=True)
        rosters[y] = {r['gsis_id']: r for r in rows if r['gsis_id']}
    moves = build_moves(fetch('trades/trades.csv'), rosters)
    if len(games) < 460 or '2026' not in draft or '2026' not in moves:
        sys.exit('The downloaded data looks incomplete, so the last good file was kept.')
    data = {'games': games, 'stadiums': stadiums, 'draft': draft, 'moves': moves}
    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    today = dt.date.today()
    same = all(old.get(k) == v for k, v in data.items())
    # Rewriting the date once a week keeps GitHub from pausing the job in quiet months.
    if same and (today - dt.date.fromisoformat(old['changed'])).days < 7:
        print('Nothing new.')
        return
    data = {'changed': today.isoformat(), **data}
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('{"id":', '\n{"id":') + '\n')
    print(f"Saved {len(games)} games, {sum(map(len, draft.values()))} picks, {sum(map(len, moves.values()))} moves.")


if __name__ == '__main__':
    main()
