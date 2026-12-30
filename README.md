<p align="center"><img src="web/public/icona-192.png" width="88" alt=""></p>

<h1 align="center">Ciba</h1>

<p align="center"><b>A completely free food diary that works with a free account of any AI.</b><br>
ChatGPT, Gemini, Claude, Grok, Meta AI: use the one you already have.</p>

<p align="center">
<a href="https://UTENTE.github.io/NOME/#esempio"><b>Open the example diary</b></a> ·
<a href="https://UTENTE.github.io/NOME/">Use it in the browser</a> ·
<a href="https://github.com/UTENTE/NOME/releases/latest">Download for Android</a>
</p>

<p align="center"><img src="docs/ciba.webp" width="300" alt="38 seconds of Ciba: you tell a chat what you ate, paste the answer, see the least and the most it could be, and look at the trends"></p>

## How it works

1. Copy Ciba's instructions into your AI chat. Once.
2. Tell the chat what you ate, in your own words or with a photo.
3. Paste the answer into Ciba.

That's it. No subscription, no paid version, no ads, no Ciba account. If you have an API key you can add it, and skip the copy and paste.

## It tells you how wrong it could be

Nobody can know the exact calories of a plate of pasta from a sentence. Ciba shows the estimate with the least and the most it could be, and you can drag it if you know better.

![Today, a meal with its margin of error, the shopping list and trends](docs/schermate.png)

## Get it

| | |
|---|---|
| **Browser, also on iPhone** | [Open it](https://UTENTE.github.io/NOME/) and add it to the Home Screen. It works offline after the first visit. |
| **Android 9 or later** | [Download the APK](https://github.com/UTENTE/NOME/releases/latest). It adds reminders, a widget and steps, sleep and heart rate from Health Connect. |
| **Your computer**, optional | Keeps a copy and syncs with the phone. Needs Node 22.18: `npm ci && npm run build && npm run server`, then open http://127.0.0.1:8096. |

In English, Italian, Spanish, German and French.

## Your data stays with you

There is no Ciba server. The diary is on your device, and [PRIVACY.md](PRIVACY.md) says in one table what leaves it and when. In the browser, download a copy now and then.

## Something wrong, or missing?

[Report a problem](https://github.com/UTENTE/NOME/issues/new?template=problema.yml) or [suggest an idea](https://github.com/UTENTE/NOME/issues/new?template=idea.yml). To improve a translation or the code, see [CONTRIBUTING.md](CONTRIBUTING.md).

Ciba gives estimates, not medical advice. Its allergy warnings do not replace reading the label. If counting calories makes you feel bad, this is not the tool for you.

Some food features were inspired by [Fud AI](https://github.com/apoorvdarshan/fud-ai) (MIT); no code was copied. Data sources are in [NOTICE.md](NOTICE.md). [MIT licence](LICENSE).
