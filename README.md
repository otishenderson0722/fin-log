# Fin Log

A personal Miami Dolphins game journal that runs as an iPhone home screen app. Plain HTML, CSS and JavaScript, with no build step, hosted on GitHub Pages.

- The journal and photos are saved only in the phone's browser storage. Nothing personal is in this repository.
- `scripts/update_data.py` builds `data/dolphins.json`. The workflow in `.github/workflows/publish.yml` runs it several times a day and publishes the site.
- Pages must be set to **Source: GitHub Actions**.
- A new stadium needs a line in `scripts/stadiums.json` to appear on the map. `x` and `y` are its spot in the 975 x 610 US map box. Leave them out for stadiums overseas.
- Run the tests with `npm test`. When adding a file the app loads, list it in `sw.js` too.

## Credits

Schedules, scores, draft picks, trades and rosters come from [nflverse](https://github.com/nflverse/nflverse-data), shared under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), filtered to the Dolphins and reformatted. The map outline comes from [us-atlas](https://github.com/topojson/us-atlas). The Barlow fonts use the SIL Open Font License in `fonts/LICENSE`.

Fin Log isn't connected to the Miami Dolphins or the NFL.
