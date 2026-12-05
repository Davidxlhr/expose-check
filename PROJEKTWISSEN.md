# PROJEKTWISSEN – Exposé-Check

Gedächtnis für Claude über Sessions hinweg. **Am Anfang jeder Aufgabe zuerst lesen,
vor dem Abschluss aktualisieren** (was gemacht, was entschieden und warum, was offen).
Die README.md ist etwas anderes, nämlich die spätere Kurzanleitung für Lehrende.

## Projekt in Kürze

- Seminararbeit im Modul Web Technologie, Schwerpunkt **semantisches HTML und Formulare**,
  Barrierefreiheit nach **WCAG 2.2 AA**. Das gilt für alles, auch wenn es nicht dabeisteht.
- **Lehrende** stellen in `index.html` (Regel-Editor + Formular-Vorschau) formale Vorgaben
  für Exposés ein, z. B. höchstens 3 Personen pro Gruppe oder Problembeschreibung höchstens
  700 Zeichen. Daraus laden sie **eine einzige HTML-Datei** herunter.
- **Studierende** öffnen diese Datei per Doppelklick (offline, `file://`), füllen das
  Exposé aus, sehen pro Regel, ob sie erfüllt ist, und speichern über die Druckfunktion
  des Browsers als PDF.
- Kein Backend, keine Datenbank, kein Login, nichts wird gespeichert oder verschickt.
- Nur HTML, CSS, JavaScript. Keine Frameworks, keine Bibliotheken, kein Build, kein npm.
  Zielbrowser: aktuelles Chrome und Firefox. Oberfläche auf Deutsch.

## Arbeitsweise (Vorgaben des Users)

- Aufgaben kommen in **Stufen**, gezählt ab **Stufe 0 (Einrichtung)**. Der Auto-Commit-Hook
  nimmt den **ersten** Treffer „Stufe <Zahl>“ im Prompt (siehe unten), also sollte die
  aktuelle Stufe als Erstes genannt werden.
- **Nicht selbst committen oder pushen.** Das erledigt ein lokaler Hook des Users nach
  jeder Antwort.
- **Keine Subagents**, alles selbst machen.
- Wenn etwas komisch oder veraltet wirkt: **erst dem User sagen**, dann handeln.
- Keine echten Personendaten oder Zugangsdaten ins Repo, auch nicht in Beispieldaten.

## Struktur

```
index.html              App für Lehrende (Regel-Editor + Vorschau), gültiges Grundgerüst
js/pruefung.js          reine Prüflogik, KEIN DOM, KEIN fetch (wird in Studierenden-Datei eingebettet)
data/regeln.json        Standard-Regelsatz „Web Technologie – WS 2026“ (vom User vorgegeben, Herkunft wörtlich)
js/formular.js          Exposé-Formular (App-Vorschau UND Studierenden-Datei, KEIN fetch)
js/editor.js            Regel-Editor (nur App)
js/export.js            baut die eigenständige Studierenden-Datei (nur App, holt Quelltexte per fetch)
js/app.js               Einstieg: lädt data/regeln.json per fetch, startet Editor + Vorschau
css/formular.css        Formular (App + Studierenden-Datei)
css/editor.css          Regel-Editor (nur App)
css/druck.css           Druckansicht, eingebunden mit media="print"
README.md               Platzhalter für die Anleitung für Lehrende
PROJEKTWISSEN.md        diese Datei
.claude/settings.json   Projekt-Hook (Nu Html Checker), versioniert
.claude/hooks/nu-html-check.sh
.claude/skills/barrierefreiheit-pruefen/   Skill B1–B23, versioniert
```

Kommt später (noch **nicht** angelegt): Muster-PDF unter `assets/` (Einbau vorbereitet, siehe Stufe 4).

## Datenmodell und Prüflogik (Stufe 1)

### Regelsatz (`format: "expose-check-regelsatz"`, `version: 1`)
- `titel`; `schwerpunkte`: mind. 1, `{ nr (ganze Zahl ≥ 1, eindeutig), titel }`;
  `zusatzfelder`: `{ id ([a-z0-9-]+), label, art: "einzeilig"|"mehrzeilig" }`;
  `regeln`: `{ id ([a-z0-9-]+, eindeutig), typ, bezeichnung, aktiv, schwere: "verletzt"|"hinweis",
  bedingung: null|"gruppe", parameter, meldung, herkunft }`. Alle diese Felder sind Pflicht
  (`herkunft` darf leer sein). Unbekannte Felder außerhalb von `parameter` werden ignoriert.
- Felder: `arbeitsform`, `notenform`, `projekttitel`, `problem`, `zweck`, `person.name`,
  `person.matrikelnummer`, `person.schwerpunkt`, `zusatz.<id>`. Auswahlfelder: arbeitsform,
  notenform, person.schwerpunkt; der Rest ist Text.
- Typen: `pflichtangabe {feld}` (getrimmt nicht leer, bei Personenfeldern alle Personen),
  `zeichengrenze {feld, max ≥ 1}` (String.length, **ohne** Trim, leer = erfüllt, nur Textfelder),
  `hoechstanzahl {max ≥ 2}` (Einzel/leer: genau 1, Gruppe: 2 bis max),
  `format {feld, laenge ≥ 1}` (getrimmt genau laenge Ziffern 0–9, leer = erfüllt, nur Textfelder),
  `eindeutigkeit {feld}` (nur person.*, leere zählen nicht, Text getrimmt und ohne
  Groß-/Kleinschreibung), `frist {datum JJJJ-MM-TT}` (erfüllt, wenn heute ≤ datum).
- **Seit Stufe 3:** `pflichtangabe` auf `notenform` muss `bedingung: "gruppe"` haben, sonst lehnt
  `pruefeRegelsatz` ab (gilt für Editor UND Import; sonst wäre bei Einzelarbeit ein verstecktes
  Feld Pflicht). Dadurch gibt es im Formular praktisch keine Regel mehr mit verstecktem Feld.
- Platzhalter in `meldung`: `{max}`, `{laenge}`, `{datum}` (deutsch, TT.MM.JJJJ), `{anzahl}`.
  `pruefeRegelsatz` lehnt einen Platzhalter ab, den der Typ nicht als Parameter hat.
  **`{anzahl}` hat derzeit bei keinem Typ einen Wert** (beim User nachgefragt, siehe Offen).

### Angaben und Entwurf
- Angaben: `{ arbeitsform: ""|"einzel"|"gruppe", notenform: ""|"gruppennote"|"einzelnoten",
  projekttitel, problem, zweck, personen: [{ name, matrikelnummer (Text!), schwerpunkt (nr|null) }],
  zusatzfelder: { <id>: Text } }`. Leere Arbeitsform gilt wie Einzelarbeit.
- Entwurf: `{ format: "expose-check-entwurf", version: 1, gespeichertAm (ISO), regelsatzTitel,
  angaben }`, ohne Regelsatz. Unbekannte Felder fallen weg, fehlende sind leer, ungültige
  Auswahlwerte werden "", `\r\n` wird `\n` (wie im Textfeld). Leere Personenliste → 1 leere
  Person. Zu viele Personen werden trotzdem geladen.

### API von `js/pruefung.js` (klassisches Skript, IIFE, nur diese 5 Namen global)
- `pruefeExpose(regelsatz, angaben, { heute, abgesendet })` →
  `{ ergebnisse, zusammenfassung: { erfuellt, relevant, verletzt, offen, hinweise }, kannErzeugen }`.
  `heute`: Date (Ortszeit) oder "JJJJ-MM-TT"; fehlt es bei aktiver Frist-Regel → TypeError.
  Erwartet einen gültigen Regelsatz (vorher `pruefeRegelsatz`), unbekannter Typ → TypeError.
- Ergebnis: `{ regelId, bezeichnung, status, soll, ist, meldung, felder }`. Status in dieser
  Reihenfolge: `entfällt` (bedingung gruppe, keine Gruppe) → `erfüllt` → `hinweis`
  (schwere hinweis, auch vor dem Absenden) → `offen` (nicht abgesendet) → `verletzt`.
  Inaktive Regeln fehlen ganz. `kannErzeugen`: keine unerfüllte Regel mit schwere verletzt.
  Bei `entfällt` ist `ist` = „gilt nur bei Gruppenarbeit“.
- `felder` nur bei nicht erfüllten Regeln, sonst `[]`. Frist hat nie Felder.
  Höchstanzahl: zu viele → `person-<n>-name` der überzähligen Personen; zu wenige →
  `arbeitsform-einzel`. Eindeutigkeit: alle beteiligten Personen.
