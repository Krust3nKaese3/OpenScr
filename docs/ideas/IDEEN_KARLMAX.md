# Ideen von KarlMax — Entscheidungsvorlage

Stand: 29. November 2026. Entscheidungshilfe, keine Zusage, **keine Rechtsberatung**. Nichts davon ist gebaut.

OpenScr hat keinen eigenen Server, kein Nutzerkonto (außer GitHub im Entwicklermodus) und keinen In-App-Kauf. Speicher ist ein Schlüssel-Wert-Store (höchstens 256 KiB pro Wert). Mehrspieler läuft lokal im WLAN. iOS ist ein Lern- und Entwicklerwerkzeug: nur eigene Repositories, kürzere Brücke.

## 1. Markt und Nische

Stand Ende November 2026:

- **[Replit](https://docs.replit.com/features/platforms/mobile-app) / Agent.** [Mobile-App](https://replit.com/products/mobile) (iOS und Android) baut mit Agent Web- und [native Projekte](https://docs.replit.com/features/artifact-types/building-mobile-apps); Vorschau oft über Expo Go, Ziel sind Cloud oder Stores. Ein Werkzeug zum *Entwickeln*, nicht zum gemeinsamen Spielen ohne Netz.
- **[Glide](https://help.glideapps.com/en/articles/9247733-publishing-glide-apps-to-an-app-store).** Datengetriebene PWAs, typisch interne Tools. Kein direkter Weg in App Store oder Play.
- **[Bolt](https://bolt.new)** und **[Lovable](https://lovable.dev).** Prompt zu einer Web-App (Bolt zusätzlich Expo). Store-Builds macht der Nutzer selbst. Wieder: Bau-Werkzeuge.
- **[Expo Snack](https://snack.expo.dev)** ([Doku](https://docs.expo.dev/develop/tools/)). Im Browser Prototypen teilen, Vorschau in Expo Go. Kein Container für einen Party-Abend.
- **[Telegram Mini Apps](https://core.telegram.org/bots/webapps)** und **[WeChat Mini Programs](https://developers.weixin.qq.com/miniprogram/dev/framework/quickstart/?lang=en).** HTML/JS im Messenger, große Reichweite, fest an Plattform und meist an das Netz gebunden. WeChat zusätzlich Registrierung in China.
- **Party-Spiele.** [Jackbox](https://www.jackboxgames.com): Host am Rechner oder an der Konsole, die anderen per Handy auf [jackbox.tv](https://jackbox.tv). [Kahoot](https://kahoot.com): Quiz mit PIN, oft mit Internet; der kostenlose Rahmen ist klein.

**Nische für OpenScr:** nicht „noch ein KI-App-Bauer“, sondern eine Mutter-App, in der OpenScrapps (HTML/JS aus GitHub) *auf dem Handy* laufen. Genau das, was die anderen schwach abdecken:

1. **Phone-first Party und Offline.** Das Host-Handy *ist* die Konsole. Kein Laptop am Fernseher, kein Pflicht-Account.
2. **Lokaler Mehrspieler.** QR-Beitritt, auch Browser-Gäste, ohne OpenScr-Server.
3. **Hardware.** Brücke zu Bluetooth LE, Kamera, Spotify, Sensoren — schwach in einer PWA, einem Messenger-WebView oder einem Jackbox-Browser.

Diese Nische soll die Linie bleiben. Eine Prompt-Funktion darf sie ergänzen, nicht ersetzen.

## 2. SQLite-Brücke

Der heutige Speicher reicht für Einstellungen, nicht für Abfragen oder eine Spielhistorie. Vorschlag: `window.OpenScrBridge.db`, eine Datei pro OpenScrapp.

```js
await OpenScrBridge.db.open();                    // { ok }
await OpenScrBridge.db.run({ sql, params });      // { changes, lastInsertRowId }
await OpenScrBridge.db.getAll({ sql, params });   // { rows }  // höchstens 500 Zeilen
await OpenScrBridge.db.getFirst({ sql, params }); // { row }
await OpenScrBridge.db.batch([{ sql, params }]);  // eine Transaktion
await OpenScrBridge.db.clear();                   // nur die eigene Datei
```

Nur parametrisierte Aussagen, kein Roh-`exec` mehrerer Befehle. Eigene Zustimmung `db` pro Scrapp. Eine Datei im Sandbox-Ordner, für andere Scrapp unsichtbar, höchstens etwa 8 MiB. Kein `ATTACH`, kein `load_extension`, keine gefährlichen `PRAGMA`. Löschen der Scrapp löscht die Datei.

**Nativer Build:** [`expo-sqlite`](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/) (Expo 58). Das Modul ist nativ; OpenScr ist bereits ein eigener Client, nicht Expo Go. Es braucht `npx expo install expo-sqlite` und **einen neuen nativen Android-Build** (iOS später denselben Schritt). Ohne diesen Build gibt es die API nicht.

**Aufwand:** mittel, etwa 3–5 Tage JavaScript, Tests und Doku, plus der native Build (wie üblich vorher freigeben). Kein Server.

## 3. „Scrapps per Prompt“ (nur Android)

Auf Android beschreibt jemand ein Spiel oder Werkzeug, ein Modell erzeugt `openscr.json` plus HTML/JS, OpenScr legt das lokal an und startet es in derselben WebView und Allowlist. Optional später: Export nach GitHub. **Kein** automatischer Katalogeintrag, **kein** Nachladen nativen Codes.

**Warum nicht in der iOS-Store-Version.** Richtlinie [2.5.2](https://developer.apple.com/app-store/review/guidelines/#software-requirements) (Guidelines vom 16. Oktober 2026): Apps dürfen keinen Code laden oder ausführen, der Funktionen *einführt oder ändert*. Die Lern-Ausnahme verlangt sichtbaren, editierbaren Nutzer-Quelltext und verbietet andere Zwecke. OpenScr auf iOS stützt sich genau auf diese Erzählung und auf eigene Repos. Ein Prompt für beliebige Party-Apps passt nicht dazu und nähert sich einem Store im Sinne von [DPLA §3.3.1(B)](https://developer.apple.com/support/terms). Die Funktion gehört hinter eine Android-Schranke fest im Binary, nicht in den App-Store-Build.

Ablauf: Prompt → zuerst ein Cloud-Modell mit hartem Limit → Prüfung (Größe, Manifest, keine `file:`-URL) → nur auf dem Gerät speichern → dieselben Zustimmungen wie bei einer fremden Scrapp. Ein Kill-Switch muss ohne App-Update greifen; im ersten Play-Release lieber weglassen.

**Risiken:** Play sieht nachgeladenes JavaScript mit nativer Brücke schon kritisch. Prompt Injection kann eine bösartige Scrapp erzeugen. Qualität und Modellkosten schwanken. Sobald OpenScr den Code erzeugt, liegt die Verantwortung bei uns. Bewusst **kein** iOS-Store-Pfad.

**Aufwand:** groß, mehrere Wochen für einen Android-Prototyp plus Modell-Backend. Ohne Zahlung und ohne Play-Produktion zuerst nur intern.

## 4. Monetarisierung

Solange alles lokal bleibt (auch SQLite): **frei lassen**. Es gibt keinen Wert, für den sich ein Konto lohnt.

Wird der Prompt ernst, sind **Credits** die bessere erste Form — Nutzung kommt in Schüben, nicht jeden Monat. Ein Abo erst, wenn dauerhafter Nutzen da ist (häufige Generierung, später ein Relay). Mischung geht später.

Dafür braucht es ein Backend, das es nicht gibt: etwa einen Cloudflare Worker mit Guthaben, Ratenlimit, Gerät- oder GitHub-Identität und — nur Android — [Play Billing](https://developer.android.com/google/play/billing). Die Scrapp muss nicht auf dem Server liegen. iOS-IAP dafür nicht bauen. Zahlungen brauchen ein sauberes Händler-Setup (Steuer, AGB); das entscheidet diese Vorlage nicht.

**Aufwand:** groß, sobald Geld fließt. Nicht vor einem brauchbaren Prompt-Prototyp.

## 5. Empfohlene Reihenfolge

| Schritt | Was | Aufwand | Wann |
| --- | --- | --- | --- |
| 0 | Nische festlegen (Party, offline, lokaler Mehrspieler, Hardware) | — | jetzt, nur Entscheidung |
| 1 | SQLite-Brücke, nach Freigabe eines nativen Android-Builds | 3–5 Tage + Build | als Nächstes, wenn Ja |
| 2 | Scrapps per Prompt, Android, intern, ohne Zahlung, mit Deckel | mehrere Wochen + Backend | nur nach Ja zu Nische, Risiko und Budget |
| 3 | Credits über Play Billing, falls der Prototyp sich lohnt | groß | erst nach 2 |

Nicht 2 und 3 parallel. Kein Prompt in der iOS-Store-Version.

**Krusten muss entscheiden:**

1. Ist die Nische „Phone-first Party, offline, lokaler Mehrspieler, Hardware“ fest — und nicht „KI-App-Bau wie Replit/Bolt“?
2. Soll SQLite kommen, und gibt er dafür einen **nativen Android-Build** frei (iOS später)?
3. Soll „Scrapps per Prompt“ als Android-Experiment laufen? Wenn ja: eigenes Modell-Konto mit Deckel, oder erst später mit Bezahlung? Bewusst nicht im App-Store-Build.
4. Bleibt OpenScr vorerst kostenlos, oder sollen bei einem Prompt-Produkt Credits (empfohlen) oder ein Abo her?
5. Darf es dafür ein kleines Backend geben (Worker, Guthaben, später Billing)?
