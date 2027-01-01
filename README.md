# Tuning math

**[Try it in your browser →](https://tuning-math.netlify.app/)** A playable tuning table: hear a major third in equal temperament against a pure one (and the beating between them), see every degree's distance from equal temperament in cents, and hear the Pythagorean comma. *(Suggested Netlify address; it may differ if the name was taken.)*

A tiny CLI that prints a **12-degree tuning table** comparing:

- **12-tone equal temperament** (the modern piano compromise),
- a **just-intonation** major-scale ratio column (with one deliberately spicy minor second so the table is not boring),
- **Pythagorean** ratios for all twelve degrees, built only from pure fifths (3/2) and octaves, from F (one fifth down) to F# (six up), plus the Pythagorean comma they leave behind.

Classical performance practice already lives in the world where **pure intervals** meet **closed cycles**—and something has to give a little purity in exchange for practical modulation. That loss is measurable in **cents** (1200 × log₂ ratio).

---

## Run

```bash
npm install
npm run start
npm run start -- --a4 415    # add frequencies for the octave above middle C at A4 = 415 Hz
npm run start -- --csv > tuning.csv
npm test
```

The table also notes the syntonic comma (81/80, about 21.5 cents): how much wider the Pythagorean major third is than the just one.

---

## Why cents?

Cents turn multiplication (frequency ratios) into addition (psychophysical approximation on log scale). It is the lingua franca when comparing **comma sizes**, **Werckmeister-ish** temperaments, and why a “near fifth” feels different from a “near third.”

---

## Website

The site in [`site/`](site/) is plain HTML, CSS and JavaScript with no build step. [`site/tuning.js`](site/tuning.js) is a browser port of [`src/tuning.ts`](src/tuning.ts); the CLI and the site both build their table from the same `table()` function, and `npm run test:site` checks the port matches the library value for value.

```bash
npm run site        # serves site/ on http://localhost:8080
npm run test:site
```

Sound is synthesized with Web Audio (no samples) and starts only when you press something. Where supported the page declares an *ambient* audio session, so it mixes with music you are already playing instead of pausing it. Netlify deploys it from [`netlify.toml`](netlify.toml): publish directory `site`, no build command.

---

## Roadmap

CSV export has shipped (`--csv`). What's next lives in [`.github/BACKLOG.md`](.github/BACKLOG.md).

---

## License

MIT.
