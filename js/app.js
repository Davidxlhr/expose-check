/*
 * app.js – Einstieg der App für Lehrende: startet den Regel-Editor und hält
 * die Vorschau des Exposé-Formulars auf dem Stand des Editors.
 * Lädt data/regeln.json per fetch (B20: in der App fetch, nie XMLHttpRequest).
 * fetch geht nur über HTTP (lokaler Server oder StackBlitz), nicht per
 * Doppelklick. Dann erklärt der Editor den Grund, und Importieren geht trotzdem.
 */
'use strict';

(function () {
  const REGELN_URL = 'data/regeln.json';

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
        throw ladefehler('Die Seite wurde direkt als Datei geöffnet (zum Beispiel per Doppelklick). ' +
          'Dann darf der Browser die Datei data/regeln.json nicht lesen. Öffnen Sie die App über einen ' +
          'Webserver, zum Beispiel über den Link zu StackBlitz.');
      }
      throw ladefehler('Die Datei data/regeln.json konnte nicht abgerufen werden. Prüfen Sie die ' +
        'Verbindung und laden Sie die Seite neu.');
    }
    if (!antwort.ok) {
      throw ladefehler(antwort.status === 404
        ? 'Die Datei data/regeln.json wurde nicht gefunden (Fehler 404). Sie fehlt oder liegt nicht im Ordner data.'
        : 'Der Server hat die Datei data/regeln.json nicht ausgeliefert (Fehler ' + antwort.status + ').');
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
          vorschau = starteFormular(vorschauWurzel, regelsatz, { modus: 'vorschau' });
        }
      }
    });
  }

  starten();
})();
