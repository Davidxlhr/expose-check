/*
 * editor.js – Regel-Editor für Lehrende (nur App, nicht in der Datei für die
 * Studierenden). Lehrende stellen hier die Vorgaben ein, ohne JSON zu kennen:
 * Titel, Katalog der Theorieschwerpunkte, jede Regel (aktiv, Parameter,
 * Wirkung, Meldung, Herkunft, entfernen), neue Regeln (Pflichtangabe,
 * Zeichengrenze), Export und Import als Datei, Zurücksetzen auf den Standard.
 * Braucht pruefung.js (vorher laden). Holt selbst nichts per fetch, das
 * Laden des Standards übernimmt app.js (optionen.ladeStandard).
 *
 * Klassisches Skript (kein Modul). Nach außen sichtbar ist nur:
 *   starteEditor(wurzelElement, { ladeStandard, beiAenderung, studierendenDatei })
 *     ladeStandard(): Promise mit den Daten aus data/regeln.json; bei einem
 *       Fehler ein Error mit verständlichem deutschem Text (message)
 *     beiAenderung(regelsatz): bekommt nach jeder gültigen Änderung eine Kopie
 *       des Regelsatzes (laut pruefeRegelsatz gültig) oder null, wenn es noch
 *       keinen Regelsatz gibt (Standard konnte nicht geladen werden)
 *     studierendenDatei(regelsatz) (optional): erstellt die Datei für die
 *       Studierenden (export.js) und liefert ein Promise mit { name }; bei
 *       einem Fehler ein Error mit verständlichem Text. Ohne diese Option
 *       fehlt der Bereich „Datei für Studierende“.
 *   Rückgabe: { gibRegelsatz() } (Kopie oder null)
 *
 * Grundsatz: zustand.regelsatz ist immer gültig. Jede Änderung wird erst an
 * einer Kopie mit pruefeRegelsatz geprüft und nur übernommen, wenn sie passt.
 * Ungültige Eingaben bleiben im Feld stehen, werden am Feld erklärt
 * (zustand.offen) und nicht übernommen.
 * Alle IDs beginnen mit „editor-“, damit sie nie mit den IDs des Formulars
 * in der Vorschau zusammenstoßen. Regeln und Schwerpunkte bekommen eine
 * laufende Nummer (Schlüssel), die nach dem Entfernen nicht neu vergeben wird.
 */
