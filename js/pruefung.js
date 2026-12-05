/*
 * pruefung.js – reine Prüflogik ohne DOM-Zugriff.
 * Nimmt Regeln und Formularwerte entgegen und liefert für jede Regel,
 * ob sie erfüllt ist, samt Meldungstext. Wird in der App UND in der
 * Datei für die Studierenden verwendet (dort eingebettet), darf deshalb
 * weder auf document noch auf fetch zugreifen.
 */
'use strict';
