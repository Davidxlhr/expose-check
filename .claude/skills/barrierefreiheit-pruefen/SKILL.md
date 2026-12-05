---
name: barrierefreiheit-pruefen
description: Prüft die in der aktuellen Stufe geänderten Dateien von Exposé-Check (HTML, CSS, JS, auch per JavaScript erzeugtes HTML) gegen die Projektregeln B1–B23 zu semantischem HTML, Formularen und WCAG 2.2 AA und meldet jeden Verstoß mit Datei, Zeile, Regel, WCAG-Kriterium und Behebung. Verwenden, wenn der User die Barrierefreiheit prüfen, einen A11y-Check oder eine WCAG-Prüfung machen will oder nach einer Stufe "/barrierefreiheit-pruefen" aufruft. Argument optional: "alle" für das ganze Projekt oder konkrete Dateipfade.
---

# Barrierefreiheit prüfen (B1–B23)

Du prüfst Dateien des Projekts Exposé-Check gegen die Regeln unten. Du prüfst
nur und änderst keine Dateien, solange der User nicht ausdrücklich um Behebung
bittet.

## 1. Dateien bestimmen

- Ohne Argument: `bash .claude/skills/barrierefreiheit-pruefen/scripts/geaenderte-dateien.sh`
  liefert die Dateien der aktuellen Stufe. Die erste Zeile nennt die Vergleichsbasis.
  Gib sie im Bericht mit an.
- Argument `alle`: dasselbe Skript mit `alle`.
- Argument mit Pfaden: genau diese Dateien.

Lies jede Datei vollständig. Ziehe Dateien hinzu, die zum Verständnis nötig
sind, auch wenn sie nicht geändert wurden: zu geändertem JS das HTML und CSS,
auf das es wirkt, und zu geändertem CSS das HTML, das es gestaltet. Prüfe aber
nur Stellen, die in den geänderten Dateien liegen oder von ihnen betroffen sind.

**Per JavaScript erzeugtes HTML gehört dazu.** Das betrifft Template-Strings,
`innerHTML`, `createElement`/`setAttribute` in `formular.js`, `editor.js` und
`export.js`. Beim Export gehört auch das Gerüst der Datei für die Studierenden
dazu. Prüfe es wie normales HTML, z. B. eindeutige IDs bei dynamisch
hinzugefügten Personen (Zähler statt Index nach Entfernen?) oder `label for`
passend zur erzeugten `id`.

## 2. Automatische Prüfungen

- **B1 / Nu Html Checker**: für jede geänderte HTML-Datei
  `bash .claude/hooks/nu-html-check.sh <dateien>` ausführen. Exit 0 heißt
  gültig. Jede gemeldete Zeile (error und info warning) ist ein Befund zu B1.
  Meldet das Skript, dass der Checker nicht verfügbar ist, steht das im Bericht
  als „nicht geprüft“, nicht als bestanden.
  Erzeugt `export.js` bereits eine Datei für die Studierenden, prüfe auch sie.
  Falls möglich, erzeuge sie dafür als Beispiel im Scratchpad. Andernfalls
  vermerke, dass der Check von Hand nötig ist.
- **B15 / Kontrast**: Für jedes Farbpaar aus dem CSS
  `python3 .claude/skills/barrierefreiheit-pruefen/scripts/kontrast.py VG HG` ausführen.
  Das gilt für Text auf Hintergrund, Rahmen von Eingabefeldern, Fokusrahmen
  gegen den angrenzenden Hintergrund und Statussymbole. Prüfe auch Zustände wie
  `:hover`, `:focus-visible`, `[aria-invalid="true"]` und die Druckansicht.
- Suchmuster als Hilfe, nicht als Ersatz für das Lesen. Mit dem Grep-Tool
  suchen nach: `tabindex`, `<button`, `alert(|confirm(|prompt(`, `fetch(`,
  `XMLHttpRequest`, `maxlength`, `disabled`, `aria-errormessage`, `<output`,
  `type="number"`, `role=`, `<div[^>]*(onclick|role="button")`.

## 3. Regeln

