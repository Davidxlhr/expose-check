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
data/regeln.json        Standard-Regelsatz „Web Technologie WS 2026“ (vom User vorgegeben)
js/formular.js          Exposé-Formular (App-Vorschau UND Studierenden-Datei, KEIN fetch)
js/editor.js            Regel-Editor (nur App)
js/export.js            baut die eigenständige Studierenden-Datei
js/app.js               Einstieg, lädt später data/regeln.json per fetch
css/formular.css        Formular (App + Studierenden-Datei)
css/editor.css          Regel-Editor (nur App)
css/druck.css           Druckansicht, eingebunden mit media="print"
README.md               Platzhalter für die Anleitung für Lehrende
PROJEKTWISSEN.md        diese Datei
.claude/settings.json   Projekt-Hook (Nu Html Checker), versioniert
.claude/hooks/nu-html-check.sh
.claude/skills/barrierefreiheit-pruefen/   Skill B1–B23, versioniert
```

Kommt später (noch **nicht** angelegt): Muster-PDF unter `assets/`.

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

### Feld-IDs im Formular (müssen so in formular.js stehen)
| Feld | IDs |
|---|---|
| Arbeitsform (Radiogruppe, `fieldset`) | `arbeitsform-einzel`, `arbeitsform-gruppe`; Fehlertext `arbeitsform-fehler` |
| Benotung (Radiogruppe, `fieldset`) | `notenform-gruppennote`, `notenform-einzelnoten`; Fehlertext `notenform-fehler` |
| Texte | `projekttitel`, `problem`, `zweck` |
| Personen (Nr. ab 1) | `person-<n>-name`, `person-<n>-matrikelnummer`, `person-<n>-schwerpunkt` |
| Zusatzfelder | `zusatz-<id>` |

Bei Radiogruppen steht in `felder` die ID der **ersten** Option (Linkziel der
Fehlerübersicht). Das Formular erkennt die Gruppe darüber (`closest('fieldset')`), setzt
`aria-invalid` an den Radios und hängt den Fehlertext per `aria-describedby` an das `fieldset`.
Fehlertext-IDs der übrigen Felder: Vorschlag `<feld-id>-fehler`.

### Tests (Stufe 1)
- Node-Skript **im Scratchpad**, nicht im Repo: lädt `js/pruefung.js` per `vm` in einen leeren
  Kontext (beweist: kein document/window/fetch nötig) und `data/regeln.json`.
- 85 Prüfungen bestanden (05.12.2026): T1–T17 des Users, `regeln.json` gültig, Regelsatz-Fehler
  (fehlendes regeln, doppelte id, unbekannter typ, fehlendes Zusatzfeld, dazu 20 weitere),
  Entwurf-Fehler (falsches format, Regelsatz statt Entwurf, angaben kein Objekt, version fehlt),
  Normalisierung, Platzhalter, nur 5 globale Namen.
- Testdaten erkennbar ausgedacht („Testperson A Beispiel“, Matrikelnummern 000101–000199).
  Bei späteren Änderungen an pruefung.js die Tests wieder im Scratchpad nachbauen.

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

## Offen / Hinweise für später

- **Beim User nachgefragt (Stufe 1):** (1) Wofür ist `{anzahl}` gedacht? Kein Regeltyp hat
  einen Parameter `anzahl`; bis zur Antwort lehnt pruefeRegelsatz den Platzhalter ab.
  (2) Projekttitel ist im Standard-Regelsatz keine Pflichtangabe, nur längenbegrenzt. Absicht?
  (3) Die Frist 06.11.2026 ist heute (05.12.2026) schon vorbei, Studierende sähen sofort den Hinweis.
- **Formular-Stufe:** Wechselt jemand von Gruppe zurück auf Einzel, bleibt `notenform` in den
  Angaben stehen (Regel entfällt dann nur). Entscheiden, ob das Formular den Wert leert oder
  ihn nur ausblendet und nicht ins PDF übernimmt. Gleiches für Personen ab Nr. 2.
- **Formular-Stufe:** `pruefeExpose` mit `heute: new Date()` aufrufen; Hinweistexte (B16) aus
  den Regeln erzeugen (z. B. „6 Ziffern“, „höchstens 700 Zeichen“).

- **fetch unter file://:** `app.js` soll `data/regeln.json` per fetch laden. Das klappt nur,
  wenn `index.html` über HTTP läuft (StackBlitz oder lokaler Server). Per Doppelklick
  blockieren Chrome und Firefox den fetch. Beim Anlegen von `regeln.json` entscheiden,
  ob es eine verständliche Fehlermeldung (B12) mit Hinweis auf StackBlitz gibt und ob
  die Lehrenden-App überhaupt per Doppelklick gehen muss.
- Die Studierenden-Datei entsteht erst zur Laufzeit im Browser. Der Hook sieht sie nicht.
  Sobald `export.js` existiert, eine Beispieldatei erzeugen und mit
  `nu-html-check.sh` prüfen (steht auch im Skill).
- StackBlitz-Link nach dem ersten Push einmal öffnen und prüfen.
- Optional: Der Nu Html Checker kann auch CSS prüfen (`--css`), bisher nicht eingerichtet.