- Schwerpunkt-Nummer, die nicht im Katalog des Regelsatzes steht, gilt als nicht gewählt.
- Pflichtangabe auf person.* bei 0 Personen: nicht erfüllt („keine Person eingetragen“).
- `pruefeRegelsatz(daten)` → `{ gueltig, fehler }`; Kopf (Objekt, format, version) bricht beim
  ersten Fehler ab, danach werden alle Fehler gesammelt. Erkennt auch vertauschte Dateien
  (Entwurf statt Regelsatz und umgekehrt) und neuere Versionen.
- `pruefeEntwurf(daten)` → `{ gueltig, fehler, angaben, gespeichertAm, regelsatzTitel }`,
  `angaben` ist bei ungültiger Datei `null`. `regelsatzTitel` kann das Formular mit dem
  Titel des eigenen Regelsatzes vergleichen und bei Abweichung einen Hinweis zeigen.
- `leereAngaben()` (neue Kopie, 1 Person), `meldungMitWerten(regel)`.
- Texte (Stufe 2): Fehlermeldungen von `pruefeRegelsatz` nennen Typen, Felder und Parameter
  lesbar („Erlaubt sind Pflichtangabe, Zeichengrenze, Höchstanzahl, Format, Eindeutigkeit und
  Frist.“, „der Parameter Höchstwert (‚max‘)“, „Feld Schwerpunkt“). Der technische
  Parametername steht in Klammern dabei, damit man ihn in der Datei findet. JSON-Feldnamen
  wie ‚format‘ oder ‚schwerpunkte‘ bleiben stehen, weil sie Stellen in der Datei bezeichnen.
  Mehrere Befunde in `ist` werden mit **Komma** getrennt (wird vorgelesen), nicht mit Semikolon.

### Feld-IDs im Formular (müssen so in formular.js stehen)
| Feld | IDs |
|---|---|
| Arbeitsform (Radiogruppe, `fieldset`) | `arbeitsform-einzel`, `arbeitsform-gruppe`; Fehlertext `arbeitsform-fehler` |
| Benotung (Radiogruppe, `fieldset`) | `notenform-gruppennote`, `notenform-einzelnoten`; Fehlertext `notenform-fehler` |
| Texte | `projekttitel`, `problem`, `zweck` |
| Personen (Nr. ab 1) | `person-<n>-name`, `person-<n>-matrikelnummer`, `person-<n>-schwerpunkt` |
| Zusatzfelder | `zusatz-<id>` |

Bei Radiogruppen steht in `felder` die ID der **ersten** Option (Linkziel der
Fehlerübersicht). Das Formular erkennt die Gruppe darüber (`closest('fieldset')`).
**Umgesetzt (Teil 2):** `aria-invalid` sitzt **nicht** an den Radios (ARIA 1.2 erlaubt es dort
nicht, der Nu Html Checker warnt), sondern am `fieldset role="radiogroup"`; der Fehlertext
`<gruppe>-fehler` hängt per `aria-describedby` am `fieldset`. Übrige Felder: `<feld-id>-fehler`.

## Formular (Stufe 2, Teil 1)

### API von `js/formular.js` (klassisches Skript, IIFE, nur `starteFormular` global)
- `starteFormular(wurzelElement, regelsatz, { modus, musterPdfUrl })`, modus `"vorschau"` |
  `"studierende"`, sonst TypeError. Ungültiger Regelsatz (laut `pruefeRegelsatz`) → TypeError.
  `musterPdfUrl` wird angenommen, aber noch nicht verwendet (spätere Stufe).
- Rückgabe: `{ aktualisiereRegelsatz(regelsatz), gibAngaben(), gibErgebnis() }`.
  `aktualisiereRegelsatz` baut das Formular neu aus den gespeicherten Angaben auf, nichts
  Eingetipptes geht verloren. Fokus und Cursorposition bleiben, wenn das Feld noch existiert.
  Der Regelsatz wird kopiert, Änderungen am Objekt des Editors wirken erst über diesen Aufruf.
- Zustand: `angaben` (Form wie pruefung.js, Start `leereAngaben()`), `abgesendet: false`,
  `ergebnis`. Jede Eingabe (auch Personen hinzufügen/entfernen, Arbeitsform) → `pruefeExpose`
  mit `heute: new Date()` → `zeigeErgebnis(ergebnis)` (Teil 2, siehe unten). zeigeErgebnis
  arbeitet immer vollständig (auch nach Neuaufbau), fasst aber nur an, was sich ändert.
- Das HTML entsteht in einem eigenen `div.expose` im Wurzelelement (vorheriger Inhalt wie
  „Die Vorschau wird geladen …“ wird entfernt, ein Statusbereich als direktes Kind bleibt).
- Absenden: siehe Teil 2.

### Aufbau und IDs
- Kopf: Überschrift „Exposé erstellen – <Titel>“, Erklärung, Pflichtfeld-Satz, PDF-Hinweis,
  je aktiver Frist-Regel `<bezeichnung>: <time>TT.MM.JJJJ</time>`.
- Formular `novalidate`: Arbeitsform (fieldset, `data-gruppe="arbeitsform"`), Benotung
  (fieldset `data-gruppe="notenform"`, `hidden` außer bei Gruppe), Projekttitel,
  Überschrift „Personen“ + `personen-hinweis`, je Person `fieldset.person` (legend „Person n“,
  `aria-describedby="personen-hinweis"`), `person-hinzufuegen` + `person-hinzufuegen-meldung`,
  Problem, Zweck, Zusatzfelder, Submit „Exposé erzeugen“.
- Hinweise `<feld-id>-hinweis` (nur wenn es etwas zu sagen gibt), Zähler `<feld-id>-zaehler`
  (nur bei aktiver Zeichengrenze), beide in `aria-describedby`. Kein `maxlength`.
- Feld → Regel: `data-feld` (Regel-Feldname, z. B. `person.name`), `data-person` (Index ab 0).
  Beschriftungen tragen `data-beschriftung`/`data-text`; „(optional)“ und `required` setzt
  `aktualisiereZustand()` aus den Pflichtangaben (bedingung gruppe zählt nur bei Gruppe).
- Überschriften: studierende h1/h2 und setzt `document.title`; vorschau h3/h4 (unter der h2
  der index.html) und lässt den Titel der Editor-Seite in Ruhe.
- Statusbereich: nimmt `#statusmeldung` der Seite, legt ihn sonst beim Start leer an
  (`role="status"`, Klasse `visuell-versteckt` aus formular.css). Ansagen: erst leeren, nach
  100 ms schreiben (damit gleiche Meldung erneut angesagt wird).

### Wirkung der Regeln (nur aktive)
- Pflichtangabe → `required`, sonst „(optional)“ im Label/legend (für alle Felder, damit der
  Satz „Alle Felder sind Pflichtfelder, außer …“ immer stimmt). **Zusatzfelder erscheinen nur
  mit aktiver Pflichtangabe** (Vorgabe des Users).
- Zeichengrenze → „Höchstens N Zeichen.“ im Hinweis + Zähler „123 von 700 Zeichen“, darüber
  „…, 50 zu viel“ (Text + Klasse `zaehler--zu-viel`). Mehrere Grenzen: die kleinste.
- Höchstanzahl → Grenze für „Person hinzufügen“, Hinweis „Eine Gruppe besteht aus 2 bis
  höchstens 3 Personen.“; ohne Regel keine Grenze.
- Format → `pattern="[0-9]{N}"`, `inputmode="numeric"`, Hinweis „6 Ziffern.“. Matrikelnummer
  hat `inputmode="numeric"` immer (B17), `pattern` nur mit Format-Regel.
- Eindeutigkeit → Satz im Personen-Hinweis („In einer Gruppe wählt jede Person einen anderen
  Schwerpunkt.“). Frist → Zeile im Kopf. bedingung gruppe → „Bei Gruppenarbeit: …“ im Hinweis.

### Verhalten
- Einzel (oder leer): Benotung und „Person hinzufügen“ versteckt. Gruppe: sichtbar, bei < 2
  Personen kommt Person 2 dazu (Ansage „Person 2 hinzugefügt.“, Fokus bleibt am Radio).
  Zurück auf Einzel löscht nichts (Personen und notenform bleiben, werden als Verstoß bzw.
  „entfällt“ geprüft).
