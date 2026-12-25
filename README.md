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

## MIDI numbers and frequencies

`scale` turns any of the tunings into concert pitch: one octave of MIDI note numbers with frequencies in hertz, next to what equal temperament would give for the same key.

```bash
npm run start -- scale                        # equal temperament from C4, A4 = 440 Hz
npm run start -- scale meantone               # also: just, pythagorean, werckmeister
npm run start -- scale just --a4 432 --root A3
```

```text
# Quarter-comma meantone: one octave from C4, A4 = 440 Hz

| MIDI | Note | Cents above root | Hz | ET Hz | vs ET (cents) |
|-----:|-----|-----------------:|---:|------:|--------------:|
| 60 | C4 | 0.00 | 263.18 | 261.63 | +10.26 |
| 61 | C#4 | 76.05 | 275.00 | 277.18 | −13.69 |
| 62 | D4 | 193.16 | 294.25 | 293.66 | +3.42 |
| 63 | D#4 | 310.26 | 314.84 | 311.13 | +20.53 |
| 64 | E4 | 386.31 | 328.98 | 329.63 | −3.42 |
...
| 69 | A4 | 889.74 | 440.00 | 440.00 | 0.00 |
```

A4 (MIDI 69) is the anchor, as it is for an orchestra, so C is the note that moves: in just intonation with A = 440 Hz, middle C is 440 × 3/5 = 264 Hz rather than 261.63, and in meantone it is 263.18. The root takes a MIDI number or a name like `F#3` or `Bb3`. `frequency(tuning, midi, a4)` and `scale(tuning, root, a4)` are exported from `src/scale.ts`.

---

## Scala export

`export scl` writes any of the tunings as a Scala scale file, the `.scl` format most retunable synths and samplers read (Surge, Pianoteq, Kontakt, Serum, Ableton's Microtuner...). Redirect it into a file and load it:

```bash
npm run start -- export scl meantone > meantone.scl
```

```text
! meantone.scl
!
Quarter-comma meantone (tuning-math)
 12
!
 76.04900
 193.15686
 310.26471
 386.31371
 503.42157
 579.47057
 696.57843
 772.62743
 889.73529
 1006.84314
 1082.89214
 2/1
```

The format lists the degrees above 1/1 up to and including the octave; a value with a decimal point is in cents, anything else a ratio. Tunings defined by ratios (`just`, `pythagorean`) export exact fractions, `256/243` rather than `90.22500`, so nothing is lost. `toScala(tuning, filename)` and its inverse `parseScala(text)` are exported from `src/scala.ts`; the tests round-trip every tuning through both. Which key the file lands on is up to the synth's keyboard mapping (`scale` above tells you the frequencies if you want to check).

---

## Beat rates

`beats` turns a tuning into what a tuner hears. Two notes a near-pure interval apart have partials that almost coincide (the 5th partial of C4 and the 4th of E4 for a major third), and any mistuning is heard as a beating at the difference of those two frequencies. Pure intervals do not beat; tempered ones beat at a rate that follows directly from the frequencies, which is how a temperament is set by ear.

```bash
npm run start -- beats C4 E4                       # one interval in equal temperament
npm run start -- beats C4 E4 --tuning just         # the same notes in just intonation: 0.00
npm run start -- beats                             # the tuner's table from F3 (also --tuning, --root, --a4)
```

```text
# Beats between C4 and E4 (12-tone equal temperament, A4 = 440 Hz)

C4 = 261.63 Hz, E4 = 329.63 Hz: an interval of 400.00 cents.
Nearest pure interval: 5:4, which this is 13.69 cents wide.
Coinciding partials: 5 × C4 = 1308.13 Hz and 4 × E4 = 1318.51 Hz.
Beat rate: 10.38 beats per second.
```

Without notes it prints the intervals a tuner checks while laying the temperament octave, F3 to F4:

```text
# Beat rates in 12-tone equal temperament, from F3 (A4 = 440 Hz)

| Lower | M3 | beats/s | P4 | beats/s | P5 | beats/s | M6 | beats/s |
|------|-----|-------:|-----|-------:|-----|-------:|-----|-------:|
| F3 | A3 | 6.93 | A#3 | 0.79 | C4 | 0.59 | D4 | 7.92 |
| F#3 | A#3 | 7.34 | B3 | 0.84 | C#4 | 0.63 | D#4 | 8.39 |
| G3 | B3 | 7.78 | C4 | 0.89 | D4 | 0.66 | E4 | 8.89 |
...
| C4 | E4 | 10.38 | F4 | 1.18 | G4 | 0.89 | A4 | 11.87 |
```

Those are the numbers in the tuning manuals: F3–A3 beats about 7 times a second, F3–C4 about 0.6, and in equal temperament every column climbs by 2^(1/12) per semitone, the smooth ladder a tuner listens for. `--tuning just` turns most of the table to zeros and exposes the D–A wolf (40/27, 11 beats a second); `--tuning meantone` makes the thirds pure, the fifths beat two or three times a second, and G♯–E♭ howl at 12.85. The partials used are the lowest pair a tuner can hear (both at most the 8th) that the interval comes closest to, so a Pythagorean third counts as a wide 5:4 rather than a nearly pure 14:11; only intervals with no such pair, such as a semitone (16:15), fall back to higher partials. `beatRate(lowerHz, upperHz)`, `coincidences(...)`, `noteBeats(tuning, lower, upper, a4)` and `beatTable(tuning, root, a4)` are exported from `src/beats.ts`.

---

## Hear it

`wav` renders a tuning as audio so the numbers above can be heard: one octave of the scale from the root, then the major third, the fifth and the major triad on the root, each held for two and a half seconds, long enough to count the beats.

```bash
npm run start -- wav et                      # writes et.wav
npm run start -- wav just --out just.wav     # the same demo in just intonation: no beats at all
npm run start -- wav meantone --root A3 --a4 415
```

```text
Wrote et.wav: 12.8 s, 44100 Hz 16-bit mono, 566685 samples. 12-tone equal temperament: one octave from C4, then the major third, fifth and triad on C4 (third beats 10.38/s, fifth 0.89/s).
```

Play `et.wav` and `just.wav` back to back: the tempered third shimmers at ten beats a second, the just third is still. Each tone is eight harmonic partials at amplitude 1/n (a string-like spectrum, so the 5:4 and 3:2 coincidences are actually present in the sound), with 10 ms fades and nothing above Nyquist. The file is 16-bit PCM in a RIFF/WAVE container written byte by byte in `src/wav.ts`: `renderTone(hz[], seconds)`, `encodeWav(samples)` and its inverse `decodeWav(bytes)`, `estimateFrequency(samples)` (a zero-crossing pitch estimate) and `demoSegments(tuning, root, a4)`. The tests check the 44-byte header field by field, the Int16 encoding and clipping, sample counts, the pitch of rendered tones, and that the rendered partials of an equal-tempered third really do beat 10.38 times a second while a just third's envelope stays flat.

---

## Roadmap

- Export CSV for plotting in Desmos / Observable.

---

## License

MIT.
