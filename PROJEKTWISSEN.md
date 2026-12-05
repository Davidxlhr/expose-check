# PROJEKTWISSEN – Exposé-Check

Gedächtnis für Claude über Sessions hinweg. **Am Anfang jeder Aufgabe zuerst lesen,
vor dem Abschluss aktualisieren** (was gemacht, was entschieden und warum, was offen).
Die README.md ist etwas anderes, nämlich die spätere Kurzanleitung für Lehrende.

## Projekt in Kürze

- Seminararbeit im Modul Web Technologie, Schwerpunkt **semantisches HTML und Formulare**,
  Barrierefreiheit nach **WCAG 2.2 AA**. Das gilt für alles, auch wenn es nicht dabeisteht.
- **Lehrende** stellen in `index.html` (Regel-Editor + Formular-Vorschau) formale Vorgaben
  für Exposés ein, z. B. höchstens 3 Personen pro Gruppe oder Problembeschreibung höchstens
  400 Zeichen. Daraus laden sie **eine einzige HTML-Datei** herunter.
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
css/druck.css           Druckansicht (nur das Exposé, ½ A4, randlos ohne Kopf-/Fußzeilen), media="print"
assets/muster-expose.pdf  Muster-Exposé = Druck von Beispiel_korrekt.json (Stufe 6)
Beispiele/              Beispiel_korrekt.json, Beispiel_fehlerhaft.json (Entwürfe zum Ausprobieren, nicht Teil der App)
.nojekyll               leer: GitHub Pages liefert die Dateien ohne Jekyll-Build unverändert aus
README.md               Anleitung für Lehrende (Stufe 6)
PROJEKTWISSEN.md        diese Datei
.claude/settings.json   Projekt-Hook (Nu Html Checker), versioniert
.claude/hooks/nu-html-check.sh
.claude/skills/barrierefreiheit-pruefen/   Skill B1–B23, versioniert
```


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
  `musterPdfUrl` (seit Stufe 6): App `assets/muster-expose.pdf`, Datei für Studierende Blob-Adresse.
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
  **Seit Stufe 5** folgt darauf die Druckansicht (siehe unten).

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
  verständlichem Text: unter `file://` „direkt als Datei geöffnet … unter https://davidxlhr.github.io/expose-check/“, 404, anderer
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
- **Muster-PDF (seit Stufe 6 eingebaut):** Gibt es den Block `muster-pdf-daten`, macht das Startskript daraus eine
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

## Druckansicht (Stufe 5)

### Ablauf (formular.js)
- Vor dem Knopf „Exposé erzeugen“ steht `p#absenden-hinweis.hinweis` („Prüft Ihre Angaben. Passt alles, öffnet
  sich die Druckfunktion Ihres Browsers. Wählen Sie dort als Ziel „Als PDF speichern“.“), am Knopf per
  aria-describedby. Der PDF-Hinweis im Kopf bleibt.
- Absenden mit kannErzeugen: `druckansicht()` baut `article.druckansicht` (am Ende von `div.expose`, alte
  wird ersetzt), `teile.druckStand` = JSON der Angaben, Meldung sichtbar + Ansage („Alle verbindlichen Vorgaben
  sind erfüllt. [Hinweis] Wählen Sie im Druckdialog „Als PDF speichern“. Hat er sich nicht geöffnet, klicken Sie
  erneut auf „Exposé erzeugen“.“), dann `drucken()` → `window.print()`. Fokus bleibt auf dem Knopf.
- Nur studierende: Seitentitel während des Druckens „Exposé – <Projekttitel>“ (sonst Namen, sonst Regelsatz),
  weil Browser ihn als PDF-Dateinamen vorschlagen; `afterprint` (once) bzw. die nächste Prüfung setzen ihn zurück.
  Die Vorschau lässt den Titel der Editor-Seite in Ruhe.
- `pruefen()` verwirft die Druckansicht (und leert die Meldung), sobald sich die Angaben vom druckStand
  unterscheiden. aufbauen() setzt `teile.druck = null` (Neuaufbau entfernt sie ohnehin). So wird nie ein
  veraltetes oder ungültiges Exposé gedruckt.
