# Tuning math

A tiny CLI that prints a **12-degree tuning table** comparing:

- **12-tone equal temperament** (the modern piano compromise),
- a **just-intuition** major-scale ratio column (with one deliberately spicy minor second so the table is not boring),
- **Pythagorean** ratios for all twelve degrees, built only from pure fifths (3/2) and octaves, from F (one fifth down) to F# (six up), plus the Pythagorean comma they leave behind.

Classical performance practice already lives in the world where **pure intervals** meet **closed cycles**—and something has to give a little purity in exchange for practical modulation. That loss is measurable in **cents** (1200 × log₂ ratio).

---

## Run

```bash
npm install
npm run start
npm test
```

---

## Why cents?

Cents turn multiplication (frequency ratios) into addition (psychophysical approximation on log scale). It is the lingua franca when comparing **comma sizes**, **Werckmeister-ish** temperaments, and why a “near fifth” feels different from a “near third.”

---

## Roadmap

- Optional `--temperament werckmeister` sketch mode (still educational, not a tuner app).
- Export CSV for plotting in Desmos / Observable.

---

## License

MIT.