- „Person n entfernen“ nur sichtbar, wenn mehr Personen als nötig (Einzel 1, Gruppe 2).
- Hinzufügen: Fokus auf neues Namensfeld, Ansage „Person n hinzugefügt.“. Am Maximum bleibt
  der Knopf aktiv, „Höchstens N Personen möglich.“ sichtbar daneben und im Statusbereich.
- Entfernen: Neuaufbau der Personen aus den Angaben (IDs/Beschriftungen neu durchnummeriert),
  Fokus auf „Person hinzufügen“, Ansage „Person n entfernt.“. **Ist der Knopf versteckt
  (Einzelarbeit): Fokus auf das Namensfeld der Person, die jetzt an derselben Stelle steht,
  bzw. der neuen letzten Person.** Grund: bleibt an derselben Stelle der Seite, kein Sprung;
  ein Namensfeld statt des nächsten Entfernen-Knopfs, damit doppeltes Drücken nicht
  versehentlich noch eine Person löscht.
- Zähler sofort sichtbar; Ansage „Problem: 650 von 700 Zeichen“ (Personen: „Person 2, Name: …“)
  erst nach 1 s Tipp-Pause; verlässt man das Feld vorher, entfällt die Ansage.

## Formular (Stufe 2, Teil 2): Prüfung, Fehler, Absenden, Entwurf

### Aufbau (Reihenfolge in `div.expose`)
Kopf → `section.entwurf` („Entwurf“) → `#fehleruebersicht` (**nur im DOM, solange nötig**) →
`form` → `section.pruefung` („Prüfung“). Überschriften wie gehabt: studierende h2, vorschau h4.
Neue IDs: `entwurf-titel`, `entwurf-datei`, `entwurf-datei-hinweis`, `entwurf-datei-fehler`,
`entwurf-meldung`, `entwurf-hinweise`, `fehleruebersicht`, `fehleruebersicht-titel`,
`absenden-meldung`, `pruefung-titel`, `fortschritt-text`, `personen-fehler`, `<feld-id>-fehler`,
`arbeitsform-fehler`, `notenform-fehler` (für die Editor-Stufe: Kollisionen vermeiden).

### Prüfübersicht und Fortschritt
- `ul.pruefliste`, ein `li` je aktiver Regel in Regelsatz-Reihenfolge: Symbol (`aria-hidden`,
  ✓ ○ ✗ ! –), Statuswort (erfüllt, offen, verletzt, Hinweis, entfällt) mit unsichtbarem „:“,
  Bezeichnung, bei nicht erfüllt „Soll: … Ist: …“. **Entfällt:** nur „gilt nur bei
  Gruppenarbeit“ (kein Soll). **Hinweis:** zusätzlich die Meldung (Hinweise erscheinen nie am Feld).
- Farben nur zusätzlich (Klasse `pruefpunkt--<status>`, Variable `--farbe`): grün #19692c,
  neutral #1a1a1a, rot #b3261e, orange #a04b00, grau #6b6b6b (alle ≥ 5,3:1).