(function (global) {
  'use strict';

  const STATUS_ID = 'editor-statusmeldung';
  const REGELSATZ_FORMAT = 'expose-check-regelsatz';
  const REGELSATZ_VERSION = 1;
  const MAX_FEHLER_IM_IMPORT = 10;

  /* Felder des Formulars, lesbar benannt (Reihenfolge wie im Formular) */
  const FELDER = {
    'arbeitsform': { name: 'Arbeitsform', art: 'auswahl' },
    'notenform': { name: 'Benotung', art: 'auswahl' },
    'projekttitel': { name: 'Projekttitel', art: 'text' },
    'person.name': { name: 'Name jeder Person', art: 'text' },
    'person.matrikelnummer': { name: 'Matrikelnummer jeder Person', art: 'text' },
    'person.schwerpunkt': { name: 'Theorieschwerpunkt jeder Person', art: 'auswahl' },
    'problem': { name: 'Problem', art: 'text' },
    'zweck': { name: 'Zweck', art: 'text' }
  };

  /* Vorschläge für die Meldung einer neuen Pflichtangabe */
  const PFLICHT_MELDUNGEN = {
    'arbeitsform': 'Wählen Sie, ob es eine Einzel- oder Gruppenarbeit ist.',
    'notenform': 'Wählen Sie, ob die Gruppe eine gemeinsame Note oder Einzelnoten erhält.',
    'person.name': 'Geben Sie den vollständigen Namen ein.',
    'person.matrikelnummer': 'Geben Sie die Matrikelnummer ein.',
    'person.schwerpunkt': 'Wählen Sie einen Theorieschwerpunkt.'
  };

  /*
   * Parameter, die sich im Editor ändern lassen. Der Feldbezug einer Regel
   * wird nicht geändert (für ein anderes Feld legt man eine neue Regel an).
   */
  const PARAMETER = {
    zeichengrenze: {
      schluessel: 'max', label: 'Höchstzahl der Zeichen', min: 1, beispiel: '700',
      hinweis: 'Ganze Zahl ab 1, zum Beispiel 700. Leerzeichen und Zeilenumbrüche zählen mit.'
    },
    hoechstanzahl: {
      schluessel: 'max', label: 'Höchstzahl der Personen in einer Gruppe', min: 2, beispiel: '3',
      hinweis: 'Ganze Zahl ab 2. Eine Gruppe hat mindestens 2 Personen, eine Einzelarbeit genau 1.'
    },
    format: {
      schluessel: 'laenge', label: 'Anzahl der Ziffern', min: 1, beispiel: '6',
      hinweis: 'Ganze Zahl ab 1. Erlaubt sind dann genau so viele Ziffern von 0 bis 9.'
    },
    frist: {
      schluessel: 'datum', label: 'Datum der Frist', datum: true,
      hinweis: 'Format TT.MM.JJJJ. Bis einschließlich zu diesem Tag gilt die Frist als eingehalten.'
    }
  };

  /* Welche Platzhalter in der Meldung erlaubt sind und wofür sie stehen */
  const PLATZHALTER = {
    zeichengrenze: { max: 'die Höchstzahl der Zeichen' },
    hoechstanzahl: { max: 'die Höchstzahl der Personen' },
    format: { laenge: 'die Anzahl der Ziffern' },
    frist: { datum: 'das Datum der Frist' },
    pflichtangabe: {},
    eindeutigkeit: {}
  };
  const ALLE_PLATZHALTER = ['max', 'laenge', 'datum', 'anzahl'];

  /* Fehlerübersicht, wenn Export oder Datei für Studierende an ungültigen Eingaben scheitern */
  const ANLAESSE = {
    export: { id: 'editor-export-fehler', titel: 'Export nicht möglich: ', knopf: 'exportKnopf' },
    studierende: { id: 'editor-studierende-fehler', titel: 'Datei nicht erstellt: ', knopf: 'studierendenKnopf' }
  };

  const SCHWERE_TEXTE = {
    verletzt: 'Fehler: „Exposé erzeugen“ geht erst, wenn die Regel erfüllt ist',
    hinweis: 'Hinweis: Studierende sehen die Meldung, können das Exposé aber trotzdem erzeugen'
  };

  /* ------------------------------------------------------------------ */
  /* Kleine Hilfsfunktionen (wie in formular.js)                         */
  /* ------------------------------------------------------------------ */

  /**
   * Erzeugt ein Element. attribute: true → leeres Attribut (z. B. required),
   * false/null/undefined → weglassen, "text" → textContent.
   */
  function el(tag, attribute, kinder) {
    const element = document.createElement(tag);
    Object.keys(attribute || {}).forEach(function (name) {
      const wert = attribute[name];
      if (wert === false || wert === null || wert === undefined) {
        return;
      }
      if (name === 'text') {
        element.textContent = wert;
      } else {
        element.setAttribute(name, wert === true ? '' : String(wert));
      }
    });
    (kinder || []).forEach(function (kind) {
      if (kind) {
        element.append(kind);
      }
    });
    return element;
  }

  function kopie(wert) {
    return JSON.parse(JSON.stringify(wert));
  }

  function zweistellig(zahl) {
    return String(zahl).padStart(2, '0');
  }

  /** Date → "2026-12-06" (Ortszeit, für den Dateinamen) */
  function isoDatum(datum) {
    return datum.getFullYear() + '-' + zweistellig(datum.getMonth() + 1) + '-' + zweistellig(datum.getDate());
  }

  /** "2026-11-06" → "06.11.2026" */
  function datumDeutsch(iso) {
    const teile = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    return teile ? teile[3] + '.' + teile[2] + '.' + teile[1] : iso;
  }

  function anzahlText(anzahl, einzahl, mehrzahl) {
    return anzahl + ' ' + (anzahl === 1 ? einzahl : mehrzahl);
  }

  /** „Betreuende Lehrperson“ → „betreuende-lehrperson“ (für IDs von Zusatzfeldern) */
  function kennung(text) {
    return text.toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/, '');
  }

  /** Hängt -2, -3 … an, bis die ID noch nicht vergeben ist. */
  function freieId(basis, vergeben) {
    let id = basis;
    let nr = 2;
    while (vergeben.includes(id)) {
      id = basis + '-' + nr;
      nr += 1;
    }
    return id;
  }

  /**
   * Setzt die Fehler-IDs (endend auf „-fehler“) in aria-describedby, direkt
   * hinter den Hinweis (B9). Andere Verweise bleiben stehen.
   */
  function setzeFehlerVerweise(element, fehlerIds) {
    const alt = element.getAttribute('aria-describedby') || '';
    const verweise = alt.split(/\s+/).filter(function (id) {
      return id !== '' && !id.endsWith('-fehler');
    });
    let stelle = 0;
    verweise.forEach(function (id, index) {
      if (id.endsWith('-hinweis')) {
        stelle = index + 1;
      }
    });
    verweise.splice.apply(verweise, [stelle, 0].concat(fehlerIds));
    const neu = verweise.join(' ');
    if (neu === alt) {
      return;
    }
    if (neu) {
      element.setAttribute('aria-describedby', neu);
    } else {
      element.removeAttribute('aria-describedby');
    }
  }

  /** Nur die bekannten Teile eines (gültigen) Regelsatzes, in fester Reihenfolge */
  function bereinige(daten) {
    return {
      format: REGELSATZ_FORMAT,
      version: REGELSATZ_VERSION,
      titel: daten.titel.trim(),
      schwerpunkte: daten.schwerpunkte.map(function (s) {
        return { nr: s.nr, titel: s.titel.trim() };
      }),
      zusatzfelder: daten.zusatzfelder.map(function (z) {
        return { id: z.id, label: z.label.trim(), art: z.art };
      }),
      regeln: daten.regeln.map(function (r) {
        return {
          id: r.id,
          typ: r.typ,
          bezeichnung: r.bezeichnung.trim(),
          aktiv: r.aktiv,
          schwere: r.schwere,
          bedingung: r.bedingung,
          parameter: kopie(r.parameter),
          meldung: r.meldung.trim(),
          herkunft: r.herkunft.trim()
        };
      })
    };
  }

  /* ------------------------------------------------------------------ */
  /* Editor                                                              */
  /* ------------------------------------------------------------------ */

  function starteEditor(wurzelElement, optionen) {
    const opt = optionen || {};
    if (!wurzelElement || typeof wurzelElement.append !== 'function') {
      throw new TypeError('starteEditor: wurzelElement muss ein HTML-Element sein.');
    }
    if (typeof opt.ladeStandard !== 'function' || typeof opt.beiAenderung !== 'function') {
      throw new TypeError('starteEditor: optionen.ladeStandard und optionen.beiAenderung müssen Funktionen sein.');
    }
    if (opt.studierendenDatei !== undefined && typeof opt.studierendenDatei !== 'function') {
      throw new TypeError('starteEditor: optionen.studierendenDatei muss eine Funktion sein.');
    }

    const zustand = {
      regelsatz: null, // immer gültig (oder null, solange nichts geladen ist)
      regelSchluessel: [], // laufende Nummer je Regel, gleiche Reihenfolge wie regelsatz.regeln
      schwerpunkte: [], // [{ schluessel, nr, titel }]; titel = zuletzt gültiger Titel, '' = noch keiner
      offen: new Map(), // Feld-ID → Fehlertext ungültiger Eingaben (nicht übernommen)
      ladefehler: null, // { text, liste, anlass } wenn data/regeln.json nicht geladen werden konnte
      neuAbgesendet: false, // „Regel anlegen“ wurde mit Fehlern abgeschickt: Fehler live aktualisieren
      dateiWirdErstellt: false // Datei für Studierende: Quelltexte werden gerade geholt
    };
    let naechsterSchluessel = 1;
    let statusTimer = null;
    let teile = {};

    const status = statusbereich();
    const grundtitel = document.title;

    aufbauenGeruest();
    wurzelElement.addEventListener('input', beiEingabe);
    wurzelElement.addEventListener('change', beiAenderungEreignis);
    wurzelElement.addEventListener('click', beiKlick);
    wurzelElement.addEventListener('submit', beiAbsenden);
    wurzelElement.addEventListener('keydown', beiTaste);
    ladeStandardRegelsatz('start');

    return {
      gibRegelsatz: function () {
        return zustand.regelsatz ? kopie(zustand.regelsatz) : null;
      }
    };

    /* ---------------- Statusbereich (B12) ---------------- */

    function statusbereich() {
      let bereich = document.getElementById(STATUS_ID);
      if (!bereich) {
        bereich = el('div', { id: STATUS_ID, role: 'status', class: 'visuell-versteckt' });
        document.body.append(bereich);
      }
      return bereich;
    }

    /** Leert erst und schreibt dann, damit auch dieselbe Meldung zweimal angesagt wird. */
    function ansagen(text) {
      clearTimeout(statusTimer);
      status.textContent = '';
      statusTimer = setTimeout(function () {
        status.textContent = text;
      }, 100);
    }

    /* ---------------- Gerüst ---------------- */

    /**
     * Fester Teil: Einleitung, Ladefehler, Bereich „Speichern und laden“.
     * Der Inhalt (Titel, Schwerpunkte, Regeln, neue Regel) hängt am Regelsatz
     * und wird bei Import und Zurücksetzen neu aufgebaut. Der feste Teil
     * bleibt stehen, damit der Fokus auf Import/Zurücksetzen nicht verloren geht.
     */
    function aufbauenGeruest() {
      teile.ladefehler = el('div', { id: 'editor-ladefehler', class: 'editor-ladefehler', tabindex: '-1', hidden: true });
      teile.inhalt = el('div', { class: 'editor-inhalt' }, [
        el('p', { text: 'Der Standard-Regelsatz wird geladen …' })
      ]);
      wurzelElement.replaceChildren(el('div', { class: 'editor' }, [
        el('p', { text: 'Stellen Sie hier die Vorgaben für Ihr Modul ein. Jede gültige Änderung wirkt sofort ' +
          'in der Vorschau. Ungültige Eingaben werden am Feld erklärt und nicht übernommen.' }),
        el('p', { text: 'Alle Felder sind Pflichtfelder, außer sie sind als (optional) gekennzeichnet.' }),
        teile.ladefehler,
        opt.studierendenDatei ? studierendenBereich() : null,
        dateiBereich(),
        teile.inhalt
      ]));
    }

    /**
     * Download der Datei für die Studierenden (export.js). Steht vor
     * „Regelsatz speichern und laden“, weil das der eigentliche Zweck der App ist.
     */
    function studierendenBereich() {
      teile.studierendenKnopf = el('button', {
        type: 'button',
        id: 'editor-studierende',
        class: 'knopf-haupt',
        'data-aktion': 'studierende',
        'aria-describedby': 'editor-studierende-hinweis',
        text: 'Datei für Studierende herunterladen'
      });
      teile.studierendenMeldung = el('p', { id: 'editor-studierende-meldung', class: 'erfolg' });
      return el('section', { class: 'editor-abschnitt editor-studierende', 'aria-labelledby': 'editor-studierende-titel' }, [
        el('h3', { id: 'editor-studierende-titel', text: 'Datei für Studierende' }),
        el('div', { class: 'editor-aktion' }, [
          el('p', {
            id: 'editor-studierende-hinweis',
            class: 'hinweis',
            text: 'Lädt eine HTML-Datei mit dem Formular und dem aktuellen Regelsatz herunter. Schicken Sie sie Ihren ' +
              'Studierenden, zum Beispiel per Mail. Sie öffnen die Datei per Doppelklick, auch ohne Internet.'
          }),
          teile.studierendenKnopf,
          teile.studierendenMeldung
        ])
      ]);
    }

    /** Export, Import und Zurücksetzen */
    function dateiBereich() {
      const titelId = 'editor-datei-titel';
      teile.importFeld = el('input', {
        type: 'file',
        id: 'editor-import',
        name: 'editor-import',
        accept: '.json,application/json',
        'aria-describedby': 'editor-import-hinweis'
      });
      teile.exportMeldung = el('p', { id: 'editor-export-meldung', class: 'erfolg' });
      teile.importMeldung = el('p', { id: 'editor-import-meldung', class: 'erfolg' });
      teile.zuruecksetzenMeldung = el('p', { id: 'editor-zuruecksetzen-meldung', class: 'erfolg' });
      teile.zuruecksetzen = el('button', {
        type: 'button',
        id: 'editor-zuruecksetzen',
        'data-aktion': 'zuruecksetzen',
        'aria-describedby': 'editor-zuruecksetzen-hinweis',
        text: 'Auf Standard zurücksetzen'
      });
      teile.zuruecksetzenHinweis = el('p', { id: 'editor-zuruecksetzen-hinweis', class: 'hinweis' });
      teile.exportKnopf = el('button', {
        type: 'button',
        id: 'editor-export',
        'data-aktion': 'exportieren',
        'aria-describedby': 'editor-export-hinweis',
        text: 'Regelsatz exportieren'
      });
      teile.export = el('div', { class: 'editor-aktion' }, [
        el('p', { id: 'editor-export-hinweis', class: 'hinweis', text: 'Lädt den Regelsatz als JSON-Datei ' +
          'herunter. Im Browser wird nichts gespeichert: Exportieren Sie den Regelsatz, wenn Sie ihn später ' +
          'weiterbearbeiten wollen.' }),
        teile.exportKnopf,
        teile.exportMeldung
      ]);
      teile.zuruecksetzenBereich = el('div', { class: 'editor-aktion' }, [
        teile.zuruecksetzenHinweis,
        teile.zuruecksetzen,
        teile.zuruecksetzenMeldung
      ]);
      zeichneZuruecksetzenText();

      return el('section', { class: 'editor-abschnitt editor-datei', 'aria-labelledby': titelId }, [
        el('h3', { id: titelId, text: 'Regelsatz speichern und laden' }),
        teile.export,
        el('div', { class: 'feld editor-aktion' }, [
          el('label', { for: 'editor-import', 'data-text': 'Regelsatz importieren', text: 'Regelsatz importieren' }),
          el('p', {
            id: 'editor-import-hinweis',
            class: 'hinweis',
            text: 'JSON-Datei, die Sie mit „Regelsatz exportieren“ erstellt haben. Der aktuelle Regelsatz wird ' +
              'dabei ersetzt. Passt die Datei nicht, bleibt er unverändert.'
          }),
          teile.importFeld,
          teile.importMeldung
        ]),
        teile.zuruecksetzenBereich
      ]);
    }

    /** Ohne Regelsatz ist Zurücksetzen einfach ein neuer Versuch, den Standard zu laden. */
    function zeichneZuruecksetzenText() {
      if (zustand.regelsatz) {
        teile.zuruecksetzen.textContent = 'Auf Standard zurücksetzen';
        teile.zuruecksetzenHinweis.textContent = 'Lädt den Standard-Regelsatz neu. Alle Änderungen gehen dabei ' +
          'verloren. Vorher kommt eine Rückfrage.';
      } else {
        teile.zuruecksetzen.textContent = 'Standard-Regelsatz laden';
        teile.zuruecksetzenHinweis.textContent = 'Versucht erneut, den Standard-Regelsatz zu laden.';
      }
    }

    /* ---------------- Standard laden, Ladefehler ---------------- */

    /**
     * Lädt data/regeln.json über optionen.ladeStandard und prüft den Inhalt.
     * anlass: "start", "erneut" (nach einem Ladefehler) oder "zuruecksetzen". Bei einem Fehler bleibt der
     * aktuelle Regelsatz, wie er ist (oder es gibt weiter keinen), und der
     * Grund steht verständlich über dem Editor.
     */
    function ladeStandardRegelsatz(anlass) {
      Promise.resolve().then(opt.ladeStandard).then(function (daten) {
        const pruefung = global.pruefeRegelsatz(daten);
        if (!pruefung.gueltig) {
          const fehler = new Error('Die Datei data/regeln.json enthält keinen gültigen Regelsatz:');
          fehler.liste = pruefung.fehler;
          throw fehler;
        }
        return daten;
      }).then(function (daten) {
        zustand.ladefehler = null;
        zeichneLadefehler();
        setzeRegelsatz(daten);
        if (anlass !== 'start') {
          const text = anlass === 'zuruecksetzen'
            ? 'Der Regelsatz wurde auf den Standard „' + zustand.regelsatz.titel + '“ zurückgesetzt.'
            : 'Standard-Regelsatz „' + zustand.regelsatz.titel + '“ geladen.';
          teile.zuruecksetzenMeldung.textContent = text;
          teile.zuruecksetzen.focus();
          ansagen(text);
        }
      }, function (fehler) {
        const text = fehler && typeof fehler.message === 'string' && fehler.message
          ? fehler.message
          : 'Die Datei data/regeln.json konnte nicht geladen werden.';
        zustand.ladefehler = { text: text, liste: (fehler && fehler.liste) || [], anlass: anlass };
        zeichneLadefehler();
        if (!zustand.regelsatz) {
          teile.inhalt.replaceChildren(el('p', {
            text: 'Es ist noch kein Regelsatz geladen. Importieren Sie oben einen Regelsatz, um ihn zu bearbeiten.'
          }));
          opt.beiAenderung(null);
        }
        if (anlass === 'zuruecksetzen') {
          teile.ladefehler.focus(); // die Rückfrage ist weg, der Fehler ist jetzt das Wichtigste (B18)
        }
        ansagen('Fehler: Der Standard-Regelsatz konnte nicht geladen werden. ' + text);
      });
    }

    function zeichneLadefehler() {
      const f = zustand.ladefehler;
      const box = teile.ladefehler;
      if (!f) {
        box.hidden = true;
        box.replaceChildren();
        return;
      }
      const kinder = [
        el('p', {}, [el('strong', { text: 'Fehler:' }), ' Der Standard-Regelsatz konnte nicht geladen werden.']),
        el('p', { text: f.text })
      ];
      if (f.liste.length > 0) {
        kinder.push(fehlerListe(f.liste));
      }
      kinder.push(el('p', {
        text: zustand.regelsatz
          ? 'Der aktuelle Regelsatz bleibt unverändert.'
          : 'Sie können trotzdem einen Regelsatz importieren (unten bei „Regelsatz importieren“) oder es mit ' +
            '„Standard-Regelsatz laden“ erneut versuchen.'
      }));
      box.replaceChildren.apply(box, kinder);
      box.hidden = false;
    }

    /** Liste der Gründe, bei sehr vielen nur die ersten */
    function fehlerListe(liste) {
      const ul = el('ul', {}, liste.slice(0, MAX_FEHLER_IM_IMPORT).map(function (text) {
        return el('li', { text: text });
      }));
      if (liste.length > MAX_FEHLER_IM_IMPORT) {
        ul.append(el('li', {
          text: 'und ' + anzahlText(liste.length - MAX_FEHLER_IM_IMPORT, 'weiterer Fehler', 'weitere Fehler') + '.'
        }));
      }
      return ul;
    }

    /* ---------------- Regelsatz übernehmen ---------------- */

    /** Neuer Regelsatz (Start, Import, Zurücksetzen): Editor neu aufbauen. */
    function setzeRegelsatz(daten) {
      zustand.regelsatz = bereinige(daten);
      zustand.regelSchluessel = zustand.regelsatz.regeln.map(function () { return naechsterSchluessel++; });
      zustand.schwerpunkte = zustand.regelsatz.schwerpunkte.map(function (s) {
        return { schluessel: naechsterSchluessel++, nr: s.nr, titel: s.titel };
      });
      zustand.offen.clear();
      zustand.neuAbgesendet = false;
      entferneEingabeUebersicht();
      zeichneZuruecksetzenText();
      zeichneInhalt();
      aktualisiereTitel(); // alte Fehlerübersichten sind mit dem Neuaufbau weg
      uebernehmen();
    }

    /**
     * Probiert eine Änderung an einer Kopie aus. Ist der Regelsatz danach
     * gültig, wird er übernommen und an die Vorschau gegeben; sonst bleibt
     * alles, wie es war, und der erste Grund kommt zurück.
     */
    function aendere(aenderung) {
      const probe = kopie(zustand.regelsatz);
      aenderung(probe);
      const pruefung = global.pruefeRegelsatz(probe);
      if (!pruefung.gueltig) {
        return pruefung.fehler[0];
      }
      zustand.regelsatz = probe;
      uebernehmen();
      return null;
    }

    function uebernehmen() {
      // ein Ladefehler (z. B. beim Zurücksetzen) ist nach der nächsten Änderung überholt
      if (zustand.ladefehler && zustand.regelsatz) {
        zustand.ladefehler = null;
        zeichneLadefehler();
      }
      // Erfolgsmeldungen beziehen sich auf einen früheren Stand
      teile.exportMeldung.textContent = '';
      teile.importMeldung.textContent = '';
      teile.zuruecksetzenMeldung.textContent = '';
      if (teile.studierendenMeldung) {
        zeigeStudierendenMeldung('', false);
      }
      opt.beiAenderung(kopie(zustand.regelsatz));
    }

    /* ---------------- Inhalt aufbauen ---------------- */

    function zeichneInhalt() {
      teile.regelListe = el('div', { class: 'regel-liste' });
      zustand.regelsatz.regeln.forEach(function (regel, index) {
        teile.regelListe.append(regelElement(regel, zustand.regelSchluessel[index], false));
      });

      const einstellungen = el('form', { class: 'editor-formular', novalidate: true }, [
        allgemeinBereich(),
        schwerpunktBereich(),
        el('section', { class: 'editor-abschnitt', 'aria-labelledby': 'editor-regeln-titel' }, [
          el('h3', { id: 'editor-regeln-titel', tabindex: '-1', text: 'Regeln' }),
          el('p', { text: 'Klappen Sie eine Regel auf, um sie zu ändern. Abgeschaltete Regeln wirken nicht im ' +
            'Formular, bleiben aber im Regelsatz.' }),
          teile.regelListe
        ])
      ]);
      teile.einstellungen = einstellungen;
      teile.inhalt.replaceChildren(einstellungen, neueRegelBereich());
    }

    function allgemeinBereich() {
      return el('section', { class: 'editor-abschnitt', 'aria-labelledby': 'editor-allgemein-titel' }, [
        el('h3', { id: 'editor-allgemein-titel', text: 'Allgemein' }),
        textfeld({
          id: 'editor-titel',
          label: 'Titel des Regelsatzes',
          hinweis: 'Steht im Formular über dem Exposé, zum Beispiel „Web Technologie – WS 2026“.',
          wert: zustand.regelsatz.titel,
          data: { 'data-e': 'titel' },
          pflicht: true
        })
      ]);
    }

    /* ---------------- Theorieschwerpunkte ---------------- */

    function schwerpunktBereich() {
      teile.schwerpunktListe = el('ol', { class: 'schwerpunkt-liste' });
      zustand.schwerpunkte.forEach(function (s) {
        teile.schwerpunktListe.append(schwerpunktZeile(s));
      });
      teile.schwerpunktMeldung = el('p', { id: 'editor-schwerpunkt-meldung', class: 'meldung' });
      return el('section', { class: 'editor-abschnitt', 'aria-labelledby': 'editor-schwerpunkte-titel' }, [
        el('h3', { id: 'editor-schwerpunkte-titel', text: 'Theorieschwerpunkte' }),
        el('fieldset', { class: 'schwerpunkte', 'aria-describedby': 'editor-schwerpunkte-hinweis' }, [
          el('legend', { text: 'Katalog der Theorieschwerpunkte' }),
          el('p', {
            id: 'editor-schwerpunkte-hinweis',
            class: 'hinweis',
            text: 'Studierende wählen daraus ihren Schwerpunkt. Es muss mindestens einer bleiben. Die Nummern ' +
              'bleiben beim Entfernen erhalten, damit gespeicherte Entwürfe weiter passen.'
          }),
          teile.schwerpunktListe,
          el('div', { class: 'hinzufuegen' }, [
            el('button', { type: 'button', 'data-aktion': 'schwerpunkt-hinzufuegen', id: 'editor-schwerpunkt-hinzufuegen', text: 'Schwerpunkt hinzufügen' })
          ]),
          teile.schwerpunktMeldung
        ])
      ]);
    }

    function schwerpunktZeile(s) {
      const id = 'editor-s' + s.schluessel + '-titel';
      const name = 'Schwerpunkt ' + s.nr;
      return el('li', { class: 'schwerpunkt', 'data-sp': s.schluessel }, [
        el('div', { class: 'feld' }, [
          el('label', { for: id, 'data-text': name, text: name }),
          el('input', {
            type: 'text', id: id, name: id, value: s.titel, required: true,
            'data-e': 'sp-titel', 'data-sp': s.schluessel
          })
        ]),
        el('button', {
          type: 'button',
          class: 'entfernen',
          'data-aktion': 'schwerpunkt-entfernen',
          'data-sp': s.schluessel,
          text: name + ' entfernen'
        })
      ]);
    }

    /** Katalog aus der Liste des Editors; neue Zeilen ohne Titel fehlen noch. */
    function katalog(liste) {
      return liste.filter(function (s) { return s.titel !== ''; }).map(function (s) {
        return { nr: s.nr, titel: s.titel };
      });
    }

    function schwerpunktHinzufuegen() {
      const nr = zustand.schwerpunkte.reduce(function (max, s) { return Math.max(max, s.nr); }, 0) + 1;
      const s = { schluessel: naechsterSchluessel++, nr: nr, titel: '' };
      zustand.schwerpunkte.push(s);
      teile.schwerpunktListe.append(schwerpunktZeile(s));
      teile.schwerpunktMeldung.textContent = '';
      const feld = document.getElementById('editor-s' + s.schluessel + '-titel');
      // noch ohne Titel: nicht im Regelsatz; der Fehler erscheint erst beim Verlassen oder Export
      zustand.offen.set(feld.id, 'Geben Sie einen Titel ein oder entfernen Sie den Schwerpunkt.');
      feld.focus();
      ansagen('Schwerpunkt ' + nr + ' hinzugefügt. Geben Sie den Titel ein.');
    }

    /**
     * Entfernt eine Zeile. Der letzte Schwerpunkt mit Titel kann nicht weg;
     * der Knopf bleibt aktiv und erklärt das (B13). Fokus auf das Titelfeld,
     * das jetzt an derselben Stelle steht, sonst auf das vorige (B18).
     */
    function schwerpunktEntfernen(schluessel) {
      const index = zustand.schwerpunkte.findIndex(function (s) { return s.schluessel === schluessel; });
      if (index < 0) {
        return;
      }
      const s = zustand.schwerpunkte[index];
      const rest = zustand.schwerpunkte.filter(function (x) { return x !== s; });
      if (katalog(rest).length === 0) {
        const text = 'Schwerpunkt ' + s.nr + ' kann nicht entfernt werden: Es muss mindestens ein Schwerpunkt ' +
          'mit Titel bleiben.';
        teile.schwerpunktMeldung.textContent = text;
        ansagen(text);
        return;
      }
      if (s.titel !== '') {
        const fehler = aendere(function (rs) { rs.schwerpunkte = katalog(rest); });
        if (fehler) {
          teile.schwerpunktMeldung.textContent = fehler;
          ansagen(fehler);
          return;
        }
      }
      zustand.schwerpunkte = rest;
      zustand.offen.delete('editor-s' + schluessel + '-titel');
      teile.schwerpunktListe.querySelector('[data-sp="' + schluessel + '"]').remove();
      teile.schwerpunktMeldung.textContent = '';
      aktualisiereUebersichten();
      const ziel = zustand.schwerpunkte[Math.min(index, zustand.schwerpunkte.length - 1)];
      document.getElementById('editor-s' + ziel.schluessel + '-titel').focus();
      ansagen('Schwerpunkt ' + s.nr + ' entfernt.');
    }

    /* ---------------- Regeln ---------------- */

    function regelIndex(schluessel) {
      return zustand.regelSchluessel.indexOf(schluessel);
    }

    function zusatzfeld(rs, feld) {
      if (typeof feld !== 'string' || !feld.startsWith('zusatz.')) {
        return null;
      }
      const id = feld.slice('zusatz.'.length);
      return rs.zusatzfelder.filter(function (z) { return z.id === id; })[0] || null;
    }

    /** Lesbarer Name eines Feldes: „Problem“, „Name jeder Person“, Zusatzfeld mit seiner Beschriftung */
    function feldName(feld, rs) {
      const z = zusatzfeld(rs || zustand.regelsatz, feld);
      if (z) {
        return z.label;
      }
      return FELDER[feld] ? FELDER[feld].name : feld;
    }

    /** Ein Satz, was die Regel bewirkt (steht oben in der aufgeklappten Regel) */
    function artText(regel) {
      const p = regel.parameter;
      const name = '„' + feldName(p.feld) + '“';
      let text;
      if (regel.typ === 'pflichtangabe') {
        const auswahl = FELDER[p.feld] && FELDER[p.feld].art === 'auswahl';
        text = 'Pflichtangabe: Im Feld ' + name + (auswahl ? ' muss etwas ausgewählt sein.' : ' muss etwas stehen.');
        if (zusatzfeld(zustand.regelsatz, p.feld)) {
          text += ' Das Feld erscheint nur im Formular, solange diese Regel aktiv ist.';
        }
      } else if (regel.typ === 'zeichengrenze') {
        text = 'Zeichengrenze für das Feld ' + name + '.';
      } else if (regel.typ === 'hoechstanzahl') {
        text = 'Höchstanzahl: Wie viele Personen eine Gruppe haben darf.';
      } else if (regel.typ === 'format') {
        text = 'Format: Im Feld ' + name + ' stehen nur Ziffern, genau so viele wie unten angegeben.';
      } else if (regel.typ === 'eindeutigkeit') {
        text = 'Eindeutigkeit: Im Feld ' + name + ' gibt jede Person etwas anderes an.';
      } else {
        text = 'Frist: Nach diesem Datum sehen Studierende die Meldung.';
      }
      if (regel.bedingung === 'gruppe') {
        text += p.feld === 'notenform'
          ? ' Gilt nur bei Gruppenarbeit, weil die Benotung nur dann abgefragt wird.'
          : ' Gilt nur bei Gruppenarbeit.';
      }
      return text;
    }

    /** Kurzfassung für die Zeile zum Aufklappen */
    function kurzText(regel) {
      const p = regel.parameter;
      let text;
      if (regel.typ === 'pflichtangabe') {
        text = 'Pflichtangabe: ' + feldName(p.feld);
      } else if (regel.typ === 'zeichengrenze') {
        text = feldName(p.feld) + ': höchstens ' + p.max + ' Zeichen';
      } else if (regel.typ === 'hoechstanzahl') {
        text = 'höchstens ' + p.max + ' Personen pro Gruppe';
      } else if (regel.typ === 'format') {
        text = feldName(p.feld) + ': ' + anzahlText(p.laenge, 'Ziffer', 'Ziffern');
      } else if (regel.typ === 'eindeutigkeit') {
        text = 'Eindeutigkeit: ' + feldName(p.feld);
      } else {
        text = 'Frist bis ' + datumDeutsch(p.datum);
      }
      text += regel.schwere === 'hinweis' ? ', nur Hinweis' : ', blockiert';
      return text;
    }

    /**
     * Eine Regel als details/summary (übersichtlich zum Auf- und Zuklappen,
     * nativ per Tastatur) mit einem fieldset für ihre Felder (B4).
     */
    function regelElement(regel, schluessel, offenAnzeigen) {
      const p = 'editor-r' + schluessel + '-';
      const kinder = [
        el('legend', { class: 'visuell-versteckt', text: 'Regel „' + regel.bezeichnung + '“' }),
        el('p', { class: 'regel-art', id: p + 'art' }),
        el('div', { class: 'auswahl' }, [
          el('input', { type: 'checkbox', id: p + 'aktiv', name: p + 'aktiv', checked: regel.aktiv, 'data-e': 'aktiv' }),
          el('label', { for: p + 'aktiv', text: 'Aktiv (die Regel wirkt im Formular)' })
        ]),
        textfeld({
          id: p + 'bezeichnung',
          label: 'Bezeichnung',
          hinweis: 'Steht in der Prüfung unter dem Formular.',
          wert: regel.bezeichnung,
          data: { 'data-e': 'bezeichnung' },
          pflicht: true
        })
      ];

      const parameter = PARAMETER[regel.typ];
      if (parameter) {
        kinder.push(textfeld({
          id: p + parameter.schluessel,
          label: parameter.label,
          hinweis: parameter.hinweis,
          wert: String(regel.parameter[parameter.schluessel]),
          datum: parameter.datum,
          zahl: !parameter.datum,
          data: { 'data-e': 'param', 'data-param': parameter.schluessel },
          pflicht: true
        }));
      }

      const z = regel.typ === 'pflichtangabe' ? zusatzfeld(zustand.regelsatz, regel.parameter.feld) : null;
      if (z) {
        kinder.push(
          textfeld({
            id: p + 'zusatz-label',
            label: 'Beschriftung des Feldes',
            hinweis: 'So steht das Feld im Formular.',
            wert: z.label,
            data: { 'data-e': 'zusatz-label' },
            pflicht: true
          }),
          radiogruppe(p + 'zusatz-art', 'Art des Feldes', [
            ['einzeilig', 'Einzeilig: für kurze Angaben'],
            ['mehrzeilig', 'Mehrzeilig: für längere Texte']
          ], z.art, 'zusatz-art')
        );
      }

      kinder.push(
        radiogruppe(p + 'schwere', 'Wirkung, wenn die Regel nicht erfüllt ist', [
          ['verletzt', SCHWERE_TEXTE.verletzt],
          ['hinweis', SCHWERE_TEXTE.hinweis]
        ], regel.schwere, 'schwere'),
        textfeld({
          id: p + 'meldung',
          label: 'Meldung',
          hinweis: meldungHinweis(regel.typ),
          wert: regel.meldung,
          mehrzeilig: true,
          data: { 'data-e': 'meldung' },
          pflicht: true
        }),
        textfeld({
          id: p + 'herkunft',
          label: 'Herkunft (optional)',
          hinweis: 'Woher die Vorgabe stammt, zum Beispiel „Rahmenbedingungen, Folie 18“.',
          wert: regel.herkunft,
          data: { 'data-e': 'herkunft' }
        }),
        el('div', { class: 'hinzufuegen' }, [
          el('button', {
            type: 'button',
            class: 'entfernen',
            id: p + 'entfernen',
            'data-aktion': 'regel-entfernen',
            'aria-describedby': p + 'entfernen-meldung'
          }),
          el('p', { id: p + 'entfernen-meldung', class: 'meldung' })
        ])
      );

      const details = el('details', { class: 'regel', 'data-schluessel': schluessel, open: offenAnzeigen }, [
        el('summary', {}, [
          el('span', { class: 'regel-name' }),
          el('span', { class: 'visuell-versteckt', text: ', ' }),
          el('span', { class: 'regel-kurz' }),
          el('span', { class: 'regel-aus' })
        ]),
        el('fieldset', { class: 'regel-felder' }, kinder)
      ]);
      zeichneRegelKopf(details, regel);
      return details;
    }

    /** Texte, die von den Werten der Regel abhängen (nach jeder Änderung) */
    function zeichneRegelKopf(details, regel) {
      const schluessel = details.getAttribute('data-schluessel');
      const p = 'editor-r' + schluessel + '-';
      details.querySelector('.regel-name').textContent = regel.bezeichnung;
      details.querySelector('.regel-kurz').textContent = kurzText(regel);
      // „abgeschaltet“ als Text, nicht nur über Farbe (B14)
      details.querySelector('.regel-aus').textContent = regel.aktiv ? '' : ', abgeschaltet';
      details.querySelector('legend').textContent = 'Regel „' + regel.bezeichnung + '“';
      details.querySelector('.regel-art').textContent = artText(regel);
      // details hängt beim Aufbau noch nicht im Dokument: querySelector statt getElementById
      details.querySelector('[id="' + p + 'entfernen"]').textContent = 'Regel „' + regel.bezeichnung + '“ entfernen';
    }

    function zeichneAlleKoepfe() {
      teile.regelListe.querySelectorAll('details.regel').forEach(function (details) {
        const index = regelIndex(Number(details.getAttribute('data-schluessel')));
        zeichneRegelKopf(details, zustand.regelsatz.regeln[index]);
      });
    }

    function meldungHinweis(typ) {
      let text = 'Diese Meldung sehen Studierende, wenn die Regel nicht erfüllt ist. Sagen Sie darin, was zu tun ist.';
      const platzhalter = Object.keys(PLATZHALTER[typ]);
      if (platzhalter.length > 0) {
        text += ' ' + platzhalter.map(function (name) {
          return '{' + name + '} wird durch ' + PLATZHALTER[typ][name] + ' ersetzt.';
        }).join(' ');
      }
      return text;
    }

    /**
     * Textfeld mit sichtbarem Label (B3) und Hinweis davor (B16).
     * e: { id, label, hinweis, wert, mehrzeilig, datum, zahl, data, pflicht }
     */
    function textfeld(e) {
      const kinder = [el('label', { for: e.id, 'data-text': e.label, text: e.label })];
      if (e.hinweis) {
        kinder.push(el('p', { id: e.id + '-hinweis', class: 'hinweis', text: e.hinweis }));
      }
      const attribute = Object.assign({
        id: e.id,
        name: e.id,
        required: Boolean(e.pflicht),
        'aria-describedby': e.hinweis ? e.id + '-hinweis' : null
      }, e.data || {});
      let eingabe;
      if (e.mehrzeilig) {
        attribute.rows = 3;
        eingabe = el('textarea', attribute);
      } else {
        attribute.type = e.datum ? 'date' : 'text';
        if (e.zahl) {
          // Zahl als Text mit Zifferntastatur, nicht type="number" (Mausrad, „e“), Muster trägt die Regel (B8)
          attribute.inputmode = 'numeric';
          attribute.pattern = '[0-9]+';
          attribute.class = 'kurz';
        }
        if (e.datum) {
          attribute.class = 'kurz';
        }
        eingabe = el('input', attribute);
      }
      eingabe.value = e.wert;
      kinder.push(eingabe);
      return el('div', { class: 'feld' }, kinder);
    }

    /** Radiogruppe im fieldset mit legend (B4); IDs <basis>-<wert> */
    function radiogruppe(basis, legende, optionenListe, gewaehlt, art) {
      const gruppe = el('fieldset', { class: 'auswahlgruppe' }, [el('legend', { text: legende })]);
      optionenListe.forEach(function (option) {
        const id = basis + '-' + option[0];
        gruppe.append(el('div', { class: 'auswahl' }, [
          el('input', {
            type: 'radio', id: id, name: basis, value: option[0],
            checked: gewaehlt === option[0], 'data-e': art
          }),
          el('label', { for: id, text: option[1] })
        ]));
      });
      return gruppe;
    }

    /* ---------------- Eingaben prüfen und übernehmen ---------------- */

    /** Ganze Zahl ab min aus dem Text oder ein Fehlertext */
    function pruefeZahl(text, param) {
      const wert = text.trim();
      if (wert === '') {
        return { ok: false, fehler: 'Geben Sie eine Zahl ein, zum Beispiel ' + param.beispiel + '.' };
      }
      if (!/^[0-9]+$/.test(wert)) {
        return { ok: false, fehler: 'Geben Sie nur Ziffern ein, zum Beispiel ' + param.beispiel + '.' };
      }
      if (wert.length > 9) {
        return { ok: false, fehler: 'Geben Sie eine kleinere Zahl ein.' };
      }
      const zahl = Number(wert);
      if (zahl < param.min) {
        return { ok: false, fehler: 'Geben Sie eine Zahl ab ' + param.min + ' ein.' };
      }
      return { ok: true, wert: zahl };
    }

    /** Platzhalter, die der Typ nicht kennt, würden Studierende als „{max}“ lesen. */
    function pruefeMeldung(text, typ) {
      const wert = text.trim();
      if (wert === '') {
        return { ok: false, fehler: 'Geben Sie eine Meldung ein.' };
      }
      const erlaubt = Object.keys(PLATZHALTER[typ]);
      const falsch = ALLE_PLATZHALTER.filter(function (name) {
        return wert.includes('{' + name + '}') && !erlaubt.includes(name);
      });
      if (falsch.length > 0) {
        const liste = falsch.map(function (name) { return '{' + name + '}'; }).join(' und ');
        return {
          ok: false,
          fehler: 'Entfernen Sie ' + liste + ' aus der Meldung' + (erlaubt.length > 0
            ? ', hier geht nur {' + erlaubt[0] + '}.'
            : ', hier gibt es keine Platzhalter.')
        };
      }
      return { ok: true, wert: wert };
    }

    function pruefeNichtLeer(text, fehler) {
      const wert = text.trim();
      return wert === '' ? { ok: false, fehler: fehler } : { ok: true, wert: wert };
    }

    /** Prüft eine Eingabe im Editor; liefert { ok, wert } oder { ok: false, fehler }. */
    function pruefeEingabe(art, eingabe, regel) {
      switch (art) {
        case 'titel':
          return pruefeNichtLeer(eingabe.value, 'Geben Sie einen Titel ein.');
        case 'sp-titel':
          return pruefeNichtLeer(eingabe.value, 'Geben Sie einen Titel ein oder entfernen Sie den Schwerpunkt.');
        case 'bezeichnung':
          return pruefeNichtLeer(eingabe.value, 'Geben Sie eine Bezeichnung ein.');
        case 'zusatz-label':
          return pruefeNichtLeer(eingabe.value, 'Geben Sie eine Beschriftung für das Feld ein.');
        case 'meldung':
          return pruefeMeldung(eingabe.value, regel.typ);
        case 'herkunft':
          return { ok: true, wert: eingabe.value.trim() };
        case 'aktiv':
          return { ok: true, wert: eingabe.checked };
        case 'schwere':
        case 'zusatz-art':
          return { ok: true, wert: eingabe.value };
        case 'param': {
          const param = PARAMETER[regel.typ];
          if (param.datum) {
            // ein unvollständiges Datum liefert im Datumsfeld ""
            return /^\d{4}-\d{2}-\d{2}$/.test(eingabe.value)
              ? { ok: true, wert: eingabe.value }
              : { ok: false, fehler: 'Geben Sie ein vollständiges Datum ein.' };
          }
          return pruefeZahl(eingabe.value, param);
        }
        default:
          return { ok: false, fehler: 'Unbekanntes Feld.' };
      }
    }

    /** Schreibt einen geprüften Wert in die Kopie des Regelsatzes. */
    function schreibe(rs, art, index, wert, eingabe) {
      const regel = rs.regeln[index];
      if (art === 'titel') {
        rs.titel = wert;
      } else if (art === 'param') {
        regel.parameter[eingabe.getAttribute('data-param')] = wert;
      } else if (art === 'zusatz-label') {
        zusatzfeld(rs, regel.parameter.feld).label = wert;
      } else if (art === 'zusatz-art') {
        zusatzfeld(rs, regel.parameter.feld).art = wert;
      } else {
        regel[art] = wert; // aktiv, bezeichnung, schwere, meldung, herkunft
      }
    }

    /**
     * Eine Eingabe im Einstellungs-Formular: prüfen und, wenn sie passt, sofort
     * übernehmen (Vorschau passt sich an). Sonst bleibt der Fehler gemerkt.
     */
    function bearbeite(eingabe) {
      const art = eingabe.getAttribute('data-e');
      const details = eingabe.closest('details.regel');
      const index = details ? regelIndex(Number(details.getAttribute('data-schluessel'))) : -1;
      const regel = index >= 0 ? zustand.regelsatz.regeln[index] : null;
      const pruefung = pruefeEingabe(art, eingabe, regel);
      if (!pruefung.ok) {
        merkeFehler(eingabe, pruefung.fehler);
        return;
      }

      let fehler;
      if (art === 'sp-titel') {
        const schluessel = Number(eingabe.getAttribute('data-sp'));
        const liste = zustand.schwerpunkte.map(function (s) {
          return s.schluessel === schluessel ? { schluessel: s.schluessel, nr: s.nr, titel: pruefung.wert } : s;
        });
        fehler = aendere(function (rs) { rs.schwerpunkte = katalog(liste); });
        if (!fehler) {
          zustand.schwerpunkte = liste;
        }
      } else {
        fehler = aendere(function (rs) { schreibe(rs, art, index, pruefung.wert, eingabe); });
      }
      if (fehler) {
        merkeFehler(eingabe, fehler);
        return;
      }
      vergissFehler(eingabe);
      if (art === 'zusatz-label') {
        zeichneAlleKoepfe(); // auch Zeichengrenzen auf diesem Feld nennen seine Beschriftung
      } else if (details) {
        zeichneRegelKopf(details, zustand.regelsatz.regeln[index]);
      }
      if (details) {
        if (art === 'bezeichnung') {
          // der Name der Regel steht in den Fehlertexten ihrer Felder
          details.querySelectorAll('[aria-invalid="true"]').forEach(zeigeFehler);
        }
      }
      if (art === 'zusatz-label') {
        aktualisiereNeuFelder();
      }
    }

    /* ---------------- Fehler am Feld (B9) ---------------- */

    /**
     * Worauf sich ein Fehler bezieht, kurz: in einer Regel ihre Bezeichnung
     * („Gruppengröße“), sonst die Beschriftung des Feldes („Schwerpunkt 3“).
     * Wird zu „Fehler bei „Gruppengröße“: …“. Welches Feld der Regel gemeint
     * ist, sagt der Fehlertext selbst; am Feld steht ohnehin die Beschriftung.
     */
    function bezug(eingabe) {
      const details = eingabe.closest('details.regel');
      if (details) {
        return '„' + zustand.regelsatz.regeln[regelIndex(Number(details.getAttribute('data-schluessel')))].bezeichnung + '“';
      }
      return '„' + (eingabe.labels && eingabe.labels[0] ? eingabe.labels[0].getAttribute('data-text') : eingabe.id) + '“';
    }

    function merkeFehler(eingabe, text) {
      zustand.offen.set(eingabe.id, text);
      if (eingabe.getAttribute('aria-invalid') === 'true') {
        zeigeFehler(eingabe); // schon sichtbar: Text live anpassen
      }
      aktualisiereUebersichten();
    }

    function vergissFehler(eingabe) {
      zustand.offen.delete(eingabe.id);
      setzeFeldfehler(eingabe, null);
      aktualisiereUebersichten();
    }

    function zeigeFehler(eingabe) {
      if (zustand.offen.has(eingabe.id)) {
        setzeFeldfehler(eingabe, bezug(eingabe) + ': ' + zustand.offen.get(eingabe.id));
      }
    }

    /**
     * Fehlertext zwischen Beschriftung/Hinweis und Feld: „Fehler bei „…“: …“
     * (sichtbar mit „Fehler“ vorne), aria-invalid und aria-describedby am Feld.
     * text null entfernt den Fehler.
     */
    function setzeFeldfehler(eingabe, text) {
      const id = eingabe.id + '-fehler';
      let absatz = document.getElementById(id);
      if (text === null) {
        if (absatz) {
          absatz.remove();
        }
        eingabe.removeAttribute('aria-invalid');
        setzeFehlerVerweise(eingabe, []);
        return;
      }
      if (!absatz) {
        absatz = el('p', { id: id, class: 'fehlertext' });
        eingabe.before(absatz);
      }
      if (absatz.getAttribute('data-text') !== text) {
        absatz.setAttribute('data-text', text);
        absatz.replaceChildren(el('strong', { text: 'Fehler' }), ' bei ' + text);
      }
      eingabe.setAttribute('aria-invalid', 'true');
      setzeFehlerVerweise(eingabe, [id]);
    }

    /* ---------------- Fehlerübersichten (B11) und Seitentitel ---------------- */

    /**
     * Übersicht mit Links zu den Feldern; Überschrift bekommt den Fokus.
     * eintraege: [{ id, text }] in der Reihenfolge der Seite.
     */
    function uebersicht(id, titel, einleitung, eintraege) {
      return el('div', { id: id, class: 'fehleruebersicht' }, [
        el('h4', { id: id + '-titel', tabindex: '-1', text: titel }),
        einleitung ? el('p', { text: einleitung }) : null,
        el('ul', { class: 'fehlerliste' }, eintraege.map(function (e) {
          return el('li', {}, [el('a', { href: '#' + e.id, 'data-ziel': e.id, text: e.text })]);
        }))
      ]);
    }

    function fehlerstellen(anzahl) {
      return anzahlText(anzahl, 'Fehlerstelle', 'Fehlerstellen');
    }

    /** Ungültige Eingaben in Seitenreihenfolge, mit dem Text wie am Feld */
    function offeneEintraege() {
      const liste = [];
      zustand.offen.forEach(function (fehler, id) {
        const eingabe = document.getElementById(id);
        if (eingabe) {
          liste.push({ id: id, eingabe: eingabe, text: bezug(eingabe) + ': ' + fehler });
        }
      });
      liste.sort(function (a, b) {
        return a.eingabe.compareDocumentPosition(b.eingabe) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
      });
      return liste;
    }

    /*
     * Export und Datei für Studierende gehen nur ohne ungültige Eingaben, sonst
     * fehlten Änderungen in der Datei, die im Editor zu sehen sind. Der Knopf
     * bleibt aktiv (B13) und zeigt die Stellen als Fehlerübersicht direkt
     * hinter sich (ANLAESSE oben). Es gibt immer höchstens eine solche Übersicht.
     */
    function zeigeEingabeUebersicht(anlass) {
      const a = ANLAESSE[anlass];
      const eintraege = offeneEintraege();
      eintraege.forEach(function (e) { zeigeFehler(e.eingabe); });
      entferneEingabeUebersicht();
      teile.eingabeUebersicht = uebersicht(
        a.id,
        a.titel + fehlerstellen(eintraege.length),
        'Diese Eingaben sind ungültig und wurden nicht übernommen. Korrigieren Sie sie und versuchen Sie es erneut.',
        eintraege
      );
      teile.eingabeUebersicht.setAttribute('data-anlass', anlass);
      teile[a.knopf].after(teile.eingabeUebersicht);
      aktualisiereTitel();
      teile.eingabeUebersicht.querySelector('h4').focus();
    }

    function entferneEingabeUebersicht() {
      if (teile.eingabeUebersicht) {
        teile.eingabeUebersicht.remove();
        teile.eingabeUebersicht = null;
      }
      aktualisiereTitel();
    }

    /** Nach jeder Korrektur: Übersicht anpassen, ohne Fehler verschwindet sie. */
    function aktualisiereUebersichten() {
      if (!teile.eingabeUebersicht) {
        return;
      }
      const eintraege = offeneEintraege();
      if (eintraege.length === 0) {
        entferneEingabeUebersicht();
        return;
      }
      const a = ANLAESSE[teile.eingabeUebersicht.getAttribute('data-anlass')];
      teile.eingabeUebersicht.querySelector('h4').textContent = a.titel + fehlerstellen(eintraege.length);
      teile.eingabeUebersicht.querySelector('ul').replaceChildren.apply(
        teile.eingabeUebersicht.querySelector('ul'),
        eintraege.map(function (e) {
          return el('li', {}, [el('a', { href: '#' + e.id, 'data-ziel': e.id, text: e.text })]);
        })
      );
    }

    /** „Fehler: “ vor dem Seitentitel, solange eine Fehlerübersicht zu sehen ist (B11) */
    function aktualisiereTitel() {
      const fehler = wurzelElement.querySelector('.fehleruebersicht') !== null;
      const titel = (fehler ? 'Fehler: ' : '') + grundtitel;
      if (document.title !== titel) {
        document.title = titel;
      }
    }

    /** Link aus einer Übersicht: Regel aufklappen, Beschriftung zeigen, Fokus ins Feld */
    function springeZuFeld(id) {
      const feld = document.getElementById(id);
      if (!feld) {
        return;
      }
      const details = feld.closest('details');
      if (details) {
        details.open = true;
      }
      const label = feld.labels && feld.labels[0];
      (label || feld).scrollIntoView({ block: 'start' });
      feld.focus({ preventScroll: true });
    }

    /* ---------------- Export und Import ---------------- */

    function exportieren() {
      if (!zustand.regelsatz) {
        const text = 'Es gibt noch keinen Regelsatz. Importieren Sie zuerst einen.';
        teile.exportMeldung.textContent = text;
        ansagen(text);
        return;
      }
      if (zustand.offen.size > 0) {
        zeigeEingabeUebersicht('export');
        return;
      }
      entferneEingabeUebersicht();
      const name = 'expose-regelsatz_' + (kennung(zustand.regelsatz.titel) || 'ohne-titel') + '_' + isoDatum(new Date()) + '.json';
      const blob = new Blob([JSON.stringify(zustand.regelsatz, null, 2) + '\n'], { type: 'application/json' });
      const adresse = URL.createObjectURL(blob);
      const link = el('a', { href: adresse, download: name, hidden: true });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(adresse); }, 5000); // Firefox braucht sie kurz danach noch

      const text = 'Regelsatz exportiert: „' + name + '“.';
      teile.exportMeldung.textContent = text;
      ansagen(text);
    }

    /**
     * Datei für Studierende (export.js): wie beim Export nur ohne ungültige
     * Eingaben. Klappt etwas nicht (z. B. App per Doppelklick geöffnet), steht
     * der Grund unter dem Knopf.
     */
    function studierendenDateiErstellen() {
      if (!zustand.regelsatz) {
        zeigeStudierendenMeldung('Es gibt noch keinen Regelsatz. Importieren Sie zuerst einen.', false);
        return;
      }
      if (zustand.offen.size > 0) {
        zeigeStudierendenMeldung('', false);
        zeigeEingabeUebersicht('studierende');
        return;
      }
      if (zustand.dateiWirdErstellt) {
        zeigeStudierendenMeldung('Die Datei wird gerade erstellt.', false); // sichtbar und angesagt (B13)
        return;
      }
      entferneEingabeUebersicht();
      zustand.dateiWirdErstellt = true;
      Promise.resolve(kopie(zustand.regelsatz)).then(opt.studierendenDatei).then(function (ergebnis) {
        zustand.dateiWirdErstellt = false;
        zeigeStudierendenMeldung('Datei für Studierende erstellt: „' + ergebnis.name + '“.', false);
      }, function (fehler) {
        zustand.dateiWirdErstellt = false;
        zeigeStudierendenMeldung('Die Datei wurde nicht erstellt. ' +
          (fehler && fehler.message ? fehler.message : 'Versuchen Sie es erneut.'), true);
      });
    }

    /** Meldung unter dem Knopf, sichtbar und angesagt; fehler: mit „Fehler:“ davor (B9) */
    function zeigeStudierendenMeldung(text, fehler) {
      const p = teile.studierendenMeldung;
      p.className = fehler ? 'fehlertext' : 'erfolg';
      if (fehler) {
        p.replaceChildren(el('strong', { text: 'Fehler:' }), ' ' + text);
      } else {
        p.textContent = text;
      }
      // der Knopf verweist nur auf den Grund, solange es einen Fehler gibt
      teile.studierendenKnopf.setAttribute('aria-describedby',
        'editor-studierende-hinweis' + (fehler ? ' editor-studierende-meldung' : ''));
      if (text) {
        ansagen((fehler ? 'Fehler: ' : '') + text);
      }
    }

    function importieren(eingabe) {
      const datei = eingabe.files && eingabe.files[0];
      if (!datei) {
        return;
      }
      datei.text().then(function (text) {
        let daten;
        try {
          daten = JSON.parse(text);
        } catch (fehler) {
          importFehlgeschlagen('Sie enthält kein gültiges JSON.', [], true);
          return;
        }
        const pruefung = global.pruefeRegelsatz(daten);
        if (!pruefung.gueltig) {
          importFehlgeschlagen('Sie ist kein gültiger Regelsatz:', pruefung.fehler, true);
          return;
        }
        teile.importFeld.value = '';
        zeigeImportFehler(null);
        zustand.ladefehler = null;
        zeichneLadefehler();
        setzeRegelsatz(daten);
        const meldung = 'Regelsatz „' + zustand.regelsatz.titel + '“ importiert.';
        teile.importMeldung.textContent = meldung;
        ansagen(meldung); // Fokus bleibt auf dem Dateifeld
      }, function () {
        importFehlgeschlagen('Sie konnte nicht gelesen werden. Versuchen Sie es erneut.', [], false);
      });
    }

    /** andereDatei: Hinweis, welche Datei passt (B10); beim Lesefehler genügt „erneut versuchen“ */
    function importFehlgeschlagen(grund, liste, andereDatei) {
      teile.importFeld.value = ''; // dieselbe Datei kann erneut gewählt werden
      zeigeImportFehler({ grund: grund, liste: liste, andereDatei: andereDatei });
      ansagen('Fehler: Die Datei wurde nicht importiert. ' +
        (liste.length > 0 ? grund.replace(/:$/, '.') + ' Die Gründe stehen am Feld.' : grund) +
        (andereDatei ? ' Wählen Sie eine Datei, die Sie mit „Regelsatz exportieren“ erstellt haben.' : ''));
    }

    /** Fehler beim Import zwischen Hinweis und Dateifeld (wie bei „Entwurf laden“) */
    function zeigeImportFehler(fehler) {
      const feld = teile.importFeld;
      let box = document.getElementById('editor-import-fehler');
      teile.importMeldung.textContent = '';
      if (!fehler) {
        if (box) {
          box.remove();
        }
        feld.removeAttribute('aria-invalid');
        setzeFehlerVerweise(feld, []);
        return;
      }
      const kinder = [el('p', {}, [el('strong', { text: 'Fehler:' }), ' Die Datei wurde nicht importiert. ' + fehler.grund])];
      if (fehler.liste.length > 0) {
        kinder.push(fehlerListe(fehler.liste));
      }
      kinder.push(el('p', {
        text: (fehler.andereDatei ? 'Wählen Sie eine Datei, die Sie mit „Regelsatz exportieren“ erstellt haben. ' : '') +
          (zustand.regelsatz ? 'Der aktuelle Regelsatz bleibt unverändert.' : 'Es ist weiterhin kein Regelsatz geladen.')
      }));
      if (!box) {
        box = el('div', { id: 'editor-import-fehler', class: 'fehlertext' });
        feld.before(box);
      }
      box.replaceChildren.apply(box, kinder);
      feld.setAttribute('aria-invalid', 'true');
      setzeFehlerVerweise(feld, ['editor-import-fehler']);
    }

    /* ---------------- Zurücksetzen mit Rückfrage auf der Seite (B19) ---------------- */

    function zuruecksetzenAnfragen() {
      if (!zustand.regelsatz) {
        ladeStandardRegelsatz('erneut'); // nichts zu verlieren, keine Rückfrage nötig
        return;
      }
      schliesseRueckfrage(false);
      teile.rueckfrage = el('div', { id: 'editor-rueckfrage', class: 'rueckfrage' }, [
        el('p', { id: 'editor-rueckfrage-text', tabindex: '-1' }, [
          el('strong', { text: 'Wirklich zurücksetzen?' }),
          ' Alle Änderungen am Regelsatz „' + zustand.regelsatz.titel + '“ gehen verloren. Exportieren Sie ' +
          'den Regelsatz vorher, wenn Sie ihn behalten wollen.'
        ]),
        el('div', { class: 'hinzufuegen' }, [
          el('button', { type: 'button', class: 'knopf-warnung', 'data-aktion': 'zuruecksetzen-ja', text: 'Ja, zurücksetzen' }),
          el('button', { type: 'button', 'data-aktion': 'zuruecksetzen-nein', text: 'Abbrechen' })
        ])
      ]);
      teile.zuruecksetzen.after(teile.rueckfrage);
      document.getElementById('editor-rueckfrage-text').focus();
    }

    /** Rückfrage schließen; fokus true: zurück auf „Auf Standard zurücksetzen“ */
    function schliesseRueckfrage(fokus) {
      if (!teile.rueckfrage) {
        return;
      }
      teile.rueckfrage.remove();
      teile.rueckfrage = null;
      if (fokus) {
        teile.zuruecksetzen.focus();
      }
    }

    /* ---------------- Regel entfernen ---------------- */

    /**
     * Entfernt eine Regel. Eine Pflichtangabe auf ein eigenes Zusatzfeld nimmt
     * das Feld mit; hängen am Feld noch andere Regeln, erklärt der Knopf, dass
     * diese zuerst weg müssen (B13, nichts verschwindet ungefragt).
     * Fokus danach auf die Regel an derselben Stelle, sonst die vorige, ohne
     * Regeln auf die Überschrift „Regeln“ (B18).
     */
    function regelEntfernen(details) {
      const schluessel = Number(details.getAttribute('data-schluessel'));
      const index = regelIndex(schluessel);
      const regel = zustand.regelsatz.regeln[index];
      const meldung = document.getElementById('editor-r' + schluessel + '-entfernen-meldung');
      const feld = regel.parameter.feld;
      const z = regel.typ === 'pflichtangabe' ? zusatzfeld(zustand.regelsatz, feld) : null;

      if (z) {
        const andere = zustand.regelsatz.regeln.filter(function (r, i) {
          return i !== index && r.parameter.feld === feld;
        });
        if (andere.length > 0) {
          const namen = andere.map(function (r) { return '„' + r.bezeichnung + '“'; }).join(' und ');
          const text = 'Mit dieser Regel wird auch das Feld „' + z.label + '“ entfernt. Entfernen Sie zuerst ' +
            (andere.length === 1
              ? 'die Regel ' + namen + ', die zu diesem Feld gehört.'
              : 'die Regeln ' + namen + ', die zu diesem Feld gehören.');
          meldung.textContent = text;
          ansagen(text);
          return;
        }
      }

      const fehler = aendere(function (rs) {
        rs.regeln.splice(index, 1);
        if (z) {
          rs.zusatzfelder = rs.zusatzfelder.filter(function (x) { return x.id !== z.id; });
        }
      });
      if (fehler) {
        meldung.textContent = fehler;
        ansagen(fehler);
        return;
      }
      zustand.regelSchluessel.splice(index, 1);
      Array.from(zustand.offen.keys()).forEach(function (id) {
        if (id.startsWith('editor-r' + schluessel + '-')) {
          zustand.offen.delete(id);
        }
      });
      details.remove();
      // Erklärungen wie „Entfernen Sie zuerst …“ treffen danach evtl. nicht mehr zu
      teile.regelListe.querySelectorAll('.regel .meldung').forEach(function (m) { m.textContent = ''; });
      aktualisiereUebersichten();
      aktualisiereNeuFelder();

      const nachbarn = teile.regelListe.querySelectorAll('details.regel');
      if (nachbarn.length > 0) {
        nachbarn[Math.min(index, nachbarn.length - 1)].querySelector('summary').focus();
      } else {
        document.getElementById('editor-regeln-titel').focus();
      }
      ansagen('Regel „' + regel.bezeichnung + '“ entfernt.' +
        (z ? ' Das Feld „' + z.label + '“ ist nicht mehr im Formular.' : ''));
    }

    /* ---------------- Neue Regel ---------------- */

    /**
     * Formular „Neue Regel“: Pflichtangabe (vorhandenes optionales Feld oder
     * neues Feld) oder Zeichengrenze (Textfeld). Bezeichnung und Meldung
     * werden vorgeschlagen, solange niemand selbst etwas hineinschreibt.
     */
    function neueRegelBereich() {
      const formular = el('form', { id: 'editor-neu', class: 'editor-neu', novalidate: true }, [
        radiogruppe('editor-neu-typ', 'Art der Regel', [
          ['pflichtangabe', 'Pflichtangabe: Ein Feld muss ausgefüllt werden'],
          ['zeichengrenze', 'Zeichengrenze: Ein Text darf höchstens so viele Zeichen haben']
        ], 'pflichtangabe', 'neu-typ'),
        el('div', { class: 'feld' }, [
          el('label', { for: 'editor-neu-feld', 'data-text': 'Formularfeld', text: 'Formularfeld' }),
          el('p', { id: 'editor-neu-feld-hinweis', class: 'hinweis' }),
          el('select', { id: 'editor-neu-feld', name: 'editor-neu-feld', required: true, 'aria-describedby': 'editor-neu-feld-hinweis' })
        ]),
        el('div', { class: 'editor-neu-feld', id: 'editor-neu-zusatz', hidden: true }, [
          textfeld({
            id: 'editor-neu-label',
            label: 'Beschriftung des neuen Feldes',
            hinweis: 'So steht das Feld im Formular, zum Beispiel „Betreuende Lehrperson“.',
            wert: '',
            pflicht: true
          }),
          radiogruppe('editor-neu-art', 'Art des neuen Feldes', [
            ['einzeilig', 'Einzeilig: für kurze Angaben'],
            ['mehrzeilig', 'Mehrzeilig: für längere Texte']
          ], 'einzeilig', 'neu-art')
        ]),
        el('div', { id: 'editor-neu-grenze', hidden: true }, [
          textfeld({
            id: 'editor-neu-max',
            label: 'Höchstzahl der Zeichen',
            hinweis: PARAMETER.zeichengrenze.hinweis,
            wert: '',
            zahl: true,
            pflicht: true
          })
        ]),
        textfeld({
          id: 'editor-neu-bezeichnung',
          label: 'Bezeichnung',
          hinweis: 'Steht in der Prüfung unter dem Formular. Wird vorgeschlagen, Sie können sie ändern.',
          wert: '',
          data: { 'data-vorschlag': 'ja' },
          pflicht: true
        }),
        radiogruppe('editor-neu-schwere', 'Wirkung, wenn die Regel nicht erfüllt ist', [
          ['verletzt', SCHWERE_TEXTE.verletzt],
          ['hinweis', SCHWERE_TEXTE.hinweis]
        ], 'verletzt', 'neu-schwere'),
        textfeld({
          id: 'editor-neu-meldung',
          label: 'Meldung',
          hinweis: '',
          wert: '',
          mehrzeilig: true,
          data: { 'data-vorschlag': 'ja' },
          pflicht: true
        }),
        textfeld({
          id: 'editor-neu-herkunft',
          label: 'Herkunft (optional)',
          hinweis: 'Woher die Vorgabe stammt, zum Beispiel „Rahmenbedingungen, Folie 18“.',
          wert: ''
        }),
        el('div', { class: 'absenden' }, [
          el('button', { type: 'submit', class: 'knopf-haupt', text: 'Regel anlegen' })
        ])
      ]);
      // Hinweis zur Meldung hängt vom Typ ab: Absatz vorhalten
      const meldung = formular.querySelector('#editor-neu-meldung');
      const hinweis = el('p', { id: 'editor-neu-meldung-hinweis', class: 'hinweis' });
      meldung.before(hinweis);
      meldung.setAttribute('aria-describedby', 'editor-neu-meldung-hinweis');

      teile.neu = formular;
      const bereich = el('section', { class: 'editor-abschnitt', 'aria-labelledby': 'editor-neu-titel' }, [
        el('h3', { id: 'editor-neu-titel', text: 'Neue Regel anlegen' }),
        el('p', { text: 'Hier legen Sie eine Pflichtangabe oder eine Zeichengrenze an. Die neue Regel steht danach ' +
          'am Ende der Liste „Regeln“ und wirkt sofort in der Vorschau.' }),
        formular
      ]);
      aktualisiereNeuFelder();
      return bereich;
    }

    function neuTyp() {
      return teile.neu.querySelector('input[name="editor-neu-typ"]:checked').value;
    }

    /** Felder, die der gewählte Typ erlaubt: [[wert, text], …] */
    function neuFeldOptionen(typ) {
      const rs = zustand.regelsatz;
      const liste = [];
      if (typ === 'pflichtangabe') {
        const mitPflicht = rs.regeln.filter(function (r) { return r.typ === 'pflichtangabe'; })
          .map(function (r) { return r.parameter.feld; });
        Object.keys(FELDER).forEach(function (feld) {
          if (!mitPflicht.includes(feld)) {
            liste.push([feld, FELDER[feld].name + (feld === 'notenform' ? ' (gilt nur bei Gruppenarbeit)' : '')]);
          }
        });
        rs.zusatzfelder.forEach(function (z) {
          if (!mitPflicht.includes('zusatz.' + z.id)) {
            liste.push(['zusatz.' + z.id, z.label]);
          }
        });
        liste.push(['neu', 'Neues Feld anlegen']);
      } else {
        Object.keys(FELDER).forEach(function (feld) {
          if (FELDER[feld].art === 'text') {
            liste.push([feld, FELDER[feld].name]);
          }
        });
        rs.zusatzfelder.forEach(function (z) {
          liste.push(['zusatz.' + z.id, z.label]);
        });
      }
      return liste;
    }

    /** Auswahl „Formularfeld“, Teile und Hinweise passend zum Typ; die Wahl bleibt, wenn möglich. */
    function aktualisiereNeuFelder() {
      if (!teile.neu || !zustand.regelsatz) {
        return;
      }
      const typ = neuTyp();
      const auswahl = teile.neu.querySelector('#editor-neu-feld');
      const vorher = auswahl.value;
      const optionenListe = neuFeldOptionen(typ);
      auswahl.replaceChildren(el('option', { value: '', text: 'Bitte wählen' }));
      optionenListe.forEach(function (o) {
        auswahl.append(el('option', { value: o[0], text: o[1] }));
      });
      auswahl.value = optionenListe.some(function (o) { return o[0] === vorher; }) ? vorher : '';

      teile.neu.querySelector('#editor-neu-feld-hinweis').textContent = typ === 'pflichtangabe'
        ? 'Zur Wahl stehen die Felder, die noch keine Pflichtangabe haben. Gibt es schon eine abgeschaltete ' +
          'Pflichtangabe, schalten Sie diese bei den Regeln ein. Ein neues Feld erscheint im Formular nach den ' +
          'anderen Feldern.'
        : 'Zeichengrenzen gehen nur bei Feldern, in die Text geschrieben wird. Hat ein Feld mehrere ' +
          'Zeichengrenzen, gilt die kleinste.';
      teile.neu.querySelector('#editor-neu-meldung-hinweis').textContent = meldungHinweis(typ);
      teile.neu.querySelector('#editor-neu-zusatz').hidden = !(typ === 'pflichtangabe' && auswahl.value === 'neu');
      teile.neu.querySelector('#editor-neu-grenze').hidden = typ !== 'zeichengrenze';
      setzeVorschlaege();
    }

    /** Bezeichnung und Meldung vorschlagen (nur Felder, in die noch niemand geschrieben hat) */
    function setzeVorschlaege() {
      const typ = neuTyp();
      const feld = teile.neu.querySelector('#editor-neu-feld').value;
      let name = '';
      if (feld === 'neu') {
        name = teile.neu.querySelector('#editor-neu-label').value.trim();
      } else if (feld) {
        name = feldName(feld);
      }
      let bezeichnung = '';
      let meldung = '';
      if (name) {
        if (typ === 'pflichtangabe') {
          bezeichnung = name;
          const auswahl = FELDER[feld] && FELDER[feld].art === 'auswahl';
          meldung = PFLICHT_MELDUNGEN[feld] ||
            (auswahl ? 'Wählen Sie etwas im Feld „' + name + '“ aus.' : 'Füllen Sie das Feld „' + name + '“ aus.');
        } else {
          bezeichnung = 'Länge: ' + name;
          meldung = 'Kürzen Sie den Text auf höchstens {max} Zeichen.';
        }
      }
      [['#editor-neu-bezeichnung', bezeichnung], ['#editor-neu-meldung', meldung]].forEach(function (paar) {
        const eingabe = teile.neu.querySelector(paar[0]);
        if (eingabe.hasAttribute('data-vorschlag') && eingabe.value !== paar[1]) {
          eingabe.value = paar[1];
        }
      });
    }

    /** Prüft das Formular „Neue Regel“; liefert [{ eingabe, fehler }] in Seitenreihenfolge */
    function pruefeNeu() {
      const f = teile.neu;
      const typ = neuTyp();
      const ergebnis = [];
      function pruefe(selektor, pruefung) {
        const eingabe = f.querySelector(selektor);
        const r = pruefung(eingabe.value);
        ergebnis.push({ eingabe: eingabe, fehler: r.ok ? null : r.fehler });
      }
      const feld = f.querySelector('#editor-neu-feld').value;
      pruefe('#editor-neu-feld', function (wert) {
        return wert ? { ok: true } : { ok: false, fehler: 'Wählen Sie ein Feld aus.' };
      });
      if (typ === 'pflichtangabe' && feld === 'neu') {
        pruefe('#editor-neu-label', function (wert) {
          return pruefeNichtLeer(wert, 'Geben Sie eine Beschriftung ein.');
        });
      }
      if (typ === 'zeichengrenze') {
        pruefe('#editor-neu-max', function (wert) { return pruefeZahl(wert, PARAMETER.zeichengrenze); });
      }
      pruefe('#editor-neu-bezeichnung', function (wert) {
        return pruefeNichtLeer(wert, 'Geben Sie eine Bezeichnung ein.');
      });
      pruefe('#editor-neu-meldung', function (wert) { return pruefeMeldung(wert, typ); });
      return ergebnis;
    }

    /** Fehler am Feld und Übersicht im Formular „Neue Regel“; liefert die Zahl der Fehler. */
    function zeigeNeuFehler(ergebnis) {
      // Felder, die gerade versteckt sind, haben keinen Fehler
      teile.neu.querySelectorAll('[aria-invalid="true"]').forEach(function (eingabe) {
        if (!ergebnis.some(function (e) { return e.eingabe === eingabe; })) {
          setzeFeldfehler(eingabe, null);
        }
      });
      const fehler = ergebnis.filter(function (e) { return e.fehler; });
      ergebnis.forEach(function (e) {
        setzeFeldfehler(e.eingabe, e.fehler ? bezug(e.eingabe) + ': ' + e.fehler : null);
      });
      const alt = document.getElementById('editor-neu-fehler');
      if (alt) {
        alt.remove();
      }
      if (fehler.length > 0) {
        teile.neu.prepend(uebersicht(
          'editor-neu-fehler',
          'Regel nicht angelegt: ' + fehlerstellen(fehler.length),
          null,
          fehler.map(function (e) {
            return { id: e.eingabe.id, text: bezug(e.eingabe) + ': ' + e.fehler };
          })
        ));
      }
      aktualisiereTitel();
      return fehler.length;
    }

    function regelAnlegen() {
      const f = teile.neu;
      const ergebnis = pruefeNeu();
      if (zeigeNeuFehler(ergebnis) > 0) {
        zustand.neuAbgesendet = true;
        document.getElementById('editor-neu-fehler-titel').focus();
        return;
      }

      const typ = neuTyp();
      let feld = f.querySelector('#editor-neu-feld').value;
      const rs = zustand.regelsatz;
      let neuesFeld = null;
      if (typ === 'pflichtangabe' && feld === 'neu') {
        const label = f.querySelector('#editor-neu-label').value.trim();
        const id = freieId(kennung(label) || 'feld', rs.zusatzfelder.map(function (z) { return z.id; }));
        neuesFeld = { id: id, label: label, art: f.querySelector('input[name="editor-neu-art"]:checked').value };
        feld = 'zusatz.' + id;
      }
      const basis = (typ === 'pflichtangabe' ? 'pflicht-' : 'laenge-') + feld.replace('.', '-');
      const regel = {
        id: freieId(basis, rs.regeln.map(function (r) { return r.id; })),
        typ: typ,
        bezeichnung: f.querySelector('#editor-neu-bezeichnung').value.trim(),
        aktiv: true,
        schwere: f.querySelector('input[name="editor-neu-schwere"]:checked').value,
        // Benotung wird nur bei Gruppenarbeit abgefragt (sonst verstecktes Pflichtfeld)
        bedingung: feld === 'notenform' ? 'gruppe' : null,
        parameter: typ === 'pflichtangabe'
          ? { feld: feld }
          : { feld: feld, max: Number(f.querySelector('#editor-neu-max').value.trim()) },
        meldung: f.querySelector('#editor-neu-meldung').value.trim(),
        herkunft: f.querySelector('#editor-neu-herkunft').value.trim()
      };

      const fehler = aendere(function (probe) {
        if (neuesFeld) {
          probe.zusatzfelder.push(neuesFeld);
        }
        probe.regeln.push(regel);
      });
      if (fehler) {
        // sollte nicht vorkommen (alles oben geprüft); trotzdem verständlich zeigen
        setzeFeldfehler(f.querySelector('#editor-neu-feld'), '„Formularfeld“: ' + fehler);
        ansagen('Fehler: ' + fehler);
        return;
      }

      const schluessel = naechsterSchluessel++;
      zustand.regelSchluessel.push(schluessel);
      const details = regelElement(regel, schluessel, true);
      teile.regelListe.append(details);
      neuZuruecksetzen();
      details.querySelector('summary').focus();
      ansagen('Regel „' + regel.bezeichnung + '“ angelegt. Sie steht am Ende der Liste „Regeln“.' +
        (neuesFeld ? ' Das Feld „' + neuesFeld.label + '“ ist jetzt im Formular.' : ''));
    }

    function neuZuruecksetzen() {
      const f = teile.neu;
      zustand.neuAbgesendet = false;
      f.querySelectorAll('input[type="text"], textarea').forEach(function (eingabe) {
        eingabe.value = '';
      });
      f.querySelector('#editor-neu-bezeichnung').setAttribute('data-vorschlag', 'ja');
      f.querySelector('#editor-neu-meldung').setAttribute('data-vorschlag', 'ja');
      f.querySelector('#editor-neu-art-einzeilig').checked = true;
      f.querySelector('#editor-neu-schwere-verletzt').checked = true;
      f.querySelector('#editor-neu-feld').value = '';
      zeigeNeuFehler([]);
      aktualisiereNeuFelder();
    }

    /* ---------------- Ereignisse ---------------- */

    function beiEingabe(ereignis) {
      const ziel = ereignis.target;
      if (teile.neu && teile.neu.contains(ziel)) {
        if (ziel.hasAttribute('data-vorschlag')) {
          ziel.removeAttribute('data-vorschlag'); // selbst geschrieben: nicht mehr überschreiben
        }
        if (ziel.id === 'editor-neu-label') {
          setzeVorschlaege();
        }
        if (zustand.neuAbgesendet) {
          zeigeNeuFehler(pruefeNeu());
        }
        return;
      }
      if (ziel.matches('input[type="text"], input[type="date"], textarea') && ziel.hasAttribute('data-e')) {
        bearbeite(ziel);
      }
    }

    function beiAenderungEreignis(ereignis) {
      const ziel = ereignis.target;
      if (ziel === teile.importFeld) {
        importieren(ziel);
        return;
      }
      if (teile.neu && teile.neu.contains(ziel)) {
        if (ziel.name === 'editor-neu-typ' || ziel.id === 'editor-neu-feld') {
          aktualisiereNeuFelder();
        }
        if (zustand.neuAbgesendet) {
          zeigeNeuFehler(pruefeNeu());
        }
        return;
      }
      if (!ziel.hasAttribute('data-e')) {
        return;
      }
      if (ziel.matches('input[type="checkbox"], input[type="radio"]')) {
        bearbeite(ziel);
        return;
      }
      // Textfelder: beim Verlassen den Fehler zeigen und einmal ansagen
      if (zustand.offen.has(ziel.id) && ziel.getAttribute('aria-invalid') !== 'true') {
        zeigeFehler(ziel);
        ansagen('Fehler bei ' + bezug(ziel) + ': ' + zustand.offen.get(ziel.id) +
          ' Die Änderung wurde nicht übernommen.');
      }
    }

    function beiKlick(ereignis) {
      const link = ereignis.target.closest('a[data-ziel]');
      if (link) {
        ereignis.preventDefault();
        springeZuFeld(link.getAttribute('data-ziel'));
        return;
      }
      const knopf = ereignis.target.closest('button[data-aktion]');
      if (!knopf) {
        return;
      }
      const aktion = knopf.getAttribute('data-aktion');
      if (aktion === 'exportieren') {
        exportieren();
      } else if (aktion === 'studierende') {
        studierendenDateiErstellen();
      } else if (aktion === 'zuruecksetzen') {
        zuruecksetzenAnfragen();
      } else if (aktion === 'zuruecksetzen-ja') {
        schliesseRueckfrage(true);
        ladeStandardRegelsatz('zuruecksetzen');
      } else if (aktion === 'zuruecksetzen-nein') {
        schliesseRueckfrage(true);
        ansagen('Zurücksetzen abgebrochen.');
      } else if (aktion === 'schwerpunkt-hinzufuegen') {
        schwerpunktHinzufuegen();
      } else if (aktion === 'schwerpunkt-entfernen') {
        schwerpunktEntfernen(Number(knopf.getAttribute('data-sp')));
      } else if (aktion === 'regel-entfernen') {
        regelEntfernen(knopf.closest('details.regel'));
      }
    }

    function beiAbsenden(ereignis) {
      ereignis.preventDefault(); // nichts wird verschickt
      if (ereignis.target === teile.neu) {
        regelAnlegen();
      }
    }

    /** Escape in der Rückfrage bricht ab */
    function beiTaste(ereignis) {
      if (ereignis.key === 'Escape' && teile.rueckfrage && teile.rueckfrage.contains(ereignis.target)) {
        ereignis.preventDefault();
        schliesseRueckfrage(true);
        ansagen('Zurücksetzen abgebrochen.');
      }
    }
  }

  global.starteEditor = starteEditor;
})(globalThis);