| Nr. | Regel | WCAG |
|---|---|---|
| B1 | `<!DOCTYPE html>`, `<html lang="de">`, gültiges HTML laut Nu Html Checker | 4.1.2 |
| B2 | Semantische Elemente (`button`, `label`, `fieldset`, `select`, `table` …) statt nachgebauter `div`s; kein ARIA, wo natives HTML reicht | 1.3.1, 4.1.2 |
| B3 | Jedes Eingabefeld hat ein sichtbares `label`, über `for`/`id` verknüpft; IDs eindeutig, auch bei dynamisch hinzugefügten Personen | 1.3.1, 3.3.2 |
| B4 | Zusammengehörige Felder in `fieldset` mit `legend`: Arbeitsform, Benotung, jede Person, jede Regel im Editor | 1.3.1 |
| B5 | Jeder Button, der nicht absendet, hat `type="button"` | – (Projektregel) |
| B6 | Kein positiver `tabindex`; Fokus folgt der Dokumentreihenfolge; `tabindex="-1"` nur für Ziele, die per Skript fokussiert werden (z. B. Fehlerübersicht) | 2.4.3 |
| B7 | Alles per Tastatur bedienbar, sichtbarer Fokusrahmen mit mindestens 3:1 Kontrast | 2.1.1, 2.4.7, 1.4.11 |
| B8 | `novalidate` am Formular und eigene Fehlermeldungen; `required` und `pattern` trotzdem setzen; kein `maxlength` | 3.3.1 |
| B9 | Fehler als Text mit „Fehler:“ davor, am Feld über `aria-describedby` verknüpft, Feld hat `aria-invalid="true"`; kein `aria-errormessage` | 3.3.1 |
| B10 | Fehlermeldungen sagen, wie man den Fehler behebt | 3.3.3 |
| B11 | Nach dem Absenden Fehlerübersicht mit Links zu den Feldern; Fokus auf die Übersicht; Seitentitel beginnt mit „Fehler:“ | 3.3.1, 2.4.3 |
| B12 | Statusmeldungen über einen Bereich mit `role="status"`, der schon beim Laden im DOM steht; kein `output`-Element dafür | 4.1.3 |
| B13 | Keine deaktivierten Buttons; sie bleiben aktiv und erklären beim Klick, was fehlt | – (Projektregel) |
| B14 | Status nie nur über Farbe, immer mit Text, Symbol nur zusätzlich; „Pflicht“ und „optional“ auch als Text | 1.4.1 |
| B15 | Kontrast: Text mindestens 4,5:1, Bedienelemente und Grafiken mindestens 3:1 | 1.4.3, 1.4.11 |
| B16 | Regeln und Formate vorher im Hinweistext nennen (z. B. „6 Ziffern“, „höchstens 700 Zeichen“) | 3.3.2 |
| B17 | `autocomplete="name"` beim Namen; Matrikelnummer als `type="text"` mit `inputmode="numeric"`, nicht `type="number"` | 1.3.5 |
| B18 | Nach Hinzufügen oder Entfernen von Inhalten den Fokus bewusst setzen | 2.4.3 |
| B19 | Keine `alert`-, `confirm`- oder `prompt`-Dialoge | – (Projektregel) |
| B20 | Kein `fetch` in der Datei für die Studierenden; in der App Daten mit `fetch`, nicht mit `XMLHttpRequest` | – (Projektregel, Offline-Fähigkeit) |
| B21 | Zielgröße: Klickflächen mindestens 24 × 24 CSS-px oder genug Abstand (z. B. „Person entfernen“, Checkboxen, Radios) | 2.5.8 |
| B22 | Fokus nicht verdeckt: fokussierte Elemente werden nicht von fixierten/klebenden Bereichen (Kopfzeile, Leisten) verdeckt; ggf. `scroll-padding` | 2.4.11 |
| B23 | Redundante Eingabe: bereits eingegebene Angaben nicht erneut abfragen, sondern übernehmen oder zur Auswahl anbieten | 3.3.7 |

Hinweise zur Auslegung:
- B1: 4.1.1 „Parsing“ wurde in WCAG 2.2 gestrichen. Gültiges HTML ist hier eine
  Projektregel und dient der zuverlässigen Erkennung von Name, Rolle und Wert (4.1.2).
- B2: `aria-labelledby` an einer `section`, `aria-live`/`role="status"` (B12) und
  `aria-describedby`/`aria-invalid` (B9) sind ausdrücklich erlaubt. Ein Verstoß
  ist ARIA nur dort, wo ein natives Element oder Attribut dasselbe leistet,
  z. B. `role="button"` statt `<button>` oder `aria-required` statt `required`.
- B7/B15: Eine fehlende `:focus-visible`-Regel ist kein Verstoß, solange der
  Standard-Fokusrahmen des Browsers nicht entfernt oder überdeckt wird.
  `outline: none` ohne Ersatz ist immer ein Verstoß.
- B13: `disabled` an Eingabefeldern ist nicht gemeint, nur an Buttons. Auch
  `aria-disabled="true"` an Buttons zählt als Verstoß, wenn der Button beim
  Klick nichts erklärt.
- B5, B13, B19 und B20 sind Projektregeln ohne eigenes WCAG-Kriterium. Im
  Bericht steht dort „Projektregel“, es wird kein Kriterium erfunden.
- Regeln, die die geänderten Dateien nicht berühren, sind „nicht betroffen“ und
  kein Verstoß. Ein Beispiel ist B11, solange es noch kein Absenden gibt.

## 4. Bericht

Antworte auf Deutsch in dieser Form:

```
## Barrierefreiheitsprüfung – <Basis aus Schritt 1>
Geprüfte Dateien: <Liste>
Nu Html Checker: <gültig | n Meldungen | nicht geprüft, weil …>

### Verstöße (<Anzahl>)
1. **<Datei>:<Zeile>** – B<Nr.> <Kurzname> (WCAG <Kriterium>)
   Problem: <was genau falsch ist, mit Codeausschnitt>
   Behebung: <konkrete Änderung, möglichst als Code>

### Hinweise (<Anzahl>)
<Unsicherheiten oder Dinge, die nur zur Laufzeit/im Browser prüfbar sind>

### Ergebnis
<Satz zum Ergebnis>
```

- Sortiere die Verstöße nach Datei und Zeile. Zeilennummern müssen aus der
  Datei stammen (Read-Tool), nicht geschätzt.
- Melde nur, was du im Code belegen kannst. Was du nicht sicher entscheiden
  kannst, gehört unter „Hinweise“ und nicht unter „Verstöße“.
- Wenn es keine Verstöße gibt, schreibe unter „Ergebnis“ ausdrücklich:
  **„Keine Verstöße gegen B1–B23 in den geprüften Dateien gefunden.“**
  Nenne außerdem, welche Regeln nicht betroffen waren.
- Weise am Ende in einem Satz darauf hin, dass eine statische Prüfung Tests im
  Browser nicht ersetzt. Gemeint sind die Bedienung nur mit der Tastatur, ein
  Screenreader (VoiceOver/NVDA) und 200 % Zoom.
