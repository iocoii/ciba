# Ciba

A food diary that does the numbers for you. Write, say or photograph what you ate: a model recognises the food, estimates the amounts and fills in the diary. Android app and web app, local first, no account. The interface is in Italian.

![Welcome screen, today's diary and shopping suggestions](docs/schermate.png)

## What it does

- **Log in one line.** "Pasta with tuna and an apple", a photo, a barcode, a nutrition label. While you type it offers meals you already had: one tap, no model, no network.
- **With a key or with the chat you already use.** Connect a provider and everything happens in the app, or let Ciba hand each message to ChatGPT, Gemini or any other chat and paste the answer back. No key needed.
- **Shopping that starts from you.** It looks at what is missing and what you repeat, then suggests cheap, quick foods and how to use them. Photograph a receipt and it knows roughly what is at home, what to use first and what your protein costs.
- **Rules first, model second.** Most advice is plain arithmetic with a written threshold ([`nucleo/segnali.ts`](nucleo/segnali.ts)). When the numbers show something but cannot say why, Ciba says so and offers to ask the model.
- **Your body changes the target.** Steps, sleep and resting heart rate from Health Connect (Samsung Health, Fitbit, Garmin, Amazfit, Xiaomi, Gadgetbridge and any other app that writes there), or from a CSV file.
- **Every device is complete.** Phone, computer and server each hold all the data and work alone. When two of them meet they exchange what is missing.

## Try it

You need Node 22.18 or later.

```bash
npm ci
npm run build
npm run server
```

Open http://127.0.0.1:8096. Data goes to `~/.local/share/ciba-diario`, settings and keys to `~/.config/ciba-diario` (readable only by you).

For the Android app you need JDK 21 and the Android SDK, then run `android/compila.sh`. Health data needs Android 14 or later. Without your own key in `~/.config/ciba-diario/firma.keystore` the APK is signed with your local debug key.

## Where your data goes

Meals, photos and health data stay on your devices. A message, its photos and the context needed to understand it go to the model provider you choose. A barcode lookup sends the product number to Open Food Facts. Nothing else leaves, and there is no analytics.

## Not medical advice

Amounts are estimates. Allergy warnings look at names and declared labels: they help, they do not replace reading the label.

## Code

Names and comments are in Italian. `nucleo/` holds the logic shared by every device, `web/` the interface, `server/` a node with no dependencies, `android/` the shell. Details in [LEGGIMI.md](LEGGIMI.md).

```bash
npm run tipi
npm test
npm run formato
```

## Credits

Some food features were inspired by [Fud AI](https://github.com/apoorvdarshan/fud-ai) (MIT); no code was copied. Data sources and licences are in [NOTICE.md](NOTICE.md). Code is under the [MIT licence](LICENSE).
