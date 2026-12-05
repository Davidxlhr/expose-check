# Exposé-Check – Anleitung für Lehrende

Mit Exposé-Check legen Sie die formalen Vorgaben für Exposés fest, zum Beispiel
„höchstens 3 Personen pro Gruppe“ oder „Problembeschreibung höchstens 400 Zeichen“.
Daraus erstellen Sie eine Datei, die Sie Ihren Studierenden schicken. Die Studierenden
füllen darin ihr Exposé aus, sehen sofort, ob es Ihre Vorgaben erfüllt, und speichern
es als PDF.

Es gibt kein Konto und keinen Login. Nichts wird gespeichert oder verschickt, alle
Dateien bleiben auf Ihrem Rechner bzw. bei den Studierenden.

## Wo finde ich die App?

**https://davidxlhr.github.io/expose-check/**

Öffnen Sie die Adresse in einem aktuellen **Chrome** oder **Firefox**. Sie müssen
nichts installieren.

## Vorgaben einstellen

Links steht der **Regel-Editor**, rechts die **Vorschau**. Die Vorschau zeigt genau das
Formular, das Ihre Studierenden später sehen. Jede Änderung im Editor erscheint dort
sofort, und Sie können das Formular dort auch ausprobieren.

Beim Öffnen sind die Standardvorgaben des Kurses „Web Technologie – WS 2026“ geladen.

- **Allgemein:** der Titel, den die Studierenden oben im Formular und im Exposé sehen.
- **Theorieschwerpunkte:** die Liste, aus der jede Person einen Schwerpunkt wählt.
  Mit „Schwerpunkt hinzufügen“ kommt einer dazu.
- **Regeln:** Klicken Sie auf eine Regel, um sie aufzuklappen. Dort können Sie
  - die Regel ein- und ausschalten („Aktiv“),
  - Zahlen und Daten ändern, zum Beispiel die Höchstzahl der Zeichen oder die Abgabefrist,
  - den Text der Meldung ändern, die Studierende sehen, wenn die Regel nicht erfüllt ist,
  - die **Wirkung** wählen: Bei „Fehler“ können Studierende das Exposé erst erzeugen, wenn
    die Regel erfüllt ist. Bei „Hinweis“ sehen sie die Meldung, können aber trotzdem weiter.
- **Neue Regel anlegen** (unten im Editor): ein weiteres Pflichtfeld, auch ein ganz neues
  Feld mit eigener Beschriftung, oder eine Zeichengrenze für ein Textfeld.

Ist eine Eingabe unvollständig, zum Beispiel ein leeres Zahlenfeld, steht direkt daneben,
was fehlt.

**Halbe Seite:** Das fertige Exposé soll höchstens eine halbe DIN-A4-Seite lang sein.
Die Standardgrenzen (Problem und Zweck je 400 Zeichen, Projekttitel 150 Zeichen) sind so
gewählt, dass das auch mit 3 Personen passt. Wenn Sie die Grenzen erhöhen oder weitere
Felder anlegen, kann das Exposé länger werden.

## Vorgaben speichern und wiederverwenden

Die App merkt sich Ihre Einstellungen nicht. Wenn Sie sie später wieder brauchen,
zum Beispiel im nächsten Semester:

- **„Regelsatz exportieren“** speichert Ihre Vorgaben als Datei auf Ihrem Rechner.
- **„Regelsatz importieren“** lädt so eine Datei wieder in den Editor.
- **„Auf Standard zurücksetzen“** stellt nach einer Rückfrage die Standardvorgaben wieder her.

## Die Datei für Studierende erstellen und verschicken

1. Klicken Sie im Editor auf **„Datei für Studierende herunterladen“**. Ihr Browser
   speichert eine Datei mit einem Namen wie `expose-formular_web-technologie-ws-2026_2026-12-05.html`.
2. Schicken Sie diese Datei per E-Mail an Ihre Studierenden oder stellen Sie sie auf Ihrer
   Lernplattform bereit. Es ist nur diese eine Datei, sie ist etwa 300 KB groß.

In der Datei steckt alles, was die Studierenden brauchen: das Formular, Ihre Vorgaben
und ein Muster-Exposé zum Anschauen. Sie funktioniert auch ohne Internet.

Wenn Sie die Vorgaben später ändern, erstellen Sie eine neue Datei und schicken Sie
sie erneut. Bereits verschickte Dateien ändern sich nicht.

## Was die Studierenden machen

1. Sie öffnen die Datei per **Doppelklick**. Sie öffnet sich im Browser (Chrome oder Firefox).
2. Sie füllen das Formular aus. Unter dem Formular zeigt der Abschnitt **„Prüfung“** bei
   jeder Eingabe, welche Vorgaben schon erfüllt sind.
3. Über **„Muster-Exposé ansehen“** können sie sich ein fertiges Beispiel-Exposé ansehen.
4. Mit **„Entwurf speichern“** sichern sie ihre Angaben als Datei und können später mit
   **„Entwurf laden“** weiterarbeiten. Im Browser selbst wird nichts gespeichert.
5. Mit **„Exposé erzeugen“** wird alles geprüft. Fehlt etwas, sehen sie eine Liste der
   Stellen, die sie noch ändern müssen. Passt alles, öffnet sich der Druckdialog. Dort
   wählen sie **„Als PDF speichern“** und lassen die Ränder auf **„Standard“**.
6. Das PDF reichen sie bei Ihnen ein.

Das PDF enthält nur das Exposé in einem einheitlichen Layout: Projekttitel, Arbeitsform,
bei Gruppen die Benotung, Name, Matrikelnummer und Theorieschwerpunkt jeder Person,
Problem und Zweck. Die Kopf- und Fußzeilen des Browsers (Datum, Dateipfad, Seitenzahl)
erscheinen dabei nicht. Nur wenn jemand im Druckdialog die Ränder ändert, kann der
Browser sie wieder hinzufügen.

## Mit Beispielen ausprobieren

Im Ordner [`Beispiele`](https://github.com/Davidxlhr/expose-check/tree/main/Beispiele)
liegen zwei ausgedachte Entwürfe zum Ausprobieren:

- **Beispiel_korrekt.json:** eine Gruppenarbeit mit 2 Personen, die alle Vorgaben erfüllt.
  Daraus ist auch das Muster-Exposé entstanden.
- **Beispiel_fehlerhaft.json:** eine Gruppenarbeit, in der mehrere Fehler auf einmal stecken:
  4 statt höchstens 3 Personen, eine Matrikelnummer mit 7 statt 6 Ziffern, zwei Personen mit
  demselben Schwerpunkt, keine Benotung gewählt und eine Problembeschreibung über 400 Zeichen.

So probieren Sie sie aus:

1. Öffnen Sie eine der beiden Dateien über den Link oben und klicken Sie dort auf das
   Download-Symbol („Download raw file“). Die Datei wird auf Ihrem Rechner gespeichert.
2. Wählen Sie in der Vorschau der App (oder in einer Datei für Studierende) unter
   **„Entwurf laden“** die heruntergeladene Datei aus.
3. Klicken Sie auf **„Exposé erzeugen“**.

Bei beiden Beispielen erscheint in der Prüfung außerdem ein Hinweis, weil die Abgabefrist
der Standardvorgaben (06.11.2026) schon vorbei ist. Ein Hinweis blockiert das Exposé nicht.
