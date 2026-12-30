# Contributing

Issues, ideas and pull requests are welcome, in English or Italian. For anything big, open an issue first: it saves you work that might not fit.

## Get it running

You need Node 22.18 or later.

```bash
npm ci
npm run dev
```

`npm run server` starts the optional node the page talks to. `npm run pagina` builds the version that needs no server, into `dist-web/`; add `#esempio` to its address for a diary full of invented data.

## Before a pull request

```bash
npm run formato
npm run tipi
npm test
npm run lingue
```

## Where things are

- `nucleo/`: the logic, the same everywhere: prompts, reading the answers, calculations.
- `web/`: the interface, in React. The Android app contains the same page.
- `android/`: camera, widget, reminders, Health Connect and encrypted keys.
- `server/`: the optional computer that keeps a copy and syncs.
- `traduzioni/`: the translations.

## How the code thinks

- **Texts are written in Italian in the code** and translated at build time from `traduzioni/dizionario.json`. A new text needs an entry there: `npm run lingue` tells you which ones are missing. Better translations are very welcome, no code needed.
- **Numbers that come from a formula live in `nucleo/`,** with the threshold and the source written next to them, and a test.
- **The model estimates, the app does not invent.** Amounts and margins come from the model or the person. If something is unknown, show that it is unknown.
- **Never nudge people to eat less** than is safe, and never judge a day.
