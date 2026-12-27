# Ciba

Diario alimentare che capisce da solo: scrivi, detti o fotografi, un modello riconosce i cibi, stima le quantità e riempie il database.

## Com'è fatta
- `nucleo/` — la logica, uguale per tutti: tipi, prompt, lettura del JSON, applicazione delle azioni, calcoli, fornitori LLM.
- `web/` — l'interfaccia (React). La stessa sta nell'APK e sul PC.
- `server/` — un nodo: tiene una copia, importa la band, serve gli agenti. Node senza dipendenze, SQLite.
- `android/` — il guscio: pagina dentro l'APK, fotocamera, dettatura, condivisione, chiave API cifrata, riquadro per la Home.

Ogni nodo (telefono, PC, server) ha tutti i dati e funziona da solo. Quando due si vedono si scambiano le righe mancanti; fra due copie della stessa riga vince la più recente, le cancellazioni restano come segno.

## Cervelli
- **Fornitori con chiave API**: OpenAI, Gemini, Anthropic, OpenRouter, DeepSeek, Mistral o un indirizzo compatibile, quanti se ne vuole. Sul telefono partono diretti, senza PC. Ogni dispositivo ha i suoi: le chiavi non si sincronizzano.
- **Ordine e riserve** (`nucleo/cervelli.ts`, uguale per telefono e PC): si prova dall'alto. Se uno non risponde, ha finito la quota o rifiuta la chiave si passa al successivo. Chi ha finito la quota si salta per mezz'ora, chi non vede le foto si salta quando ce n'è una. Se non risponde nessuno, il messaggio resta in coda.
- **Chiavi**: una per fornitore, cifrate sul telefono (`Chiave.kt`) e in `config.json` a 0600 sul PC. Entrano e non escono: l'app mostra solo le ultime quattro lettere. Ognuna vale solo per l'indirizzo con cui è stata salvata.

## JSON per le altre chat
`{"ciba":2,"pasti":[{"titolo","giorno","ora","momento","alimenti":[{"nome","grammi","min","max","come","perche","bevanda","per_100g":{…}}]}],"bere":[{"nome","ml","caffeina_mg","ora"}],"attivita":[{"nome","minuti","kcal"}],"peso_kg"}`. Basta una delle parti e vanno bene dati parziali: quello che c'è si salva subito, quello che manca (valori, ml, caffeina) lo stima il modello dopo. La caffeina non è mai calcolata dall'app. I campi sono definiti in `nucleo/formato.ts`; prompt, schema, esempio e dati da analizzare si copiano da Impostazioni → Formato per chat e agenti, oppure con `ciba prompt`, `ciba schema` e `ciba analisi`. Un alimento che Ciba conosce già può arrivare con il solo nome e i grammi. Si importa incollandolo nella casella, dal menu +, condividendo il testo verso Ciba o con `ciba json`. Legge anche il vecchio `versione: 1`, chiavi inglesi e JSON scritti male.

## Band e orologi
Ciba non parla con ogni dispositivo: legge Health Connect (Android 14 e successivi), dove scrivono Samsung Health, Fitbit e Google Health, Garmin Connect, Zepp, Mi Fitness, Gadgetbridge, Withings, Polar, COROS, WHOOP e altri. L'elenco con le istruzioni sta in `nucleo/dispositivi.ts`, ma non è un limite: `appSalute` trova tutte le app del telefono che dichiarano Health Connect, e ogni dato dice da quale app e da quale dispositivo arriva (`fonti` in `Salute.kt`).

- Se mancano le calorie attive si ricavano dalle totali meno il riposo; se manca il battito a riposo si usa l'ora più calma della notte.
- Tutto il resto entra da un file: CSV con una colonna della data e almeno una misura, o JSON `{"days":[{"date","steps","calories_kcal","resting_hr_bpm","sleep":{"total_minutes"}}]}`. Da Impostazioni → Apri un file, con `ciba corpo file.csv` o `POST /api/agente/corpo`.
- Sul computer, `fileBand` in `config.json` indica un JSON con quella forma che si aggiorna da solo: si rilegge ogni cinque minuti.

