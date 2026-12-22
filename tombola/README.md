# Tombola di Natale

Gioco multiplayer in italiano, con HTML, CSS, moduli JavaScript e WebSocket nativi. Serve Bun sul computer che ospita la partita. I giocatori usano il browser. Caratteri, sfondo e icone sono inclusi nella cartella public.

## Avvio

Dalla cartella `tombola` esegui

```sh
bun start
```

Apri [la tombola su localhost](http://localhost:3000/tombola/). La lobby mostra le sale pubbliche in tempo reale. Scegli **Crea una sala** per condurre oppure **Entra** per giocare in una sala esistente. Puoi anche condividere il link diretto con **Invita**. Gli amici sulla stessa rete possono usare il link oppure aprire l'indirizzo di rete indicato nel terminale.

Il link di invito tenta di usare un indirizzo della rete locale se il browser è su localhost. Se hai più interfacce di rete, apri il sito con l'indirizzo Wi-Fi del computer che ospita la partita prima di copiare il link. Il server ascolta su tutte le interfacce. Per giocare sul solo computer locale esegui `HOST=127.0.0.1 bun start`. La porta è configurabile con `PORT=3001 bun start`.

## Pubblica su Tachyons

Il frontend è in `tachyons/tombola/`. Per pubblicare il gioco completo da questo repository, accedi all'account Cloudflare che gestisce `tachyons.eu` e dalla radice esegui

```sh
npx wrangler login
npx wrangler deploy --config tombola/wrangler.toml
```

Il Worker serve [tachyons.eu/tombola](https://tachyons.eu/tombola) e la connessione WebSocket su `/tombola/socket`. Il Durable Object tiene una sola lobby condivisa per i giocatori. Puoi provare lo stesso Worker in locale con `npx wrangler dev --config tombola/wrangler.toml` e aprire `http://localhost:8787/tombola`.

## Partita

- Chi crea la sala conduce le estrazioni dal tabellone. Ogni giocatore riceve una sola cartella.
- Chi si unisce durante la partita riceve subito una cartella senza segni. Può consultare **Precedenti** per segnare a mano i numeri già usciti. Se la tombola è stata assegnata, riceve la cartella alla prossima partita.
- I giocatori toccano i numeri estratti per segnarli e possono toccarli di nuovo per togliere il segno. Il server estrae senza ripetizioni e assegna ogni premio disponibile al primo giocatore che ha i segni richiesti. Seleziona un regalo per i dettagli e **Precedenti** per la cronologia.
- La tombola termina le estrazioni. **Nuova partita** conserva i giocatori e distribuisce nuove cartelle.
- Ricaricando la stessa scheda si recuperano la cartella e i segni. **Torna alla lobby** rimuove la cartella del giocatore. Se esce chi conduce, la sala si chiude per tutti. In caso di disconnessione dell'host, le estrazioni automatiche si fermano e la sala rimane aperta per 30 secondi per permettere il rientro.
- Le sale sono in memoria e scompaiono al riavvio del server. Per l'uso via Internet occorre un servizio con HTTPS e supporto WebSocket.

## Verifica

Esegui `bun test` nella cartella del progetto. Le prove includono un server temporaneo su loopback con più client WebSocket.

## Grafica

Il file originale delle icone è `tachyons/tombola/feltro.png`. I ritagli sono definiti in `tachyons/tombola/felt.js`. Per eventuali aggiunte consulta [il prompt per Gemini](PROMPT-GEMINI.md). I font Fraunces e Nunito Sans hanno le rispettive licenze nella cartella del frontend.
