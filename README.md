<p align="center"><img src="web/public/icona-192.png" width="88" alt=""></p>

<h1 align="center">Ciba</h1>

<p align="center"><b>Write what you ate. Ciba does the maths, and tells you how wrong it could be.</b><br>
A free food diary with no account, no ads and no server. Works with the ChatGPT you already use.</p>

<p align="center">
<a href="https://UTENTE.github.io/NOME/#esempio"><b>Open the example diary</b></a> ·
<a href="https://UTENTE.github.io/NOME/">Use it in the browser</a> ·
<a href="https://github.com/UTENTE/NOME/releases/latest">Download for Android</a>
</p>

![Today, a meal with its margin of error, the shopping list and trends](docs/schermate.png)

## Why another food diary

**It is honest about errors.** Calorie apps show 583 kcal as if they knew. Ciba shows the estimate, the least and the most it could be, on every food, meal and day. Not convinced? Drag the bar.

**It works without a key.** Copy the instructions into ChatGPT, Gemini, Claude, Grok or Meta AI once. From then on tell that chat what you ate and paste its answer into Ciba. Prefer it automatic? Add an API key and it all happens in the app.

**It shows only what you can use.** No key, no buttons that need one. No watch, no empty sleep charts. Shopping is there only if you ask for it.

## What it does

- **Logs in one line:** text, voice, photo, barcode or nutrition label. Meals you already had come back with one tap, offline.
- **Gives you a starting point, not a verdict.** The target comes from known formulas, shows how it was worked out, refuses unsafe goals, and is corrected by your own data after a couple of weeks.
- **Tells you what fits.** Before lunch and dinner it shows the room left and which of *your* meals fit in it.
- **Helps with the shopping.** It turns your diary into a prompt, your AI answers with a plan for the next few days, and the list lands in the app, sorted by aisle with the amounts.
- **Listens to your body.** Steps, sleep and heart rate from Health Connect (Samsung Health, Fitbit, Garmin, Amazfit, Xiaomi, Gadgetbridge and others) or a CSV file.
- **Reminds you at your times,** and stays quiet if the meal is already there.
- **Speaks** English, Italian, Spanish, German and French.

Most of the advice is plain arithmetic with a written threshold, in [`nucleo/segnali.ts`](nucleo/segnali.ts): you can read why it said what it said.

## Get it

| | |
|---|---|
| **Browser, also on iPhone** | [Open it](https://UTENTE.github.io/NOME/) and add it to the Home Screen. It works offline after the first visit. Data stays in that browser, so download a copy now and then. |
| **Android 9 or later** | [Download the APK](https://github.com/UTENTE/NOME/releases/latest). Adds notifications, a widget, sharing from other apps, an encrypted API key and Health Connect (Android 14). It tells you when a new version is out. |
| **Your computer** (optional) | A node that keeps a copy and syncs with the phone. Needs Node 22.18: `npm ci && npm run build && npm run server`, then open http://127.0.0.1:8096. |

## Your data

There is no Ciba server, so there is nothing to leak. What leaves your device, and when, is one short table in [PRIVACY.md](PRIVACY.md).

## Help it grow

- [Report a problem](https://github.com/UTENTE/NOME/issues/new?template=problema.yml) or [suggest an idea](https://github.com/UTENTE/NOME/issues/new?template=idea.yml). The app has the same buttons in Settings, Help and ideas.
- Improve a translation or the code: [CONTRIBUTING.md](CONTRIBUTING.md).
- If it is useful to you, a star helps other people find it.

## Not medical advice

Amounts are estimates. Allergy warnings look at names and declared labels: they help, they do not replace reading the label. If counting calories makes you feel bad, this is not the tool for you.

## Credits

Some food features were inspired by [Fud AI](https://github.com/apoorvdarshan/fud-ai) (MIT); no code was copied. Data sources and licences are in [NOTICE.md](NOTICE.md). Code is under the [MIT licence](LICENSE).