Le fonti stanno in righe separate (`AAAA-MM-GG`, `~salute`, `~file`) e `bandDi()` le unisce.

Al cambio dell'ora la band attribuisce il riepilogo al giorno prima: `righeBand` lo riconosce e lo rimette a posto.

Regola: un dato vecchio non deve sembrare di oggi. Sotto ogni grafico ci sono le date, il periodo dice quanto tempo fa è finito, e se la band è ferma da più di due giorni lo si legge in Andamento → Corpo e nei dati copiati per altre chat. I giorni con meno di 12 ore al polso restano chiari e fuori dalle medie.

## Il corpo che cambia il cibo (`nucleo/corpo.ts`)
- **Obiettivo del giorno** = base + metà delle calorie di movimento oltre il solito (le misure al polso sbagliano parecchio). Solo in su: un giorno fermo non toglie cibo. A giornata in corso confronta con il solito a quell'ora. Un allenamento segnato a mano non si somma alla band: vale il più grande.
- **Base** = il numero scelto, finché non ci sono 3 pesate in almeno due settimane e 10 giorni completi; poi viene da quanto mangi e da come cambia il peso (7.700 kcal per kg), più il ritmo voluto. Si blocca con `obiettivo_fisso`.
- **Giorno completo**: lo dici tu; se non lo dici, quando ci sono pranzo e cena. Le medie contano solo questi.
- **Acqua**: 1 ml in più per ogni caloria oltre il solito.
- **Caffeina**: al momento di dormire (ora vera, dalla band) meglio averne in circolo meno di 35 mg. Viene da Gardiner 2023, doi 10.1016/j.smrv.2023.101764.
- **Notte corta**: non cambia l'obiettivo. Si mangia di più, ma il consumo no: Al Khatib 2017, doi 10.1038/ejcn.2016.201.

## Spesa e settimana
- **Che cosa compro** (`nucleo/idea.ts`): il prompt lo scrive il diario, la lista la pensa un modello. Non è un menù: dentro ci sono i consumi in una settimana pesati come si comprano, gli acquisti con prezzi e date, casa, cose probabilmente finite, allergie e la richiesta scritta a mano. La risposta è `{"ciba":2,"da_comprare":[{"nome","grammi","prezzo","perche"}],"nota"}`. Accanto a quello che nomina una sua allergia compare un avviso; niente viene tolto. Lo scaffale (`nucleo/scaffale.ts`) serve solo a riconoscere i cibi e il peso delle confezioni.
- **Chi fa che cosa** (`Preferenze.via`, `viaChat`, `perApi`): pasti, scontrini, spesa e domande vanno al provider o alla chat, ognuno per conto suo. Un messaggio destinato alla chat (`Invio.chat`) non passa mai da solo al provider.
- **Che cosa dice il diario** (`nucleo/spesa.ts`): gruppi, ripetizioni, nutrienti sotto e sopra il riferimento, prezzi.
- **La lista** (`nucleo/lista.ts`, `web/src/lista.tsx`): sta in cima. L'id viene dal nome, così due telefoni che aggiungono il latte ne fanno uno solo. Divisa per reparto; spuntata va nel carrello, e «Ho finito la spesa» porta tutto in casa. Uno scontrino toglie dalla lista quello che risulta comprato. «Forse è finito» propone ciò che compra almeno due volte in due mesi e che non risulta in casa.
- **Forse in casa** (`nucleo/dispensa.ts`): facoltativo. Basta il nome, dalla pagina Spesa, dalla casella («ho comprato…») o dal JSON (`comprato`). Si scala con i pasti, perde fiducia col tempo e con i giorni non segnati, e sparisce dopo `dura` giorni. È un indizio, mai un inventario.
- **La settimana** (`nucleo/settimana.ts`): da domenica alle 18 compare in Oggi e arriva una notifica sola, se ci sono almeno due giorni segnati. Le medie contano solo i giorni completi.
- `strumenti/scaffale.ts` rifà `nucleo/scaffale.json` se cambiano i codici.

