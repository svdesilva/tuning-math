# Tuning math

A tiny CLI that prints a **12-degree tuning table** comparing:

- **12-tone equal temperament** (the modern piano compromise),
- a **just-intonation** major-scale ratio column (with one deliberately spicy minor second so the table is not boring),
- **Pythagorean** ratios for all twelve degrees, built only from pure fifths (3/2) and octaves, from F (one fifth down) to F# (six up), plus the Pythagorean comma they leave behind,
- two **historical temperaments**, quarter-comma meantone and Werckmeister III, with the size of the major third above every note.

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

## Historical temperaments

Below the main table the CLI prints two keyboard temperaments, each built the way a tuner lays a bearing: a chain of eleven fifths of given sizes, with the twelfth fifth taking whatever is left of seven octaves.

- **Quarter-comma meantone** narrows every fifth by ¼ of the syntonic comma (81/80) to 5^(1/4) ≈ 696.58 cents, so four fifths stack to a pure 5/4 third. Laid out from E♭ to G♯, it gives eight pure thirds, four unusable diminished fourths and one wolf fifth (G♯–E♭, ≈ 737.64 cents).
- **Werckmeister III** (1691) narrows only C–G, G–D, D–A and B–F♯, each by ¼ of the Pythagorean comma; the other eight fifths are pure. Every key works, but the thirds range from 390.22 cents around C and F to a full Pythagorean 407.82 cents around F♯, C♯ and G♯: the "key colour" of well temperament.

```text
| Pitch | ET | Quarter-comma meantone | M3 | Werckmeister III | M3 |
|------|---:|---:|---:|---:|---:|
| C | 0.00 | 0.00 (+0.00) | 386.31 | 0.00 (+0.00) | 390.22 |
| C# | 100.00 | 76.05 (−23.95) | 427.37 | 90.22 (−9.78) | 407.82 |
| D | 200.00 | 193.16 (−6.84) | 386.31 | 192.18 (−7.82) | 396.09 |
...
- Quarter-comma meantone fifths: 11 × 696.58; G#–D# = 737.64 (pure 3/2 = 701.96).
- Werckmeister III fifths: 8 × 701.96; C–G, G–D, D–A, B–F# = 696.09 (pure 3/2 = 701.96).
```

Each cell shows cents above C, the distance from equal temperament in brackets, and the major third built on that note. Other temperaments are one call away with `fromFifthChain(name, start, sizes)` in `src/tuning.ts`.

---

## Nearest simple ratio

`approx` works the other way round: give it an interval in cents and it finds the fractions that describe it best, using the continued fraction of 2^(cents/1200).

```bash
npm run start -- approx 400        # denominators up to 32 (the default)
npm run start -- approx 900 16     # denominators up to 16
```

```text
# Simple ratios near 900 cents (denominators up to 16)

| Convergent | Ratio | Cents | Error (cents) |
|-----------:|------:|------:|--------------:|
| 1 | 1/1 | 0.00 | −900.00 |
| 2 | 2/1 | 1200.00 | +300.00 |
| 3 | 5/3 | 884.36 | −15.64 |

Nearest fraction with denominator ≤ 16: 27/16 (905.87 cents, +5.87).
```

The convergents are the classic "best approximations": each is closer than any fraction with a smaller denominator, and they alternate flat and sharp. The nearest fraction under the limit is either the last convergent or a semiconvergent (here the Pythagorean sixth 27/16 beats the just 5/3). A few to try: `approx 400` shows the tempered third is 13.69 cents sharp of 5/4; `approx 100 20` finds Vincenzo Galilei's 18/17 lute fret; `approx 968.83` recovers the harmonic seventh, 7/4.

---

## Roadmap

- Export CSV for plotting in Desmos / Observable.

---

## License

MIT.