- Nur studierende: `p.druck-leer` („Es wurde noch kein Exposé erzeugt …“), wird gedruckt, wenn jemand die Seite
  ohne erzeugtes Exposé druckt. In der App wird ohne Exposé die Seite normal gedruckt (Editor druckbar).

### Inhalt (`article.druckansicht aria-labelledby="druck-titel"`)
- `header.druck-kopf`: `p.druck-rubrik` („Exposé · <Regelsatz-Titel>“, ohne Projekttitel nur der Regelsatz-Titel),
  Überschrift `#druck-titel` = Projekttitel bzw. „Exposé“ (Ebene wie das Formular: studierende h2, Vorschau h4;
  kein h1, weil der Nu Html Checker vor h1 in article warnt).
- `dl.druck-eckdaten` (dt/dd in div): Arbeitsform, Benotung **nur bei Gruppenarbeit** (bleibt bei Einzelarbeit in den
  Angaben, wird nicht gedruckt), „Erstellt am“ mit `time datetime`. Leere Arbeitsform wird weggelassen.
- `table.druck-personen`: caption „Person“/„Personen“, th scope=col Name | Matrikelnummer | Theorieschwerpunkt
  („8: Titel“), getrimmt, leer → „keine Angabe“ (nur möglich, wenn die Pflichtregel aus ist).
- `section.druck-abschnitt` je Problem, Zweck und sichtbarem Zusatzfeld (Label als Überschrift h3/h5), leere fallen weg.
  Text: Leerzeilen trennen Absätze (eigene `p.druck-text`), einfache Umbrüche bleiben (`white-space: pre-line`),
  Leerzeichen am Zeilenende und am Rand des Textes fallen weg.

### CSS
- formular.css: `@media screen { .druckansicht, .druck-leer { display: none } }`.
- druck.css: `@page { size: A4 portrait; margin: 15mm 18mm }`. Mit `:has()` wird alles ausgeblendet, was weder
  das Exposé ist, noch darin liegt, noch es enthält; die Behälter darum (main, div.expose, App-Spalten mit
  Grid und Rahmen) verlieren Rand, Breite und Layout. Exposé: **Arial 10 pt**, Zeilenhöhe 1,3, Titel 12 pt,
  Rubrik 9 pt #4d4d4d, Tabelle 9,5 pt, Linien Schwarz/#6b6b6b. Arial, weil es auf Windows/macOS/Linux
  (Liberation Sans) gleich breit ist; system-ui wäre überall eine andere Schrift und anders lang.

### Halbe Seite und Zeichengrenzen (Wunsch User: höchstens ½ DIN-A4)
- Gemessen wird der Inhalt ab Blattoberkante, Grenze 148,5 mm (oberer Rand 15 mm inklusive).
- Worst Case im Test: Gruppe mit 3 Personen, lange Namen (~40 Zeichen), die längsten Schwerpunkte (8, 5, 4,
  brechen in der Tabelle um), Projekttitel 150 Zeichen, Benotung, Problem und Zweck voll bis zur Grenze.
- Ergebnis (Chrome / Firefox, mm Inhaltsende):
  | Grenze | Fließtext | 2 Absätze je Text | 3 Absätze je Text |
  |---|---|---|---|
  | 700 (Start) | 168 | – | 192 |
  | 500 / 450 | 143 / 143 | 155 / 155 | 158 |
  | **400** | **134 / 134** | **137 / 136** | 158 / 157 |
  Ohne Projekttitel 129, Einzelarbeit 114. Titel 150 passt bei 12 pt in 2 Zeilen (100/120 gleich hoch).
- **Entscheidung: Problem und Zweck je 400 Zeichen, Projekttitel bleibt 150** (Meldungen/Herkunft unverändert).
  400 lässt bei Fließtext und 2 Absätzen ≥ 11,8 mm (gut 2 Zeilen) Luft, auch für Texte mit breiteren Zeichen.
  Die Höhe springt in ganzen Zeilen (~100 Zeichen pro Zeile), darum ändert z. B. 450 statt 500 nichts.