- **Scontrino**: foto dalla pagina Spesa, o dalla casella con «È uno scontrino». Va al modello a piena leggibilità, tagliata in pezzi che si sovrappongono (`prendiScontrino`), con istruzioni sue (`SISTEMA_SPESA`). La foto non entra nel diario, non si sincronizza e si cancella appena è letta. Se un'altra app l'ha già letto si incolla il JSON: `{"ciba":2,"scontrino":{"giorno","ora","negozio"},"comprato":[{"nome","grammi","prezzo","dura_giorni"}]}`, ma vanno bene anche chiavi inglesi ed elenchi con i prezzi. Lo stesso scontrino (giorno e ora stampati) riletto sostituisce quello di prima.
- **Prezzi**: solo quelli letti. Danno la spesa degli ultimi 30 giorni, e quanto costano 25 g di proteine. «Finito» toglie una cosa da casa ma ne conserva il prezzo.

## Settimane, mesi e anni (`nucleo/periodo.ts`, `web/src/periodi.tsx`)
In Andamento si sceglie settimana, mese, tre mesi o anno; le colonne sono giorni, settimane o mesi. Ogni colonna è la media al giorno dei suoi giorni completi, chiara se sono meno di tre.
- **Il conto**: totale mangiato contro la somma degli obiettivi degli stessi giorni, per energia e macro.
- **I giorni ballano, la media conta**: una riga per settimana, un punto per giorno.
- **Quanto mangi e il tuo peso**: due strisce con la loro scala, sulle stesse settimane.
- Orari, notti e battito restano un giorno per colonna, al massimo novanta.

## Segnare in fretta
- Mentre si scrive, `cercaPasti` propone i pasti già fatti: un tocco, senza modello e senza rete.
- I soliti si pesano in giorni segnati e non di calendario, così dopo una pausa ci sono ancora.
- Se ieri è cominciato ma manca pranzo o cena, Oggi lo chiede una volta (`buco`). Un giorno vuoto non chiede niente.

- **Si segna da solo** (`nucleo/ripete.ts`): un pasto o una bevanda nei giorni scelti, dalla loro scheda. Vale per oggi e ieri. L'id contiene il giorno, quindi ogni nodo fa la stessa riga e una riga tolta non torna.
- **Avanzi**: porzioni già cucinate, dalla scheda del pasto o scrivendo «ne restano due». Stanno in Oggi per quattro giorni.
- **«E se mangiassi…»** e la foto di un menù danno una risposta e delle proposte, senza registrare.
- **Più del consigliato**: sodio, saturi e zuccheri, solo quando superano il tetto di oltre il 10%.

## Che cosa si nota (`nucleo/segnali.ts`)
- **Certi**: conti con una soglia e un minimo di dati. Proteine che mancano la sera, tutte in un pasto, sotto l'obiettivo; tre giorni lontani dall'obiettivo; peso che non va dove si vuole; caffeina, acqua, alcol, notti corte; quantità fuori scala; allergie.
- **Incerti**: il numero c'è, il perché no. Calorie cambiate del 20%, giorni molto diversi, consumo lontano dalla formula, battito a riposo alto, cose che si muovono insieme, lunghe pause e poi un pasto grande. Non diventano una frase sicura: portano i numeri esatti e una domanda per il modello, che deve dare la spiegazione più probabile, l'alternativa e come distinguerle.
- In Oggi se ne vede uno alla volta; letto, tace per giorni (`visto`). «I dubbi li chiede al modello» è spento di partenza; acceso, fa al massimo una domanda ogni tre giorni.

## Chi stima i pasti (`web/src/scelta.tsx`)
Alla prima apertura serve almeno una delle due strade; si possono usare insieme.
- **Provider API**: la chiave di un fornitore. La stima arriva nell'app.
- **ChatGPT o un'altra chat** (`pref.chat`): Ciba prepara il messaggio, la persona incolla la risposta. Senza provider passa tutto di lì, correzioni, scontrini e domande compresi (`inChat`). Con un provider compare «Stima con la chat» e si decide messaggio per messaggio.

