/*
 * app.js – Einstieg der App für Lehrende: lädt data/regeln.json per fetch und
 * zeigt das Exposé-Formular als Vorschau. Regel-Editor, Export und eine
 * verständliche Fehlermeldung beim Laden folgen in Stufe 3.
 * fetch geht nur über HTTP (lokaler Server oder StackBlitz), nicht per Doppelklick.
 */
'use strict';

(function () {
  const REGELN_URL = 'data/regeln.json';

  async function starten() {
    const antwort = await fetch(REGELN_URL, { cache: 'no-cache' });
    if (!antwort.ok) {
      throw new Error('regeln.json konnte nicht geladen werden (HTTP ' + antwort.status + ').');
    }
    const regelsatz = await antwort.json();
    // Rückgabe für den Editor (Stufe 3): vorschau.aktualisiereRegelsatz(neueRegeln)
    return starteFormular(document.getElementById('vorschau'), regelsatz, { modus: 'vorschau' });
  }

  starten().catch(function (fehler) {
    // Fehlerbehandlung mit Meldung auf der Seite folgt in Stufe 3
    console.error(fehler);
  });
})();