- **Grenzen der Garantie:** Zeichengrenzen begrenzen keine Zeilen. Viele Absätze/Zeilenumbrüche (ab 3 Absätzen
  je Text), sehr lange Namen oder Zusatzfelder (eigene Regeln der Lehrenden) können über die halbe Seite gehen.
  Es gibt keine Prüfung der Druckhöhe (siehe Offen).

### Tests (Stufe 5), Scratchpad, 05.12.2026
- Die alten Testseiten waren nicht mehr im Scratchpad (neue Session); neu mit **DevTools-Protokoll** statt
  `--dump-dom`: `cdp.mjs` (Headless Chrome mit `--remote-debugging-port`, Node 22 hat WebSocket eingebaut),
  `baue-datei.mjs` (baut die Datei für Studierende mit `baueStudierendenDatei` in Node per `vm`),
  `ausfuellen.mjs` (Testdaten), `messe.py` (PyMuPDF: Inhaltsende in mm, weiße Flächen ignoriert).
- `drucktest.mjs` (Chrome, `Page.printToPDF` mit `preferCSSPageSize`) und `drucktest-firefox.mjs` (Firefox 161
  headless über **WebDriver BiDi** `browsingContext.print`, Ränder wie @page): Ergebnisse siehe Tabelle oben.
- `test-stufe5.mjs` 78 Prüfungen bestanden: Hinweis/aria-describedby, Fehlerfall ohne Druck (Fokus, Titel
  „Fehler:“), Druckansicht/Inhalt/Überschriften/Tabelle, print einmal, Ansage, Titel und afterprint, Verwerfen
  bei Text/Auswahl/Person entfernen, Maximum ändert nichts, Absätze/Umbrüche, ohne Titel, Einzelarbeit ohne
  Benotung, Zusatzfeld, Sichtbarkeit am Bildschirm und im Druck (`Emulation.setEmulatedMedia`), App-Vorschau
  (index.html per file://, fetch per `Page.addScriptToEvaluateOnNewDocument` gestubbt): h4/h5, Titel bleibt,
  Editor im Druck unsichtbar, App-PDF 1 Seite, 136,7 mm.
- `test-pages.mjs` 11 Prüfungen gegen GitHub Pages (Stand Stufe 4) und lokal gegen den neuen Code: Regeln
  geladen, keine JS-Fehler, Download echt in den Scratchpad, Datei per file:// startet.
- Nu Html Checker: erzeugte Dateien (Standard, mit Zusatzfeld), DOM-Abzüge mit Druckansicht (studierende,
  Zusatzfeld, App) und index.html gültig, keine Warnungen. Kontraste der Druckfarben mit kontrast.py.
- **Achtung Testtechnik:** Ein per JS ausgelöstes `click()` setzt in Chrome keinen Fokus. Vor `printToPDF` die
  Medien-Emulation zurücksetzen (`media: ''`), sonst druckt Chrome mit den Bildschirmregeln (9 Seiten Letter).
  Hängt ein Headless-Chrome noch auf dem Port, antwortet der neue nicht: vorher `pkill -f scratchpad/profil-`.
- `/barrierefreiheit-pruefen`: keine Verstöße, 4 Hinweise (siehe Offen).

## Muster-Exposé, Beispiele, Kopf-/Fußzeilen, README (Stufe 6)

### Kopf- und Fußzeilen der Browser (Dateipfad im PDF)
- Getestet: Chrome (`printToPDF` mit `displayHeaderFooter: true`) und **Firefox auf dem echten Druckweg** (stilles
  `window.print()` nach „Mozilla Save to PDF“, Prefs `print.always_print_silent`, `print_printer`,
  `print.printer_Mozilla_Save_to_PDF.print_to_file/print_to_filename`, Kopf-/Fußzeilen auf Standard). Bei
  `@page`-Rand 15 mm drucken beide Datum, Titel, `file:///…`-Pfad und Seitenzahl; bei Rand 0 **beide nichts**.
- Umsetzung druck.css: `@page expose { size: A4; margin: 0 }`, `body:has(.druckansicht), body:has(.druck-leer)
  { page: expose }`, Exposé und druck-leer bekommen `padding: 15mm 18mm` + `box-decoration-break: clone`.
  Ohne Exposé (App: Editor drucken) bleibt der normale Rand.
- **Achtung:** `page: expose` am article statt an body ergab in Firefox eine leere 2. Seite mit normalem Rand
  (und damit wieder Kopf-/Fußzeile mit Pfad). Im Minimalbeispiel trat das nicht auf, nur in der echten Datei.
- Messung danach unverändert: Worst Case (3 Personen, lange Namen, Titel 150, 2 × 400 Zeichen in 2 Absätzen)
  Chrome 136,5 mm, Firefox (A4) 136,3 mm, je 1 Seite; Inhalt beginnt bei 15 mm oben / 18 mm links wie vorher.
  Firefox still druckt im leeren Profil auf US-Letter: für Messungen `print_paper_id` iso_a4, Einheit 1 (mm),
  `print_paper_width/height` "210.0"/"297.0" setzen.
- Hinweis am Knopf: „… Wählen Sie dort als Ziel „Als PDF speichern“ und lassen Sie die Ränder auf „Standard“.“
  Nur wer im Dialog eigene Ränder wählt, bekommt die Kopf-/Fußzeilen zurück (steht auch in der README).

### Beispiele (`Beispiele/`, Format wie „Entwurf speichern“, gespeichertAm 05.12.2026)
- **Beispiel_korrekt.json:** Gruppe, Gruppennote, „Mensaplan mit Allergenfilter: eine barrierefreie Web-Anwendung
  für den Speiseplan“, Problem 327 / Zweck 335 Zeichen (je 2 Absätze), Erika Mustermann 000123 (Schwerpunkt 6),
  Max Mustermann 000187 (7). 13 von 14 erfüllt, nur der Frist-Hinweis (06.11.2026 vorbei).
- **Beispiel_fehlerhaft.json:** „Lernplatz-Finder für die Hochschulbibliothek“, 4 Personen (Anna/Ben/Clara/David
  Beispiel), Ben `0001152` (7 Ziffern, Tippfehler von 000115), Ben und Clara Schwerpunkt 2, notenform leer,
  Problem 443 Zeichen. Genau 5 Regeln verletzt, nach dem Absenden „Es gibt 6 Fehlerstellen“ (Schwerpunkt = 2 Stellen).
  Beim Laden Hinweis „4 Personen, erlaubt sind höchstens 3“.
- Namen erkennbar ausgedacht (Mustermann/Beispiel), Matrikelnummern 000101–000199.

### Muster-PDF (`assets/muster-expose.pdf`, 120 KB)
- Entstanden wie bei den Studierenden: Datei für Studierende (ohne PDF) per file:// in Headless Chrome, Beispiel über
  das echte Dateifeld (`DOM.setFileInputFiles`) geladen, „Exposé erzeugen“, dann `Page.printToPDF` mit
  `preferCSSPageSize`, `generateTaggedPDF: true`, `displayHeaderFooter: true` (zeigt, dass sie wegfallen).
  Skript: Scratchpad `muster-drucken.mjs`. **Bei Änderungen an Druckansicht/druck.css neu erzeugen.**
- Inhalt 15–117 mm, 1 Seite A4, getaggt (H2, H3, Table/TH Scope Column, Caption), `/Lang (de)`, Titel „Exposé –
  Mensaplan …“, kein Pfad im PDF. Creator ist der User-Agent „HeadlessChrome/158“. Erstellt am 05.12.2026.

### Einbau (formular.js, formular.css, export.js, app.js)
- `details.muster` („Muster-Exposé ansehen“) zwischen Kopf und Entwurf, darin Erklärung, `ul.muster-links` mit
  „Muster-Exposé in neuem Tab öffnen (PDF)“ (`target=_blank`) und „Muster-Exposé herunterladen (PDF)“
  (`download="muster-expose.pdf"`), dann `iframe.muster-pdf` (`title="Muster-Exposé (PDF)"`, `loading=lazy`,
  Adresse + `#view=FitH&navpanes=0&zoom=page-width&pagemode=none` → Seitenbreite in Chrome und Firefox).
  Links vor dem iframe (Tab erreicht sie, bevor der Fokus in den PDF-Betrachter geht).
- Das details-Element wird **einmal** erzeugt (`musterElement`) und bei `aufbauen()` nicht entfernt (alle anderen
  Kinder von div.expose werden ersetzt): sonst lädt das iframe bei jeder Regeländerung neu und klappt zu.
- export.js: `hole(pfad)` (gemeinsame Fehlertexte), `holeQuelle` (Text), `holeMusterPdf` (arrayBuffer, muss mit
  `%PDF-` beginnen, sonst „Die Datei assets/muster-expose.pdf fehlt. …“, Base64 in 32-KB-Stücken). Fehlt das PDF,
  wird **keine** Datei erstellt (wie bei den anderen Quellen). Datei für Studierende jetzt ~290 KB.
- Getestet per file:// in **Chrome und Firefox**: iframe zeigt das PDF (Chrome-PDF-Betrachter bzw. pdf.js), Link
  „neuer Tab“ öffnet die Blob-Adresse (`blob:null/…`) mit PDF, Download ist byte-gleich. Damit ist der Offen-Punkt
  „Muster-PDF unter file:// als Blob-Adresse öffnen“ erledigt.

### README.md
- Für Lehrende ohne Technikwissen: Adresse (GitHub Pages), Vorgaben einstellen (Allgemein, Schwerpunkte, Regeln,
  Wirkung Fehler/Hinweis, Neue Regel), halbe Seite, exportieren/importieren/zurücksetzen, Datei für Studierende
  erstellen und verschicken, Ablauf bei den Studierenden (Ränder „Standard“, keine Kopf-/Fußzeilen), Beispiele
  (Link auf den GitHub-Ordner, „Download raw file“) mit Frist-Hinweis. Knopftexte aus editor.js übernommen; bei
  Änderungen an Beschriftungen die README mitziehen.

### Tests (Stufe 6), Scratchpad, 05.12.2026
- Neu aufgebaut: `cdp.mjs` (Chrome), `bidi.mjs` (Firefox WebDriver BiDi, `input.setFiles`, `input.performActions`),
  `baue-datei.mjs`, `messe.py` (weiße Flächen ignoriert), `druck-chrome.mjs`, `druck-firefox.mjs` (echter
  Druckweg), `pruefe-beispiele.mjs` (Node: Beispiele gegen pruefung.js).
- `test-stufe6.mjs` 21 (Chrome, per file://: Aufbau, Reihenfolge, Blob = PDF, iframe lädt in den PDF-Betrachter,
  neuer Tab, Download, fehlerhaftes Beispiel → 6 Fehlerstellen ohne Druck, korrektes → Druck, Muster im Druck
  unsichtbar), `test-firefox.mjs` 4, `test-app.mjs` 12 (index.html, fetch gestubbt inkl. PDF: Vorschau-Muster,
  bleibt offen beim Neuaufbau mit demselben iframe, Download mit eingebettetem PDF, Fehler 404/HTML ohne Download,
  App-Druck 1 Seite), dieselben Tests auf der **aus der App heruntergeladenen Datei** in Chrome und Firefox,
  Tastaturtest (Tab → summary → Enter → Links → iframe, Fokusrahmen 3 px).
- Nu Html Checker: heruntergeladene Datei + DOM-Abzüge (Muster offen, Fehlerzustand, Druckansicht, App) gültig.
- **Achtung Testtechnik:** Zwei Läufe kurz hintereinander auf demselben Port → der alte Headless-Chrome antwortet
  noch (ergab einen falschen zweiten Download). Vorher `pkill -f scratchpad/profil-` (Firefox: `ffprofil-`).
  Bei OOPIF (PDF im iframe) kommt kein `Page.frameNavigated`, Ziele über `Target.setDiscoverTargets` ansehen.
- `/barrierefreiheit-pruefen`: keine Verstöße, 4 Hinweise (siehe Offen).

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
- **GitHub Pages (öffentliche App):** https://davidxlhr.github.io/expose-check/
  Seit Stufe 5, eingerichtet per `gh api -X POST repos/Davidxlhr/expose-check/pages` mit
  `build_type=legacy`, Quelle `main`, Ordner `/`, HTTPS erzwungen. Kein Build: `.nojekyll` im Repo, die
  Dateien werden unverändert ausgeliefert (geprüft: alle 10 Dateien byte-gleich, richtige MIME-Typen).
  Jeder Push auf main aktualisiert die Seite nach etwa einer Minute (Status: `gh api repos/Davidxlhr/expose-check/pages --jq .status`).
- StackBlitz (bis Stufe 4) ging nicht: Vorschau blieb bei „Booting WebContainer“/„Starting dev server“ hängen,
  vermutlich weil es keine package.json gibt. npm soll nicht ins Projekt (Entscheidung User).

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
| 05.12.2026 | Quelltexte holt export.js beim Klick per fetch von der App (kein Build, keine eingebaute Kopie) | eine Quelle, keine veraltete Kopie; CSS lässt sich unter file:// auch nicht über `cssRules` lesen. Folge: Download nur über HTTP (GitHub Pages/Server), unter file:// verständliche Meldung |
| 05.12.2026 | Regelsatz als JSON-Datenblock, Startskript per `toString()` aus export.js | Datenblock lässt sich prüfen (Datei beschädigt?); Startskript bleibt echter, lesbarer Code |
| 05.12.2026 | Download-Knopf im Editor (editor.js), Bauen in export.js | dieselbe Fehlerübersicht wie beim Export ohne doppelten Code |
| 05.12.2026 | Ganzer Regelsatz in der Datei, auch abgeschaltete Regeln | gleich wie der Export; formular.js ignoriert inaktive Regeln |
| 05.12.2026 | Editor-Fehler „Fehler bei „<Regel>“: …“, Meldungen gekürzt | Wunsch User (vorher „Fehler im Feld <Label> der Regel „…“: …“ zu lang) |
| 05.12.2026 | GitHub Pages statt StackBlitz, Auslieferung aus main ohne Build (`.nojekyll`) | Vorgabe User (StackBlitz hängt ohne package.json, kein npm) |
| 05.12.2026 | Druckansicht als eigenes `article` im DOM, am Bildschirm ausgeblendet; druck.css blendet beim Drucken alles andere per `:has()` aus | sauber semantisch (Überschriften, dl, table) statt das Formular umzustylen; derselbe Code für App-Vorschau und Datei |
| 05.12.2026 | Druckansicht wird bei jeder Änderung der Angaben verworfen | nie ein veraltetes oder ungültiges Exposé drucken (Strg+P danach druckt den Hinweis „noch kein Exposé“) |
| 05.12.2026 | Problem und Zweck je 400 Zeichen (vorher 700), Projekttitel 150 bleibt | Drucktest: 700 ergibt 168 mm, 400 lässt bei Fließtext und 2 Absätzen ≥ 11,8 mm Luft bis 148,5 mm (Chrome und Firefox) |
| 05.12.2026 | Druckschrift Arial 10 pt in pt/mm statt system-ui | gleiche Zeichenbreiten auf allen Systemen, sonst wäre die Länge nicht vorhersagbar; 10 pt nicht kleiner, um mehr Text unterzubringen |
| 05.12.2026 | Personen als Tabelle, Eckdaten als dl in einer Zeile, Datum „Erstellt am“ | kompakt (halbe Seite), semantisch; Datum hilft bei der Abgabe |
| 05.12.2026 | Benotung nur bei Gruppenarbeit drucken | Offen-Punkt aus Stufe 2 (notenform bleibt bei Einzelarbeit in den Angaben) |
| 05.12.2026 | Seitentitel während des Druckens „Exposé – <Projekttitel>“ (nur Datei für Studierende) | Browser schlagen ihn als PDF-Dateinamen vor |
| 05.12.2026 | Kopf-/Fußzeilen technisch verhindert: Druckseite des Exposés randlos (`@page expose`, Name an body), Abstand als padding | In Chrome und Firefox getestet: ohne Rand drucken beide keine Kopf-/Fußzeilen; deshalb kein Browser-spezifischer Hinweis nötig, nur „Ränder auf Standard lassen“ |
| 05.12.2026 | Muster als details/summary mit iframe und zwei Links (neuer Tab, Herunterladen) | aufklappbar (Wunsch User); der Download klappt in jedem Browser, auch wenn er PDFs nicht anzeigen kann |
| 05.12.2026 | Muster-PDF aus der Datei für Studierende (h2/h3), getaggt, mit `displayHeaderFooter: true` gedruckt | „genau das PDF, das die App erzeugt“; zeigt nebenbei, dass Kopf-/Fußzeilen wegfallen |
| 05.12.2026 | Muster-Bereich bleibt beim Neuaufbau im DOM | sonst lädt das PDF in der App-Vorschau bei jeder Regeländerung neu und klappt zu |
| 05.12.2026 | Fehlendes Muster-PDF blockiert die Datei für Studierende (wie fehlende CSS/JS) | sonst würden Lehrende unbemerkt Dateien ohne Muster verschicken |
| 05.12.2026 | Beispielnamen Mustermann/Beispiel, falsche Matrikelnummer `0001152` | erkennbar ausgedacht; 7 Ziffern wirken wie ein echter Tippfehler, eine 6-stellige Nummer im Bereich wäre kein Fehler |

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

**Stufe 5 (Druckansicht + GitHub Pages), 05.12.2026: erledigt.**
GitHub Pages eingerichtet und geprüft (Stand Stufe 4), `.nojekyll`, StackBlitz-Texte in app.js/export.js ersetzt.
Druckansicht in formular.js, formular.css (Bildschirm aus), druck.css (Layout, ½ A4). `data/regeln.json`:
Problem und Zweck max 400. Tests und Skill siehe „Druckansicht (Stufe 5)“.

**Stufe 6 (Muster-Exposé, Beispiele, README, Kopf-/Fußzeilen), 05.12.2026: erledigt.**
druck.css randlos (keine Kopf-/Fußzeilen in Chrome und Firefox), Hinweis „Ränder auf Standard“, `Beispiele/` mit zwei
Entwürfen, `assets/muster-expose.pdf`, Muster-Bereich in formular.js/formular.css, Einbetten in export.js, app.js
übergibt die Adresse, README für Lehrende. Tests und Skill siehe „Muster-Exposé … (Stufe 6)“. Eine Prüfung der
Druckhöhe beim Absenden braucht es nicht (Entscheidung User).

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
- **Von Hand testen (Stufe 5):** echter Druckdialog in Chrome und Firefox („Als PDF speichern“, Ränder „Standard“,
  Kopf-/Fußzeilen aus/an), vorgeschlagener Dateiname, Strg+P vor dem Erzeugen (Hinweis), Druck aus der App-Vorschau;
  GitHub Pages nach dem Push mit dem neuen Code öffnen (Stand der Prüfung war Stufe 4).
  Screenreader: Die Ansage „Alle verbindlichen Vorgaben sind erfüllt …“ kommt in Chrome erst nach dem Schließen des
  Druckdialogs (print() hält Skripte an); prüfen, ob sie dann vorgelesen wird.
- **Druckhöhe nicht garantiert (Stufe 5):** Viele Zeilenumbrüche, sehr lange Namen oder Zusatzfelder können über
  ½ A4 gehen. **Entscheidung User (Stufe 6): keine Prüfung der Druckhöhe beim Absenden.** Die README weist Lehrende
  darauf hin, dass höhere Grenzen oder weitere Felder das Exposé verlängern können.
- **Von Hand testen (Stufe 6):** echter Druckdialog in Chrome und Firefox: keine Kopf-/Fußzeilen bei Ränder
  „Standard“ (vermutlich fehlt in Chrome dann die Option „Kopf- und Fußzeilen“ ganz, nicht geprüft), auch in der App-Vorschau. Muster
  in der Datei per Doppelklick: aufklappen, neuer Tab, Herunterladen; in der App auf GitHub Pages nach dem Push.
  Tastatur: Kommt man per Tab wieder aus dem PDF-Betrachter im iframe heraus? Screenreader: Muster-PDF (getaggt)
  und der Link „in neuem Tab öffnen“.
- Muster-PDF: Eckdaten (dl) stehen im PDF als einfacher Text, nicht als Liste (Chrome taggt dl nicht). Lesbar.
- Das Muster folgt den Standardvorgaben. Ändern Lehrende die Regeln stark (z. B. Zusatzfelder), weicht ihr Formular
  vom Muster ab; der Text im Muster-Bereich sagt das. Ein eigenes Muster je Regelsatz wäre möglich, aber nicht gebaut.
- Die Frist der Standardvorgaben (06.11.2026) ist vorbei; beide Beispiele zeigen deshalb einen Hinweis (steht in der
  README).
- Tagged PDF: Überschriften im PDF beginnen bei h2 (studierende), weil h1 im article eine Nu-Warnung gibt.
- Am Bildschirm sieht man das Exposé nur in der Druckvorschau des Browsers. Falls gewünscht: sichtbare Vorschau.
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
- **Erledigt in Stufe 5:** `notenform` bleibt bei Einzelarbeit in den Angaben (Entscheidung User:
  nie ungefragt löschen), die Druckansicht gibt sie nur bei Gruppenarbeit aus.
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
  wenn `index.html` über HTTP läuft (GitHub Pages oder lokaler Server). Per Doppelklick
  blockieren Chrome und Firefox den fetch. Beim Anlegen von `regeln.json` entscheiden,
  ob es eine verständliche Fehlermeldung (B12) mit Hinweis auf die Online-Adresse gibt und ob
  die Lehrenden-App überhaupt per Doppelklick gehen muss.
- Die Studierenden-Datei entsteht erst zur Laufzeit im Browser. Der Hook sieht sie nicht. **Seit
  Stufe 4:** Beispieldateien im Scratchpad erzeugen (`test-export.html` → `baue_dateien.py`) und mit
  `nu-html-check.sh` prüfen. Bei jeder Änderung an formular.js/CSS wiederholen.
- Erledigt in Stufe 5: StackBlitz ging nicht, ersetzt durch GitHub Pages (geprüft, siehe Repo und Links).
- Optional: Der Nu Html Checker kann auch CSS prüfen (`--css`), bisher nicht eingerichtet.
- **Von Hand testen (Stufe 3):** echter Export/Import in Chrome und Firefox (Download-Dialog,
  Dateiauswahl), `input type="date"` mit Tastatur in beiden Browsern, VoiceOver/NVDA: summary der
  Regeln (Bezeichnung + Kurztext + „abgeschaltet“), Rückfrage beim Zurücksetzen, Ansage des
  Ladefehlers direkt nach dem Laden der Seite (manche Screenreader lesen Statusmeldungen so früh
  nicht vor; der Text steht aber sichtbar oben im Editor).
- Editor: Bei sehr vielen Regeln wäre „Alle aufklappen/zuklappen“ praktisch (nicht gebaut).
- **Von Hand testen (Stufe 4, vom User erledigt):** echten Download in Chrome und Firefox, die Datei per
  Doppelklick öffnen (auch ohne Netz), darin Entwurf speichern/laden und „Exposé erzeugen“; Screenreader:
  Meldung „Die Datei ist beschädigt“ beim Öffnen (kein Fokus gesetzt, steht als h1 oben).
- **Einschränkung:** Per Doppelklick geöffnete App kann die Datei für Studierende nicht erstellen (fetch
  unter file://), sie erklärt das. Falls das nötig wird: Quelltexte zusätzlich als JS-Datei bereitstellen
  (bräuchte einen Build-Schritt oder doppelte Pflege, deshalb nicht gemacht).
- Erledigt in Stufe 6: Muster-PDF unter file:// als Blob-Adresse (iframe, neuer Tab, Download) in Chrome und Firefox geprüft.
- `gibRegelsatz()` des Editors wird von export.js nicht gebraucht (Editor übergibt die Kopie selbst).
