/*
 * app.js – Einstieg der App für Lehrende: startet den Regel-Editor, hält
 * die Vorschau des Exposé-Formulars auf dem Stand des Editors und verbindet
 * den Knopf „Datei für Studierende herunterladen“ mit export.js.
 * Lädt data/regeln.json per fetch (B20: in der App fetch, nie XMLHttpRequest).
 * fetch geht nur über HTTP (GitHub Pages oder lokaler Server), nicht per
 * Doppelklick. Dann erklärt der Editor den Grund, und Importieren geht trotzdem.
 */
'use strict';

(function () {
  const REGELN_URL = 'data/regeln.json';
  const MUSTER_PDF_URL = 'assets/muster-expose.pdf';

  /** Fehler mit einem Text, den Lehrende ohne Programmierkenntnisse verstehen */
  function ladefehler(text) {
    return new Error(text);
  }

  /** Liefert die Daten aus data/regeln.json; geprüft werden sie im Editor. */
  async function ladeStandard() {
    let antwort;
    try {
      antwort = await fetch(REGELN_URL, { cache: 'no-cache' });
    } catch (fehler) {
      if (window.location.protocol === 'file:') {
        throw ladefehler('Die App wurde direkt als Datei geöffnet. So darf der Browser data/regeln.json ' +
          'nicht lesen. Öffnen Sie die App unter https://davidxlhr.github.io/expose-check/ oder über einen Webserver.');
      }
      throw ladefehler('Die App ist nicht erreichbar. Prüfen Sie die Verbindung und laden Sie die Seite neu.');
    }
    if (!antwort.ok) {
      throw ladefehler(antwort.status === 404
        ? 'Die Datei data/regeln.json fehlt (Fehler 404). Legen Sie sie in den Ordner data.'
        : 'Der Server hat data/regeln.json nicht geliefert (Fehler ' + antwort.status + '). Laden Sie die Seite neu.');
    }
    const text = await antwort.text();
    try {
      return JSON.parse(text);
    } catch (fehler) {
      throw ladefehler('Die Datei data/regeln.json ist beschädigt: Sie enthält kein gültiges JSON.');
    }
  }

  function starten() {
    const vorschauWurzel = document.getElementById('vorschau');
    let vorschau = null;

    starteEditor(document.getElementById('editor'), {
      ladeStandard: ladeStandard,
      // Datei für Studierende: export.js holt die Quelltexte, baut die Datei und lädt sie herunter
      studierendenDatei: erstelleStudierendenDatei,
      // Jede gültige Änderung im Editor: Vorschau sofort anpassen (Eingaben bleiben erhalten)
      beiAenderung: function (regelsatz) {
        if (!regelsatz) {
          if (!vorschau) {
            const hinweis = document.createElement('p');
            hinweis.textContent = 'Keine Vorschau: Es ist noch kein Regelsatz geladen. Importieren Sie im ' +
              'Regel-Editor einen Regelsatz.';
            vorschauWurzel.replaceChildren(hinweis);
          }
          return;
        }
        if (vorschau) {
          vorschau.aktualisiereRegelsatz(regelsatz);
        } else {
          // Muster-Exposé liegt neben der App (in der Datei für Studierende ist es eingebettet)
          vorschau = starteFormular(vorschauWurzel, regelsatz, { modus: 'vorschau', musterPdfUrl: MUSTER_PDF_URL });
        }
      }
    });
  }

  starten();
})();
