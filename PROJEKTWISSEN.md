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

- Aufgaben kommen in **Stufen**. Der Prompt beginnt idealerweise mit „Stufe N“, denn der
  Auto-Commit-Hook liest die Stufe daraus (siehe unten).
- **Nicht selbst committen oder pushen.** Das erledigt ein lokaler Hook des Users nach
  jeder Antwort.
- **Keine Subagents**, alles selbst machen.
- Wenn etwas komisch oder veraltet wirkt: **erst dem User sagen**, dann handeln.
- Keine echten Personendaten oder Zugangsdaten ins Repo, auch nicht in Beispieldaten.

## Struktur

```
index.html              App für Lehrende (Regel-Editor + Vorschau), gültiges Grundgerüst
js/pruefung.js          reine Prüflogik, KEIN DOM, KEIN fetch (wird in Studierenden-Datei eingebettet)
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

Kommt später (noch **nicht** angelegt): `data/regeln.json` (Standard-Regeln, per fetch
geladen), Muster-PDF unter `assets/`.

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
| 05.12.2026 | Skripte als klassische `<script defer>`, nicht als ES-Module (`type="module"`). **Vorläufig**, in der Stufe mit export.js bestätigen. | `export.js` muss `pruefung.js`/`formular.js` in die Studierenden-Datei einbetten. `import`/`export` lassen sich nicht einfach inline einbetten, und Module laden unter `file://` nicht. |
| 05.12.2026 | `druck.css` per `<link media="print">` | Druckregeln stören die Bildschirmansicht nicht. Beim Export lässt sich die Datei als `@media print { … }` einbetten. |
| 05.12.2026 | Statusbereich `<div id="statusmeldung" role="status">` steht schon in `index.html` | B12: muss beim Laden im DOM sein. |
| 05.12.2026 | `section`s in `index.html` ohne `aria-labelledby` | B2: Überschriften reichen vorerst. Landmarks bei Bedarf später ergänzen. |
| 05.12.2026 | Skill im Projekt statt global; B21–B23 ergänzt; neues Repo trotz alter Weiterleitung | jeweils ausdrücklich vom User bestätigt |

## Stand

**Stufe 1 (Einrichtung), 05.12.2026: erledigt.**
Grundstruktur (index.html gültig laut Nu Html Checker, übrige Dateien nur Kopfkommentare),
README-Platzhalter, Hook (getestet), Skill, öffentliches Repo + origin, StackBlitz-Link.

## Offen / Hinweise für später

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
