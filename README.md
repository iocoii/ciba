# Ciba

**Write what you ate. Ciba does the maths.** A food diary with no account: a model recognises the food, estimates the amounts and tells you how wrong it could be. Your data stays on your device.

### [Open the example diary](https://UTENTE.github.io/NOME/#esempio) · [Use it in the browser](https://UTENTE.github.io/NOME/) · [Download for Android](https://github.com/UTENTE/NOME/releases/latest)

In English, Italian, Spanish, German and French.

![Today, a meal, shopping suggestions and trends](docs/schermate.png)

## Why another food diary

- **No account and no key needed.** Ciba prepares the message, you paste it into ChatGPT, Gemini or any other chat, then paste the answer back. Prefer it automatic? Add an API key and it all happens in the app.
- **It shows how wrong it could be.** Every estimate comes with a range from the model, drawn on each food, each meal and the whole day: solid up to what is certain, faded up to the maximum.
- **Log in one line.** "Pasta with tuna and an apple", a photo, a barcode, a nutrition label. Meals you already had come back with one tap, with no model and no network.
- **Only what you can use.** No API key, no buttons that need one. No watch, no empty sleep charts.
- **A starting point, not a verdict.** Your target comes from known formulas (and your body fat, if you know it), shows how it was worked out, refuses unsafe goals, and is corrected by your own data after a couple of weeks.
- **Reminders that know when to stop.** Breakfast, lunch, snack and dinner at your times, silent if you already logged the meal.
- **A shopping list that starts from you.** Sorted by aisle, ticked off as you shop. It looks at what you are missing and what you repeat, then suggests cheap, quick foods. Photograph a receipt and it knows what is at home and what your protein costs.
- **Your body changes the target.** Steps, sleep and heart rate from Health Connect (Samsung Health, Fitbit, Garmin, Amazfit, Xiaomi, Gadgetbridge and others) or from a CSV file.
- **Rules first, model second.** Most advice is plain arithmetic with a written threshold, in [`nucleo/segnali.ts`](nucleo/segnali.ts). When the numbers show something but cannot say why, Ciba says so.

## Three ways to run it

| | What you get |
|---|---|
| **Browser** | Nothing to install, also on iPhone: open the link and add it to the Home Screen. Data stays in that browser, so download a copy now and then. |
| **Android** | Download the APK. Adds Health Connect, notifications, a home screen widget, sharing from other apps and an encrypted API key. Android 9 or later; health data needs Android 14. It tells you when a new version is out. |
| **Your computer** | A server that syncs with the phone. Every device holds all the data and works alone. |

For the computer you need Node 22.18 or later:

```bash
npm ci
npm run build
npm run server
```

Open http://127.0.0.1:8096. Data goes to `~/.local/share/ciba-diario`, settings and keys to `~/.config/ciba-diario`, readable only by you.

## Where your data goes

There is no Ciba server and no analytics. Meals and health data stay on your devices. What does leave:

- the message, its photos and the context needed to understand it go to the model provider or chat **you** choose;
- a barcode lookup sends the product number to Open Food Facts;
- the Android app asks GitHub once a day whether there is a new version.

In the browser version the API key is stored unencrypted in that browser. Use a key with a spending limit, and not on a shared computer.

## Not medical advice

Amounts are estimates. Allergy warnings look at names and declared labels: they help, they do not replace reading the label. If counting calories makes you feel bad, this is not the tool for you.

## Contribute

Names and comments are in Italian; issues and pull requests in English or Italian are welcome. `nucleo/` holds the logic shared by every device, `web/` the interface, `server/` a node with no dependencies, `android/` the shell. Details in [LEGGIMI.md](LEGGIMI.md).

```bash
npm run tipi
npm test
npm run formato
```

`android/compila.sh` builds the APK (JDK 21 and the Android SDK).

## Credits

Some food features were inspired by [Fud AI](https://github.com/apoorvdarshan/fud-ai) (MIT); no code was copied. Data sources and licences are in [NOTICE.md](NOTICE.md). Code is under the [MIT licence](LICENSE).