- **Keine Live-Region**, wird bei jeder Eingabe neu gezeichnet.
- Fortschritt: inline-SVG `role="img"` `aria-labelledby="fortschritt-text"`, Rahmen als CSS-Border
  (#6b6b6b), Füllung `rect` mit Breite in % (#0b57d0); `forced-colors` → CanvasText.
  Text „5 von 12 Regeln erfüllt, 1 Hinweis“, bei relevant 0 „Keine Regeln zu prüfen“.

### Fehler am Feld (erst wenn `abgesendet`)
- Nur Status **verletzt**. Text T = „<Feldbezug>: <Meldung(en)>“; am Feld „**Fehler** im Feld T“
  (Stufe 3, Wunsch User: flüssiger als „Fehler: Zweck: …“), bei der Gruppengröße „**Fehler** bei
  den Personen: …“; in der Fehlerübersicht genau T als Link. Feldbezug: Label/legend
  (`data-text`), bei Personen „Name von Person n“. Grund: Regelsatz-Meldungen sind teils gleich
  („Kürzen Sie den Text …“ bei Problem und Zweck), ohne Bezug gäbe es gleichlautende Links.
  `fuelleFehlertext(absatz, text, einleitung)`; ohne einleitung (Entwurf laden) weiter „Fehler: …“.
- Mehrere Regeln am selben Feld → ein Absatz, Meldungen mit Leerzeichen verbunden.
- Absatz zwischen Beschriftung/Hinweis und Feld (`feld.before`), bei Radiogruppen nach der
  legend. `aria-describedby`: Hinweis, Fehler, Zähler. Fehler-IDs enden immer auf `-fehler`
  (setzeFehlerVerweise erkennt sie daran). `aria-errormessage` wird nicht benutzt.
- **Gruppengröße (zu viele):** einmal `personen-fehler` nach dem Personen-Hinweis; die fieldsets
  der überzähligen Personen verweisen per aria-describedby darauf; kein aria-invalid (kein Feld
  ist falsch); Link zum Namen der ersten überzähligen Person. Zu wenige → Radiogruppe Arbeitsform.
- **Eindeutigkeit:** Fehler an allen beteiligten Feldern (z. B. beide Schwerpunkt-Selects).
- Regel mit verstecktem/fehlendem Feld: Eintrag „<Bezeichnung>: <Meldung>“ **ohne Link** am Ende
  der Übersicht. Seit Stufe 3 nur noch Absicherung (Benotung ohne Bedingung ist ungültig).

### Absenden und Fehlerübersicht
- Submit → `abgesendet = true` → prüfen. kannErzeugen false: Übersicht direkt vor dem `form`,
  h2 „Es gibt n Fehlerstellen“/„1 Fehlerstelle“ (Stufe 3: gezählt werden Links/Stellen, nicht
  Regeln; gleicher Schwerpunkt = 2 Stellen) (`tabindex="-1"`, Fokus), Liste in Formularreihenfolge.
  Link-Klick: Beschriftung (bei Radios/Personen die legend) per scrollIntoView sichtbar, dann
  `focus({preventScroll})` im Feld.
- Übersicht und Feldfehler **aktualisieren sich live**; ist alles behoben, verschwindet die
  Übersicht und der Titel wird zurückgesetzt (ohne Ansage).
- Seitentitel „Fehler: Exposé erstellen – …“ nur im Modus **studierende** (aktualisiereTitel);
  die Vorschau lässt den Titel der Editor-Seite in Ruhe (wie bei den Überschriften, Teil 1).
- Alles erfüllt: „Alle verbindlichen Vorgaben sind erfüllt.“ (+ „Bitte beachten Sie den
  Hinweis in der Prüfung.“) im Statusbereich **und sichtbar** in `#absenden-meldung`.
  **Platzhalter**, bis Druckansicht/PDF kommen.

### Entwurf
- „Entwurf speichern“: Blob + createObjectURL + verstecktes `a download`, Name
  `expose-entwurf_JJJJ-MM-TT.json` (Ortszeit), Inhalt `{format, version 1, gespeichertAm (ISO),
  regelsatzTitel, angaben}`; revoke nach 5 s. Status und sichtbar: „Entwurf gespeichert.“
- „Entwurf laden“: **natives** `input type="file"` mit `label` und Hinweis (`accept=".json,
  application/json"`), Tastatur und Screenreader ohne Nachbau. `file.text()` → JSON.parse →
  pruefeEntwurf. Danach wird das Feld geleert, damit dieselbe Datei erneut gewählt werden kann.
- Ungültig: „Fehler: Diese Datei ist kein Exposé-Entwurf. Wählen Sie eine JSON-Datei, die Sie mit
  „Entwurf speichern“ erstellt haben.“ vor dem Feld, aria-invalid, Ansage. Neuere Version: Text
  von pruefeEntwurf. Formular bleibt unverändert.
- Gültig: Angaben ersetzen (steht im Hinweis am Feld), Schwerpunkte außerhalb des Katalogs → null,
  Gruppe mit < 2 Personen → leere Person dazu, `abgesendet = false`, Neuaufbau (Fokus bleibt auf
  dem Dateifeld), sichtbare Hinweisliste (anderer regelsatzTitel, Schwerpunkt zurückgesetzt,
  zu viele Personen) und Ansage „Entwurf vom TT.MM.JJJJ geladen.“ + Hinweise. Ohne
  gespeichertAm: „Entwurf geladen.“ Zu viele Personen werden geladen, in der Prüfung „offen“,
  nach dem Absenden „verletzt“.
- Nichts im Browser gespeichert (kein localStorage, keine Cookies).

### Tests (Stufe 3)
- **Lokaler Server ging in dieser Session nicht:** `python3 -m http.server` wurde vom
  Auto-Modus-Klassifikator abgelehnt. Deshalb laufen alle Testseiten jetzt per `file://` in
  Headless Chrome; der Regelsatz kommt als `regeln-daten.js` (`REGELN_TEXT`) eingebettet, fetch
  wird im Test durch einen Stub ersetzt. Echter fetch-Fehler unter file:// wird mit einer Kopie
  der index.html geprüft.
- Scratchpad: `test-editor.html` 181, `test-ladefehler.html` 20, `test-echt.html` 2, Regression
  `test-studierende.html` 130 und `test-vorschau.html` 19 (Texte an Stufe 3 angepasst), Node
  `test-stufe1.js` 91 (zwei veraltete Muster aus Stufe 1 korrigiert, Benotungs-Regel ergänzt),
  `test-stufe2.js` 23. Alles bestanden (05.12.2026).
- Erzeugtes DOM (Zustand mit 12 Feldfehlern, 3 Fehlerübersichten, Importfehler, Rückfrage,
  Ladefehler) mit Nu Html Checker: gültig, keine Warnungen. Bildschirmfotos breit/schmal geprüft.
- Achtung: `kontrast.py` braucht Farben mit `#` (`kontrast.py "#4d4d4d" "#f2f2f2"`). Headless-
  Screenshots mit `--virtual-time-budget` waren bei schmalen Fenstern leer, ohne gehen sie.

### Tests (Stufe 2, Teil 2)
- Scratchpad (nicht im Repo): Testseiten `test-studierende.html` (130 Prüfungen) und
  `test-vorschau.html` (19), Headless Chrome über `python3 -m http.server` mit Symlinks auf
  js/css/data, `--dump-dom --virtual-time-budget`. Alles bestanden (05.12.2026), dreimal stabil.
- **Achtung Testtechnik:** Echtes Datei-Lesen (`File.text()`) verträgt sich nicht mit der
  virtuellen Zeit von Headless Chrome (Ergebnisse kamen eine Datei zu spät). Im Test liefert ein
  Stub von `Blob.prototype.text` den Inhalt aus dem Speicher; `input.files` wird per
  DataTransfer gesetzt. Echtes Laden im Browser einmal von Hand testen.
- Erzeugtes DOM (Anfangszustand index.html, Endzustände mit Fehlern/Hinweisen/4 Personen):
  Nu Html Checker gültig. Kontraste mit kontrast.py geprüft.
- `/barrierefreiheit-pruefen`: keine Verstöße (Hinweise siehe Offen).

### Tests (Stufe 2, Teil 1)
- Im Scratchpad: Node-Test pruefung.js (23 Prüfungen: lesbare Meldungen, Kommas, Regression)
  und eine Testseite, die Headless Chrome über `python3 -m http.server` lädt
  (`--dump-dom --virtual-time-budget`), 102 Prüfungen bestanden (05.12.2026): IDs, Attribute,
  Hinweise, Zähler, Ansagen mit Zeitverzug, Gruppe/Einzel, Hinzufügen/Maximum/Entfernen mit
  Fokus, Regeländerung ohne Datenverlust, IDs eindeutig, `label for`/`aria-describedby` gültig.
- Erzeugtes DOM (Vorschau und Zustand nach den Tests) mit Nu Html Checker: gültig.
- `/barrierefreiheit-pruefen`: keine Verstöße, 5 Hinweise (siehe Offen).

### Tests (Stufe 1)
- Node-Skript **im Scratchpad**, nicht im Repo: lädt `js/pruefung.js` per `vm` in einen leeren
  Kontext (beweist: kein document/window/fetch nötig) und `data/regeln.json`.
- 85 Prüfungen bestanden (05.12.2026): T1–T17 des Users, `regeln.json` gültig, Regelsatz-Fehler
  (fehlendes regeln, doppelte id, unbekannter typ, fehlendes Zusatzfeld, dazu 20 weitere),
  Entwurf-Fehler (falsches format, Regelsatz statt Entwurf, angaben kein Objekt, version fehlt),
  Normalisierung, Platzhalter, nur 5 globale Namen.
- Testdaten erkennbar ausgedacht („Testperson A Beispiel“, Matrikelnummern 000101–000199).
  Bei späteren Änderungen an pruefung.js die Tests wieder im Scratchpad nachbauen.

## Regel-Editor (Stufe 3)

### Seite und Start
- `index.html`: `main.arbeitsflaeche` mit `section.spalte-editor` (h2 „Regel-Editor“, `#editor`) und
  `section.spalte-vorschau` (h2 „Vorschau …“, Hinweis, `#vorschau`, gestrichelter Rahmen). Ab 72rem
  zwei Spalten, darunter (und bei 200 % Zoom) untereinander. Nichts fixiert/klebend (B22).
  Zwei Statusbereiche im HTML: `#statusmeldung` (Formular) und `#editor-statusmeldung` (Editor),
  damit sich die 100-ms-Timer der beiden Ansagen nicht gegenseitig löschen.
- `app.js`: `ladeStandard()` (fetch `data/regeln.json`, `cache: no-cache`) wirft Errors mit
  verständlichem Text: unter `file://` „direkt als Datei geöffnet … StackBlitz“, 404, anderer
  Status, kaputtes JSON. `beiAenderung(regelsatz)` startet beim ersten Mal `starteFormular`
  (modus vorschau), danach `aktualisiereRegelsatz`; `null` → „Keine Vorschau: …“.

### API von `js/editor.js` (IIFE, nur `starteEditor` global, kein fetch)
- `starteEditor(wurzel, { ladeStandard, beiAenderung })` → `{ gibRegelsatz() }` (für export.js).
- `zustand.regelsatz` ist **immer gültig**: jede Änderung läuft über `aendere(fn)` = an einer Kopie
  ausprobieren, `pruefeRegelsatz`, nur dann übernehmen + `beiAenderung(kopie)`. Ungültige Eingaben
  bleiben im Feld, stehen in `zustand.offen` (Feld-ID → Fehlertext) und werden nicht übernommen.
- Gespeichert wird nur die bereinigte Form (`bereinige`: nur bekannte Felder, getrimmt).
- **IDs:** alle mit `editor-` (keine Kollision mit dem Formular). Regeln `editor-r<k>-…`,
  Schwerpunkte `editor-s<k>-titel`; k = laufender Schlüssel, wird nie neu vergeben.
  `zustand.regelSchluessel` läuft parallel zu `regelsatz.regeln`.

### Aufbau
- Fest (bleibt bei Import/Zurücksetzen stehen, Fokus geht nicht verloren): Einleitung, Satz zu
  „(optional)“, `#editor-ladefehler` (tabindex -1, hidden), Abschnitt „Regelsatz speichern und
  laden“ (Export-Knopf, natives Dateifeld `#editor-import` mit label/Hinweis, Zurücksetzen).
- Neu aufgebaut aus dem Regelsatz: `form.editor-formular` (novalidate) mit „Allgemein“ (Titel),
  „Theorieschwerpunkte“ (fieldset, `ol`, je Zeile label „Schwerpunkt n“ + „Schwerpunkt n
  entfernen“, „Schwerpunkt hinzufügen“), „Regeln“ (h3 `editor-regeln-titel` tabindex -1) und
  danach `form#editor-neu` „Neue Regel anlegen“. Überschriften h3, Übersichten h4.
- **Regel = `details.regel`** (zugeklappt, nativ per Tastatur) mit `summary` (Bezeichnung, Kurztext
  „Problem: höchstens 700 Zeichen, blockiert“, „, abgeschaltet“ als Text) und `fieldset` mit
  visuell versteckter legend „Regel „…““ (B4): Art-Satz, Checkbox „Aktiv“, Bezeichnung, Parameter
  (max/laenge als `type=text inputmode=numeric pattern=[0-9]+`, datum als `type=date`), bei
  Pflicht auf Zusatzfeld Beschriftung + Art (Radios), Wirkung (Radios verletzt/hinweis), Meldung
  (Hinweis nennt erlaubte Platzhalter), Herkunft (optional), Knopf „Regel „…“ entfernen“.
- Feldbezug einer Regel ist nicht änderbar (für ein anderes Feld neue Regel anlegen); bedingung
  wird nur angezeigt („Gilt nur bei Gruppenarbeit“).

### Verhalten
- Texteingabe gültig → sofort übernommen (Vorschau baut neu auf, Eingaben dort bleiben).
  Ungültig → nicht übernommen; Fehler erscheint beim Verlassen (`change`) + Ansage „… Die Änderung
  wurde nicht übernommen.“; ist er sichtbar, passt er sich live an und verschwindet bei Korrektur.
- Fehlertext am Feld (**seit Stufe 4, Wunsch User: kürzer**): „**Fehler** bei „<Bezeichnung der Regel>“: …“,
  außerhalb von Regeln „Fehler bei „<Label>“: …“ (z. B. „Schwerpunkt 3“, „Formularfeld“). Der Text sagt
  selbst, welches Feld gemeint ist, wo es sonst unklar wäre („Entfernen Sie {datum} aus der Meldung, hier
  geht nur {max}.“). Absatz `<id>-fehler` zwischen Hinweis und Feld, aria-invalid + describedby.
  Grund für die Anführungszeichen: Ein Artikel („der Gruppengröße“) lässt sich aus beliebigen
  Bezeichnungen nicht zuverlässig bilden.
- Prüfungen: Titel/Bezeichnung/Meldung/Schwerpunkt-Titel/Beschriftung nicht leer; Zahl ganz, nur
  Ziffern, höchstens 9 Stellen, ab min (Zeichen/Ziffern 1, Personen 2); Datum vollständig;
  Meldung ohne Platzhalter, die der Typ nicht hat („Entfernen Sie {max}. …“).
- **Export:** Blob-Download `expose-regelsatz_<titel-kennung>_JJJJ-MM-TT.json`. Gibt es ungültige
  Eingaben, kein Export, sondern Übersicht `#editor-export-fehler` („Export nicht möglich: n
  Fehlerstellen“, Links, Fokus, Seitentitel „Fehler: “), verschwindet bei Korrektur live.
  Seit Stufe 4 gemeinsam mit der Datei für Studierende: `zeigeEingabeUebersicht(anlass)`, `ANLAESSE`
  auf Modulebene (nicht nach dem `return` in starteEditor, sonst TDZ), höchstens eine Übersicht.
- **Import:** file.text → JSON.parse → pruefeRegelsatz. Fehler: `div#editor-import-fehler.fehlertext`
  vor dem Feld („Fehler: Die Datei wurde nicht importiert. …“ + Liste, höchstens 10 Gründe),
  aria-invalid, Ansage, Regelsatz bleibt. Gültig: Editor neu, Meldung + Ansage, Fokus bleibt.
- **Zurücksetzen:** Rückfrage `#editor-rueckfrage` auf der Seite (kein confirm, B19), Fokus auf den
  Fragetext (tabindex -1), „Ja, zurücksetzen“/„Abbrechen“, Escape bricht ab, Fokus zurück auf den
  Knopf. Ja → ladeStandard erneut; Fehler → `#editor-ladefehler` mit Fokus, Regelsatz bleibt.
  Ohne Regelsatz heißt der Knopf „Standard-Regelsatz laden“ und lädt ohne Rückfrage.
- **Start-Ladefehler:** Box mit „Fehler: Der Standard-Regelsatz konnte nicht geladen werden.“, Grund,
  ggf. Liste von pruefeRegelsatz, Hinweis auf Import. Import funktioniert (auch unter file://).
  Die Box verschwindet beim nächsten erfolgreichen Laden/Import bzw. der nächsten Änderung.
- **Schwerpunkte:** neue Nummer = max + 1; Nummern bleiben beim Entfernen (Entwürfe passen weiter).
  Neue Zeile ohne Titel ist noch nicht im Regelsatz (steht in `offen`, blockiert Export). Der
  letzte Schwerpunkt mit Titel kann nicht weg: Knopf bleibt aktiv und erklärt es (B13).
  Fokus nach Entfernen: Titelfeld an derselben Stelle, sonst das vorige.
- **Regel entfernen:** Fokus auf die `summary` an derselben Stelle, sonst die vorige, ohne Regeln
  auf „Regeln“. Pflicht auf Zusatzfeld nimmt das Feld mit; hängen noch andere Regeln am Feld,
  erklärt der Knopf, dass die zuerst weg müssen (nichts verschwindet ungefragt).
- **Neue Regel:** Art (Pflichtangabe/Zeichengrenze), Formularfeld (Pflicht: Felder ohne jede
  Pflichtangabe + vorhandene Zusatzfelder ohne Pflicht + „Neues Feld anlegen“; Zeichengrenze: alle
  Textfelder inkl. Zusatzfelder), bei „Neues Feld“ Beschriftung + einzeilig/mehrzeilig, bei
  Zeichengrenze Höchstzahl, Bezeichnung und Meldung (vorgeschlagen, bis man selbst tippt:
  `data-vorschlag`), Wirkung, Herkunft. Fehler → Übersicht `#editor-neu-fehler` („Regel nicht
  angelegt: n Fehlerstellen“, Fokus, Titel „Fehler: “), danach live. Erfolg: Regel am Ende der
  Liste (aufgeklappt, Fokus auf ihre summary), Formular geleert, Ansage. IDs: `pflicht-<feld>`,
  `laenge-<feld>` (+ -2 …), Zusatzfeld-ID aus der Beschriftung (ä→ae …). Pflicht auf `notenform`
  bekommt automatisch `bedingung: "gruppe"`.

## Datei für Studierende (Stufe 4)

### Ablauf
- Editor: Abschnitt „Datei für Studierende“ (h3 `editor-studierende-titel`) **vor** „Regelsatz speichern
  und laden“, Knopf `#editor-studierende` (knopf-haupt, type=button) mit Hinweis
  `#editor-studierende-hinweis`, Meldung `#editor-studierende-meldung` (Klasse `erfolg` bzw. `fehlertext`
  mit „Fehler:“; bei Fehler zusätzlich im aria-describedby des Knopfs).
- Klick: kein Regelsatz → Erklärung; ungültige Eingaben (`zustand.offen`) → Übersicht
  `#editor-studierende-fehler` „Datei nicht erstellt: n Fehlerstellen“ direkt nach dem Knopf (wie Export);
  läuft schon eine Erstellung → „Die Datei wird gerade erstellt.“; sonst `opt.studierendenDatei(kopie)`.
- `starteEditor(…, { studierendenDatei })` ist optional (ohne Option kein Abschnitt); app.js übergibt
  `erstelleStudierendenDatei` aus export.js. Name: `expose-formular_<titel-kennung>_JJJJ-MM-TT.html`.

### API von `js/export.js` (IIFE, global nur diese 2 Namen)
- `erstelleStudierendenDatei(regelsatz)` → Promise `{ name }`: holt `css/formular.css`, `css/druck.css`,
  `js/pruefung.js`, `js/formular.js` per **fetch** (`cache: no-cache`), baut, lädt herunter (Blob, revoke
  nach 5 s). Fehler mit Text: unter file:// „Die App wurde direkt als Datei geöffnet …“, 404, anderer
  Status, Antwort beginnt mit `<` (Server liefert HTML statt Datei) → „fehlt“.
- `baueStudierendenDatei(regelsatz, quellen, { musterPdf })` → HTML-Text, ohne fetch (testbar).
  Ungültiger Regelsatz / fehlende Quelle / kein Base64 → TypeError.

### Aufbau der erzeugten Datei
- `<!DOCTYPE html>`, `lang="de"`, `<title>Exposé erstellen – <Titel></title>`, Kommentar mit Erstelldatum,
  `<style data-quelle="css/formular.css">`, `<style media="print" data-quelle="css/druck.css">`.
- `body.studierenden-seite` (Stil in formular.css) → `main#formular-wurzel` mit `<noscript>` (h1 + „**Fehler:**
  Dieses Formular braucht JavaScript …“) und `#statusmeldung` (role=status, B12).
- Danach `<script type="application/json" id="regelsatz-daten">` (JSON, `<` als `\u003c`), optional
  `<script type="text/plain" id="muster-pdf-daten" data-dateiname>` (Base64, 76 Zeichen/Zeile), dann
  pruefung.js, formular.js (je `data-quelle`) und das Startskript.
- Einbetten: `</script` → `<\/script`, `<!--` → `<\x21--` (JS), `</style` → `<\/style` (CSS). Die Quellen
  enthalten das derzeit nicht, getestet wird es trotzdem.
- **Startskript** = `startDerStudierendenDatei` in export.js, per `toString()` eingebettet (darf nichts
  von außerhalb der Funktion nutzen). Regelsatz fehlt/JSON kaputt/`pruefeRegelsatz` ungültig/
  starteFormular fehlt oder wirft → statt Formular `div.expose` mit h1 „Die Datei ist beschädigt“,
  „**Fehler:** … beschädigt oder unvollständig“, „Bitten Sie Ihre Lehrperson um eine neue Datei …“,
  Titel „Fehler: Datei beschädigt – Exposé-Check“.
- **Muster-PDF (vorbereitet):** Gibt es den Block `muster-pdf-daten`, macht das Startskript daraus eine
  Blob-Adresse (`application/pdf`) und übergibt sie als `musterPdfUrl` an starteFormular (sonst `null`).
  Für die PDF-Stufe bleibt: PDF-Datei in `assets/`, in export.js mitholen (fetch → arrayBuffer → Base64)
  und `{ musterPdf }` an baueStudierendenDatei geben, in formular.js anzeigen/verlinken.

### Tests (Stufe 4), Scratchpad, 05.12.2026
- Stufe-3-Tests übernommen (Texte angepasst): `test-editor.html` 181, `test-ladefehler.html` 20,
  `test-echt.html` 3 (neu: echter file://-fetch beim Download erklärt), `test-studierende.html` 130,
  `test-vorschau.html` 19, Node 91 + 23. Neu `test-export.html` 65 (fetch-Stub liefert die echten
  Dateien aus `quellen-daten.js`, erzeugt von `baue_quellen.py`): Knopf, Dateiname, genau 4 Quellen,
  Quellen unverändert eingebettet, Regelsatz = Stand des Editors, keine externen Ressourcen, Blockade
  bei ungültigen Eingaben, Fehlertexte (file://, 404, 500, HTML), Doppelklick, Sonderzeichen im Titel,
  Muster-PDF-Block, TypeErrors.
- `baue_dateien.py` holt die erzeugten Dateien aus dem DOM-Abzug und testet sie **echt per file://**
  (ohne Stubs): Standard 14, Sonderzeichen 9, Muster-PDF 15 (Blob-Inhalt + Typ), entschärfter Code 10,
  4 beschädigte Varianten je 7. Keine Ressource geladen (`performance`), Entwurf speichern geht.
- Nu Html Checker: erzeugte Dateien und DOM-Zustände gültig, keine Warnungen. Ohne JavaScript per
  Firefox headless (`javascript.enabled=false` in user.js) fotografiert: noscript-Hinweis sichtbar.
  Chrome headless mit `--blink-settings=scriptEnabled=false` liefert weder DOM noch Bild.
- `/barrierefreiheit-pruefen`: keine Verstöße. Hinweis zu B13 (zweiter Klick nur angesagt) behoben.

## Werkzeuge

### Hook: Nu Html Checker
- `.claude/settings.json` → PostToolUse auf `Write|Edit|MultiEdit` →
  `.claude/hooks/nu-html-check.sh`. Prüft die geänderte Datei, wenn sie auf `.html`/`.htm`
  endet. Bei Fehlern **oder** Warnungen gibt er Exit 2 zurück, Claude sieht die Meldungen
  dann sofort und behebt sie.
- Aufruf auch direkt: `bash .claude/hooks/nu-html-check.sh datei.html …`
- `vnu.jar` liegt **außerhalb des Repos** unter `~/.cache/vnu/vnu.jar` (Version
  26.11.28). Ein anderer Ort geht über die Umgebungsvariable `VNU_JAR`. Neu laden mit:
  `gh release download latest --repo validator/validator --pattern vnu.jar --dir ~/.cache/vnu --clobber`
  `*.jar` steht zur Sicherheit in `.gitignore`.
- **Java:** Die aktuelle vnu.jar braucht **Java 17+**. Mit dem Standard-Java 11 des Users
  bricht sie mit `UnsupportedClassVersionError` ab. Das Skript nimmt deshalb unter macOS
  über `/usr/libexec/java_home -v 17+` das installierte JDK 17. Ein anderes Java geht über
  `VNU_JAVA`. Am System wurde nichts geändert.
- Getestet am 05.12.2026: Eine gültige Datei ergibt Exit 0. Eine kaputte Datei (Write-Tool)
  hat den Hook live ausgelöst und doppelte ID, fehlendes DOCTYPE/title/lang sowie einen
  `label for` ins Leere gemeldet.
- Einschränkung: HTML, das per Bash (sed, heredoc) geändert wird, löst den Hook **nicht**
  aus. HTML daher mit Write/Edit ändern oder das Skript von Hand aufrufen.

### Skill: `/barrierefreiheit-pruefen`
- Liegt **im Projekt** unter `.claude/skills/barrierefreiheit-pruefen/`, nicht global.
  Entscheidung des Users, weil er so wie der Hook im Repo nachvollziehbar ist.
- Prüft die Dateien der aktuellen Stufe (`scripts/geaenderte-dateien.sh`, Basis = Elternteil
  des ersten Commits mit „Stufe: N“), mit Argument `alle` das ganze Projekt, sonst
  übergebene Pfade. Per JS erzeugtes HTML wird mitgeprüft.
- Regeln B1–B20 vom User, **B21–B23 auf Wunsch des Users ergänzt** (WCAG-2.2-AA-Neuerungen):
  B21 Zielgröße 24 × 24 px (2.5.8), B22 Fokus nicht verdeckt (2.4.11), B23 Redundante
  Eingabe (3.3.7).
- `scripts/kontrast.py VG HG` berechnet das WCAG-Kontrastverhältnis.
- Bericht: pro Verstoß Datei:Zeile, Regel, WCAG-Kriterium, Problem, Behebung; ohne
  Verstöße der ausdrückliche Satz „Keine Verstöße gegen B1–B23 …“.

### Auto-Commit des Users (nicht im Repo)
- `.claude/settings.local.json` (gitignored) ruft `Coding David/werkzeuge/doku-hook.sh` auf.
  Nach jeder Antwort führt er `git add -A`, commit (Prompts, Modell, Zeile „Stufe: N“)
  und `git push origin HEAD` aus.
- Folge: **Alles im Projektordner landet im öffentlichen Repo.** Temporäres gehört in den
  Scratchpad, nie in den Projektordner.

## Repo und Links

- GitHub (öffentlich): https://github.com/Davidxlhr/expose-check, als `origin` eingetragen.
  Der Name war vorher eine Weiterleitung auf das private Repo `Davidxlhr/old_projects`
  (alter Prototyp). Der User hat bestätigt, den Namen neu zu vergeben. `old_projects`
  bleibt unverändert.
- **StackBlitz:** https://stackblitz.com/github/Davidxlhr/expose-check
  Funktioniert erst, wenn der erste Push durch ist. Noch einmal im Browser prüfen, ob
  StackBlitz das Projekt ohne package.json als statische Seite ausliefert.

## Entscheidungen

| Datum | Entscheidung | Warum |
|---|---|---|
| 05.12.2026 | Skripte als klassische `<script defer>`, nicht als ES-Module (`type="module"`). Vom User in Stufe 1 bestätigt. | `export.js` muss `pruefung.js`/`formular.js` in die Studierenden-Datei einbetten. `import`/`export` lassen sich nicht einfach inline einbetten, und Module laden unter `file://` nicht. |
| 05.12.2026 | `druck.css` per `<link media="print">` | Druckregeln stören die Bildschirmansicht nicht. Beim Export lässt sich die Datei als `@media print { … }` einbetten. |
| 05.12.2026 | Statusbereich `<div id="statusmeldung" role="status">` steht schon in `index.html` | B12: muss beim Laden im DOM sein. |
| 05.12.2026 | `section`s in `index.html` ohne `aria-labelledby` | B2: Überschriften reichen vorerst. Landmarks bei Bedarf später ergänzen. |
| 05.12.2026 | Skill im Projekt statt global; B21–B23 ergänzt; neues Repo trotz alter Weiterleitung | jeweils ausdrücklich vom User bestätigt |
| 05.12.2026 | pruefung.js als IIFE, nur die 5 Funktionen über `globalThis` sichtbar | keine Namenskonflikte mit den anderen klassischen Skripten; läuft auch in Node (Tests) |
| 05.12.2026 | Radio-IDs `arbeitsform-einzel/-gruppe`, `notenform-gruppennote/-einzelnoten` | User ließ die Wahl; Link auf erste Option wie im GOV.UK-Muster |
| 05.12.2026 | Format prüft getrimmt, Zeichengrenze zählt ungetrimmt | Leerzeichen am Rand der Matrikelnummer sollen keinen Formatfehler geben; Zeichenzahl soll zu dem passen, was das Textfeld zählt |
| 05.12.2026 | Zeichengrenze/Format nur auf Textfeldern, Eindeutigkeit nur auf person.* | alles andere ergibt fachlich keinen Sinn; pruefeRegelsatz meldet es |
| 05.12.2026 | Platzhalter ohne Wert für den Typ → Regelsatz ungültig | sonst sähen Studierende „{anzahl}“ im Text |
| 05.12.2026 | Formular hält Angaben im Objekt und erzeugt das HTML daraus; Regeländerung = Neuaufbau mit Fokus-Wiederherstellung | Eingaben überleben Regeländerungen und Umnummerieren ohne Sonderfälle |
| 05.12.2026 | Fokus nach Entfernen bei verstecktem „Person hinzufügen“: Namensfeld an derselben Stelle | siehe Formular/Verhalten |
| 05.12.2026 | „(optional)“ an jedem Feld ohne aktive Pflichtangabe, nicht nur am Projekttitel | sonst stimmt der Satz „Alle Felder sind Pflichtfelder …“ nicht, wenn Lehrende eine Pflicht abschalten |
| 05.12.2026 | Matrikelnummer immer `inputmode="numeric"`, `pattern` nur mit Format-Regel | B17 verlangt inputmode; pattern trägt die Regel |
| 05.12.2026 | Zähler-Ansage entfällt, wenn das Feld vor Ablauf der Sekunde verlassen wird | sonst redet der Screenreader in das nächste Feld hinein; der Zähler steht im aria-describedby |
| 05.12.2026 | Bei Wechsel auf Gruppe wird „Person 2 hinzugefügt.“ angesagt, Fokus bleibt am Radiobutton | Screenreader-Nutzende erfahren von der neuen Person, ohne aus der Auswahl gerissen zu werden |
| 05.12.2026 | Radiogruppen: `fieldset role="radiogroup"` trägt `aria-invalid` + `aria-describedby`, Radios ohne aria-invalid | aria-invalid an `radio` ist in ARIA 1.2 nicht erlaubt (Nu-Warnung); radiogroup ist die passende Rolle dafür, natives HTML kann den Zustand an der Gruppe nicht ausdrücken |
| 05.12.2026 | Fehlertext = „<Feld>: <Meldung>“, am Feld mit „Fehler:“ davor, in der Übersicht identisch als Link | gleichlautende Regel-Meldungen (Problem/Zweck, Personen) wären sonst als Links nicht unterscheidbar |
| 05.12.2026 | Gruppengröße beim Personenbereich, Eindeutigkeit an den beteiligten Feldern | bei zu vielen Personen ist kein Feld falsch; bei gleichem Schwerpunkt muss man eines der Felder ändern |
| 05.12.2026 | Fehlerübersicht und Feldfehler aktualisieren sich nach dem Absenden live, Übersicht verschwindet, wenn alles passt | keine veralteten Links auf behobene Felder; Vorgabe User: Fehler verschwinden bei Behebung |
| 05.12.2026 | Fehlerübersicht steht nur bei Bedarf im DOM (nicht `hidden`) | versteckte leere Überschrift → Nu-Warnung „Empty heading“ |
| 05.12.2026 | Seitentitel „Fehler: “ nur im Modus studierende | passt zur Teil-1-Entscheidung (Vorschau fasst die Editor-Seite nicht an) |
| 05.12.2026 | Prüfübersicht: bei „Hinweis“ auch die Meldung, bei „entfällt“ nur „gilt nur bei Gruppenarbeit“ | Hinweise erscheinen sonst nirgends mit Handlungsanweisung; „Soll“ ist bei entfällt sinnlos |
| 05.12.2026 | „Entwurf laden“ als sichtbares natives Dateifeld mit label (kein versteckter Input hinter einem Button) | B2: natives Element reicht, Tastatur/Screenreader ohne Nachbau |
| 05.12.2026 | Erfolgsmeldungen (Entwurf gespeichert/geladen, alles erfüllt) auch sichtbar, nicht nur im Statusbereich | Statusbereich ist visuell versteckt; Sehende sollen auch eine Rückmeldung bekommen |
| 05.12.2026 | Beim Laden: Gruppe mit < 2 Personen bekommt eine leere Person dazu | gleiche Regel wie im Formular, es wird nichts gelöscht |
| 05.12.2026 | Stufe 3: Benotung-Pflicht ohne `bedingung: "gruppe"` lehnt `pruefeRegelsatz` ab (nicht nur der Editor) | Import wird so mit derselben Regel geprüft; Vorgabe aus dem Skill-Hinweis |
| 05.12.2026 | Fehlertext „Fehler im Feld X: …“ / „Fehler bei den Personen: …“, Übersicht „n Fehlerstellen“ | Wunsch User (flüssiger; Zählung nach Stellen, nicht nach Regeln) |
| 05.12.2026 | Editor-Regeln als details/summary, zugeklappt | 14 Regeln mit je ~7 Feldern wären sonst unübersichtlich; nativ per Tastatur |
| 05.12.2026 | Feldbezug bestehender Regeln nicht änderbar, bedingung nur angezeigt; Bezeichnung änderbar | „Parameter“ = Zahlen/Datum; anderes Feld = neue Regel. Bezeichnung braucht man für neue Regeln ohnehin |
| 05.12.2026 | Gültige Eingaben sofort übernehmen, Fehler erst beim Verlassen zeigen (dann live) | Vorschau „sofort“; keine Fehlermeldungen mitten im Tippen (z. B. leeres Feld vor „700“) |
| 05.12.2026 | Export nur ohne ungültige Eingaben, sonst Fehlerübersicht | sonst fehlten Werte in der Datei, die im Editor zu sehen sind |
| 05.12.2026 | Schwerpunkt-Nummern bleiben beim Entfernen, neue = max + 1 | gespeicherte Entwürfe verweisen auf die Nummer |
| 05.12.2026 | Pflicht auf eigenem Zusatzfeld entfernen nimmt das Feld mit; blockiert, solange andere Regeln am Feld hängen | Feld ohne Pflicht wäre ohnehin unsichtbar; nichts verschwindet ungefragt |
| 05.12.2026 | Eigener Statusbereich `#editor-statusmeldung` | Formular und Editor leeren ihren Bereich vor jeder Ansage, sonst überschreiben sie sich |
| 05.12.2026 | Laden von data/regeln.json in app.js, Prüfen und Anzeigen im Editor | editor.js bleibt ohne fetch und testbar; B20 |
| 05.12.2026 | **Klassische Skripte bestätigt (Stufe 4):** pruefung.js/formular.js werden unverändert als `<script>` eingebettet und laufen per Doppelklick | Mit Modulen bräuchte die Datei import zwischen den Teilen; Module laden unter file:// nicht, inline müssten sie umgeschrieben werden |
| 05.12.2026 | Quelltexte holt export.js beim Klick per fetch von der App (kein Build, keine eingebaute Kopie) | eine Quelle, keine veraltete Kopie; CSS lässt sich unter file:// auch nicht über `cssRules` lesen. Folge: Download nur über HTTP (StackBlitz/Server), unter file:// verständliche Meldung |
| 05.12.2026 | Regelsatz als JSON-Datenblock, Startskript per `toString()` aus export.js | Datenblock lässt sich prüfen (Datei beschädigt?); Startskript bleibt echter, lesbarer Code |
| 05.12.2026 | Download-Knopf im Editor (editor.js), Bauen in export.js | dieselbe Fehlerübersicht wie beim Export ohne doppelten Code |
| 05.12.2026 | Ganzer Regelsatz in der Datei, auch abgeschaltete Regeln | gleich wie der Export; formular.js ignoriert inaktive Regeln |
| 05.12.2026 | Editor-Fehler „Fehler bei „<Regel>“: …“, Meldungen gekürzt | Wunsch User (vorher „Fehler im Feld <Label> der Regel „…“: …“ zu lang) |

## Stand

**Stufe 0 (Einrichtung), 05.12.2026: erledigt.**
Grundstruktur (index.html gültig laut Nu Html Checker, übrige Dateien nur Kopfkommentare),
README-Platzhalter, Hook (getestet), Skill, öffentliches Repo + origin, StackBlitz-Link.
Hinweis: Der Commit dieser Stufe (3fa4723) trägt „Stufe: ?“, weil im ersten Prompt keine
„Stufe <Zahl>“ stand. Für den Skill egal, er sucht nur den ersten Commit der aktuellen Stufe.

**Stufe 1 (Prüflogik), 05.12.2026: erledigt.**
`data/regeln.json` (Standard-Regelsatz wortgleich vom User), `js/pruefung.js` mit
pruefeExpose, pruefeRegelsatz, pruefeEntwurf, leereAngaben, meldungMitWerten. Alle Tests
bestanden (siehe oben). Keine Oberfläche, keine Testdateien im Repo.

**Stufe 2, Teil 1 (Formular: Aufbau und Verhalten), 05.12.2026: erledigt.**
pruefung.js: lesbare Typ-/Feld-/Parameternamen in Fehlermeldungen, Kommas statt Semikolons.
`js/formular.js`, `css/formular.css` neu; `app.js` lädt `data/regeln.json` per fetch und zeigt
die Vorschau in `#vorschau` der index.html; `#statusmeldung` hat jetzt `visuell-versteckt`.
Ansehen: im Projektordner `python3 -m http.server 8000`, dann http://localhost:8000/.

**Stufe 2, Teil 2 (Prüfung, Fehler, Absenden, Entwurf), 05.12.2026: erledigt.**
Nur `js/formular.js` und `css/formular.css` geändert (pruefung.js unverändert). Prüfübersicht
mit Fortschritt-SVG, Fehler am Feld nach dem Absenden, Fehlerübersicht mit Fokus und Titel,
Entwurf speichern/laden. Alle Tests bestanden, Skill ohne Verstöße.

**Stufe 4 (Datei für Studierende), 05.12.2026: erledigt.**
Vorher: Editor-Meldungen gekürzt („Fehler bei „Gruppengröße“: Geben Sie eine Zahl ein, zum Beispiel 3.“,
Import/Ladefehler/Export-Texte kürzer). Neu `js/export.js`, Abschnitt „Datei für Studierende“ in editor.js,
app.js verbindet beide, CSS für die Seite der Datei (formular.css) und die Fehlermeldung (editor.css).
Tests und Skill siehe oben.

**Stufe 3 (Regel-Editor), 05.12.2026: erledigt.**
Vorher drei Korrekturen: Titel „Web Technologie – WS 2026“ und Herkunftsangaben in
`data/regeln.json` wörtlich vom User; Feldfehler „Fehler im Feld …“; Übersicht „n Fehlerstellen“.
Neu: `js/editor.js`, `css/editor.css`, `app.js` (Ladefehler), `index.html` (zwei Spalten, zweiter
Statusbereich), `pruefung.js` (Benotung nur mit Bedingung Gruppe). Tests und Skill siehe oben.
Skill-Befunde (behoben): B10 Import-Fehler ohne Behebungshinweis, B2 überflüssiges
aria-labelledby am Formular „Neue Regel“.

## Offen / Hinweise für später

- **Von Hand im Browser testen (Stufe 2, Teil 2):** echtes Entwurf laden/speichern in Chrome und
  Firefox (auch per Doppelklick-Datei, sobald export.js existiert), VoiceOver/NVDA: Ansage der
  Fehlertexte an der Radiogruppe (fieldset-Beschreibung wird nicht überall vorgelesen) und
  der Fehlerübersicht, 200 % Zoom der Prüfliste.
- **Druck-Stufe:** Absenden ohne Fehler zeigt nur „Alle verbindlichen Vorgaben sind erfüllt.“;
  hier kommt später die Druckansicht. Entwurf-Bereich, Fehlerübersicht, Prüfung und Knöpfe in
  druck.css ausblenden.
- **B10/Gruppengröße:** Die Meldung kommt aus dem Regelsatz („Eine Gruppe besteht aus 2 bis 3
  Personen …“) und nennt nicht, welche Person zu viel ist. Steht in der Prüfung (Ist: 4 Personen)
  und im Lade-Hinweis. Der Editor schlägt für neue Regeln Meldungen vor; für die Gruppengröße
  kann die Meldung im Editor geändert werden.
- Laden ersetzt die Angaben ohne Rückfrage (B19 verbietet confirm). Steht im Hinweis am Feld.
  Falls gewünscht: später „Rückgängig“ anbieten.
- Zusatzfeld-Werte aus einem Entwurf, die es im Regelsatz nicht gibt, bleiben unsichtbar in den
  Angaben (werden beim Speichern mitgeschrieben, nichts geht verloren).

- **Beim User nachgefragt (Stufe 1):** (1) Wofür ist `{anzahl}` gedacht? Kein Regeltyp hat
  einen Parameter `anzahl`; bis zur Antwort lehnt pruefeRegelsatz den Platzhalter ab.
  (2) Projekttitel ist im Standard-Regelsatz keine Pflichtangabe, nur längenbegrenzt. Absicht?
  (3) Die Frist 06.11.2026 ist heute (05.12.2026) schon vorbei, Studierende sähen sofort den Hinweis.
- **Druck/PDF-Stufe:** `notenform` bleibt bei Einzelarbeit in den Angaben (Entscheidung User:
  nie ungefragt löschen). Beim PDF nicht ausgeben, wenn keine Gruppenarbeit.
- **Erledigt in Stufe 3:** Pflichtangabe auf `notenform` sollte immer `bedingung: "gruppe"` haben,
  sonst ist bei Einzelarbeit ein verstecktes Feld Pflicht. Editor-IDs dürfen nicht mit den
  Formular-IDs kollidieren (`problem`, `zweck`, `projekttitel`, `person-…`, `zusatz-…`,
  `person-hinzufuegen`, `personen-hinweis`, `arbeitsform-…`, `notenform-…`).
  Für die Live-Vorschau den Rückgabewert von `starteFormular` (in app.js) nutzen.
- `autocomplete="name"` steht an allen Personen (Vorgabe User). Ab Person 2 nicht nötig,
  unschädlich.
- Skill-Basis: Vor dem ersten Commit einer neuen Stufe vergleicht das Skript mit der vorigen
  Stufe (prüft also etwas mehr). Unkritisch.

- **Erledigt in Stufe 3 (verständliche Meldung + Import geht):** fetch unter file://. `app.js` lädt `data/regeln.json` per fetch. Das klappt nur,
  wenn `index.html` über HTTP läuft (StackBlitz oder lokaler Server). Per Doppelklick
  blockieren Chrome und Firefox den fetch. Beim Anlegen von `regeln.json` entscheiden,
  ob es eine verständliche Fehlermeldung (B12) mit Hinweis auf StackBlitz gibt und ob
  die Lehrenden-App überhaupt per Doppelklick gehen muss.
- Die Studierenden-Datei entsteht erst zur Laufzeit im Browser. Der Hook sieht sie nicht. **Seit
  Stufe 4:** Beispieldateien im Scratchpad erzeugen (`test-export.html` → `baue_dateien.py`) und mit
  `nu-html-check.sh` prüfen. Bei jeder Änderung an formular.js/CSS wiederholen.
- StackBlitz-Link nach dem ersten Push einmal öffnen und prüfen.
- Optional: Der Nu Html Checker kann auch CSS prüfen (`--css`), bisher nicht eingerichtet.
- **Von Hand testen (Stufe 3):** echter Export/Import in Chrome und Firefox (Download-Dialog,
  Dateiauswahl), `input type="date"` mit Tastatur in beiden Browsern, VoiceOver/NVDA: summary der
  Regeln (Bezeichnung + Kurztext + „abgeschaltet“), Rückfrage beim Zurücksetzen, Ansage des
  Ladefehlers direkt nach dem Laden der Seite (manche Screenreader lesen Statusmeldungen so früh
  nicht vor; der Text steht aber sichtbar oben im Editor).
- Editor: Bei sehr vielen Regeln wäre „Alle aufklappen/zuklappen“ praktisch (nicht gebaut).
- **Von Hand testen (Stufe 4):** echten Download in Chrome und Firefox über StackBlitz, die Datei per
  Doppelklick öffnen (auch ohne Netz), darin Entwurf speichern/laden und „Exposé erzeugen“; Screenreader:
  Meldung „Die Datei ist beschädigt“ beim Öffnen (kein Fokus gesetzt, steht als h1 oben).
- **Einschränkung:** Per Doppelklick geöffnete App kann die Datei für Studierende nicht erstellen (fetch
  unter file://), sie erklärt das. Falls das nötig wird: Quelltexte zusätzlich als JS-Datei bereitstellen
  (bräuchte einen Build-Schritt oder doppelte Pflege, deshalb nicht gemacht).
- Muster-PDF unter file:// als Blob-Adresse öffnen: in der PDF-Stufe in beiden Browsern prüfen.
- `gibRegelsatz()` des Editors wird von export.js nicht gebraucht (Editor übergibt die Kopie selbst).