## Si vede solo quello che si può usare
`conModello()` (c'è un provider pronto) decide se mostrare casella, foto, scontrini, etichette, correzioni a parole e domande; senza, in Oggi restano «Incolla dalla chat», codice a barre e peso. `conBand()` fa lo stesso con passi, sonno e battito.

## Promemoria (`web/src/promemoria.tsx`, `Promemoria.kt`)
Colazione, pranzo, spuntino e cena, chiesti alla prima apertura o una volta sola in Oggi. Le sveglie le tiene Android, inesatte di qualche minuto; tacciono se quel pasto c'è già, e con un provider si risponde dalla notifica. Dal browser si scarica un calendario.

## Da sistemare (`web/src/sistemare.ts`, `guasti.tsx`)
Quello che ha bisogno di una persona: provider che rifiuta la chiave, ha finito la quota o ha perso il modello; notifiche bloccate; promemoria inghiottiti dal telefono (una sveglia passata e mai suonata, `Promemoria.persi`); band senza dati da più di due giorni; istruzioni della chat superate; copia mancante nel browser; alimenti doppi. I gravi si vedono in Oggi, uno alla volta; provider e band arrivano anche come notifica, subito e poi ogni tre giorni, mai di notte. Un computer spento non è un guasto: Ciba non ne ha bisogno.

- `ISTRUZIONI` in `nucleo/prompt.ts` va alzato quando le istruzioni per le chat cambiano davvero: la risposta riporta il numero.
- `nucleo/doppioni.ts`: `gemello()` riconosce lo stesso cibo all'arrivo, `doppioni()` e `unisci()` sistemano quelli già entrati. Cotto e crudo hanno calorie lontane e restano due.
- `versionePubblica()`: solo nei rilasci pubblici, una domanda al giorno a GitHub.

## Il consiglio di partenza (`nucleo/piano.ts`, `web/src/piano.tsx`)
Il consumo viene dalle equazioni DRI 2023 (National Academies), che danno il totale per sesso, età, altezza, peso e livello di attività. Tre modi: veloce, approfondito (il livello di attività si ricava da lavoro, passi e sport con i costi FAO/WHO/UNU 2004), a mano. Il riposo serve da freno: misurato, da massa magra misurata, ten Haaf per chi fa sport, altrimenti Mifflin-St Jeor; più il passo, che è una percentuale del proprio peso. Freni: mai sotto il consumo da fermo, mai più di un quarto in meno, mai più del 15% in più, niente dimagrimento sotto il peso sano, niente numeri a minorenni, in gravidanza, in allattamento, sotto IMC 16 e a chi dice di avere un disturbo alimentare. Il grasso a occhio (Deurenberg) si mostra soltanto. È un consiglio: si cambia, e dopo due settimane contano i dati. Le prove lo passano su migliaia di corpi.

## Senza modello, ma attenta (`nucleo/abitudini.ts`)
- `ciSta()`: a pranzo e a cena, quanto resta e quali dei suoi piatti ci stanno. Tace se la giornata è incompleta o se resta poco: non deve mai sembrare un invito a mangiare meno.
- `ritocchi()`: promemoria lontani dagli orari veri, o per pasti che non segna mai. Propone, non cambia da sola.

## Acqua e caffeina col dito (`nucleo/bere.ts`, `web/src/trascina.ts`)
Si trascina la pastiglia in Oggi o la barra in «Da bere»: piano si va di uno in uno, in fretta si copre tutta la barra. In più nasce un sorso, in meno si accorciano gli ultimi; quello che sta dentro i pasti non si tocca.

## Il margine d'errore
Si disegna sempre uguale: pieno fino al minimo, trasparente fino al massimo, una linea sulla stima (`fascia-margine.tsx`). Il giorno è la somma dei margini dei pasti (`nucleo/margine.ts`). Gli altri nutrienti hanno il loro, stimato insieme al pasto: `margini` nel JSON, `"ferro_mg":[2,6]` sul pasto intero (`fasciaDi`). Nei pasti segnati prima delle istruzioni 4 si ricava dagli alimenti incerti.

Lo stima il modello, caso per caso e senza percentuali fisse; la persona può ritoccarlo, l'app non lo inventa mai. Per un pasto sta nel JSON (`kcal_min`, `kcal_max`, sul pasto intero); se il modello è certo lo lascia fuori, e non si disegna niente. Sulla barra ci sono tre cose da prendere col dito (`tre-mani.ts`): il minimo, il massimo e la linea della stima. La linea cambia la quantità e il margine la segue in proporzione (`conGrammi`); gli estremi cambiano solo il margine, si fermano sulla linea e quando ci arrivano tutti e due sparisce (`conEstremo`). La barra del pasto fa lo stesso per tutto il piatto (`pastoConEstremo`, `margineDopo`). Per il consumo si manda al modello il numero ricavato dai dati, con giorni e pesate, e torna `{"consumo":{"min","max","perche"}}`; un margine che non contiene il numero si scarta.

## Funzioni in più
**Spesa**, **quanto bevi** e **caffè** si scelgono al primo avvio; chi usava già Ciba li tiene. Spenti spariscono da Oggi, Andamento e segnali, i dati restano. Spente di partenza, spiegate nelle Impostazioni: **piatto sulla bilancia** (una foto per ingrediente, pesi per differenza) e **copia i pasti di un giorno**.

## Peso, consumo ed etichette
- **Peso** (`web/src/peso.tsx`): punti, linea senza i su e giù (`pesoLiscio`, col ritardo tolto), meta facoltativa e data con il suo intervallo (`previsione`). Nessuna previsione verso un peso sotto la soglia di sottopeso.
- **Consumo**: il numero viene dai dati, la fascia dal modello. Finché mancano dati si vede quanti.
- **Etichetta**: dal menu + o quando un codice a barre non si trova. Prima di aggiungere si vede la tabella nell'ordine della confezione e si corregge lì.
- **Valori che l'etichetta non dice**: il modello li stima nella stessa risposta con cui legge l'etichetta, e dopo un codice a barre con una domanda a parte (`stimati`), così vitamine e minerali non sembrano mancare. Quelli scritti non si toccano.

## Chi sei (`nucleo/persona.ts`)
Benvenuto in otto passi (`web/src/inizio.tsx`), solo se non c'è ancora niente. Se manca un dato lo dice e lascia andare avanti; con la tastiera aperta la testata si stringe. Fabbisogno con le equazioni DRI 2023, mai sotto il riposo e mai per i minorenni; riferimenti LARN per sesso ed età; allergie cercate nei nomi e nelle etichette.

## Valori controllati
`nucleo/tabella.json` è la tabella CIQUAL 2020 (Anses, Licence Ouverte; si rigenera con `strumenti/tabella.ts`). Un alimento stimato si confronta per nome e per calorie: se torna si usano i valori ufficiali, se il nome torna ma i numeri no lo si segnala nella sua scheda. Etichette e correzioni non si toccano. Il codice a barre (`nucleo/ean.ts`, `web/src/barre.tsx`) prende i valori da Open Food Facts: esce solo il numero del prodotto. Se non c'è, si fotografa l'etichetta e il codice la ricorda.

## Ad app chiusa
`Sfondo.kt` apre la stessa pagina senza schermo (`#sfondo`): coda dei messaggi, corpo, allineamento, copia del giorno. Parte appena c'è rete se si esce con qualcosa in coda, e ogni tre ore. Il risultato arriva come notifica, da cui si annulla, si risponde o si corregge. Gli id delle righe vengono dal messaggio, quindi rifare lo stesso lavoro non raddoppia niente.

Honor e Huawei bloccano i lavori delle app chiuse (nel log: `job is prohibit by iaware`), anche se Android li direbbe pronti. Si sblocca in Avvio app → Ciba → gestione manuale; Impostazioni → Ad app chiusa apre la pagina giusta e ha una prova.

## Copie
Una al giorno più una al mese: sul telefono in Documenti/Ciba, sul PC in `~/.local/share/ciba-diario/copie/`. Si riaprono da Impostazioni → Apri un file. La chiave che firma l'APK è `~/.config/ciba-diario/firma.keystore`: se si perde, il telefono non accetta più aggiornamenti e l'app va disinstallata.

## Aggiornare il telefono
`android/compila.sh` produce l'APK con un codice crescente. Quando il telefono vede un nodo con un codice più alto propone «Aggiorna».

## Comandi
| | |
|---|---|
| Provare | `npm test` |
| Tipi | `npm run tipi` |
| App di prova separata, coi suoi dati | `cd android && ./gradlew :app:assembleDebug` (it.ciba.mobile.prova) |
| Interfaccia | `npm run build` |
| APK | `android/compila.sh` → `android/ciba.apk` |
| Servizio sul PC | `server/installa.sh` (unità `ciba-app.service`, porta 8096) |
| Nodo su un altro computer | `server/porta-su.sh nome-computer` |
| Agenti | `ciba --help` |

Dati del nodo: `~/.local/share/ciba-diario/`. Configurazione e chiavi: `~/.config/ciba-diario/config.json` (0600).
Il nodo ascolta su questo computer e su Tailscale; la rete di casa si accende dalle Impostazioni. Da fuori serve la chiave contenuta nel QR.

## Aperta da un link
`npm run pagina` prepara in `dist-web/` la versione senza server (`web/src/vetrina.ts`): dati nel browser, chat con copia e incolla o chiamate dirette ai provider, chiave non cifrata (`web/src/chiavi.ts`), e un service worker per usarla senza rete. DeepSeek non accetta chiamate dalle pagine web e non si vede. `#esempio` apre un diario inventato (`web/src/esempio.ts`) in un archivio a parte che si rifà a ogni apertura.


## Aiuto, idee e donazioni (`web/src/aiuto.tsx`, `progetto.json`)
Il blocco compare solo se `progetto.json` ha un `repository`, che `strumenti/rilascia.sh pubblica` scrive da sé. Apre i moduli di GitHub con versione, tipo di dispositivo e lingua già scritti. `donazioni` è un indirizzo: vuoto, il pulsante non c'è. Con un indirizzo il rilascio crea anche `.github/FUNDING.yml`.

## Lingue
Il codice resta scritto in italiano. Alla compilazione `strumenti/lingue.ts` mette `__t()` attorno ai testi che stanno in `traduzioni/dizionario.json`; `web/src/avvio.ts` carica la lingua scelta prima del resto. Cambiarla riapre la pagina.
- `npm run lingue` dice quali testi non hanno traduzione. Un testo nuovo si aggiunge al dizionario, coi buchi numerati: `{0}`.
- Le parole che finiscono nei dati («cena», «Acqua», i prodotti dello scaffale) restano in italiano e si mostrano con `tn()`: stanno in `nomi.json`. Le parole sole che nel codice sono anche nomi interni si elencano in `parole.json`, file per file.
- Gruppi, dispensa e allergie riconoscono l'italiano: in un'altra lingua il modello aggiunge a ogni cibo `it`, il nome italiano generico. Per le allergie c'è anche `ALTROVE` in `persona.ts`, che riconosce le quattro lingue da solo.
- Le frasi di Android stanno in `res/raw/testi.json` e in `res/values-*`.

## Pubblicare
- `CHANGELOG.md`: la sezione della versione diventa il testo del rilascio.
- `strumenti/video.ts [en|it]` rifà il video di presentazione in `promo/`.
- `strumenti/immagini.ts` rifà icone, schermate e anteprima dal diario d'esempio.
- `strumenti/rilascia.sh prova` controlla tutto e prepara in `rilascio/` l'APK firmato con la chiave pubblica.
- `strumenti/rilascia.sh pubblica utente/nome` crea il repository, accende la pagina e carica l'APK. Dalla seconda volta aggiorna.

La chiave dei rilasci è `~/.config/ciba-diario/pubblica.keystore`, con la password accanto. Se si perde, chi ha installato l'app non può più aggiornarla.
