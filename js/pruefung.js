/*
 * pruefung.js – reine Prüflogik ohne DOM-Zugriff.
 * Nimmt einen Regelsatz und die Angaben der Studierenden entgegen und liefert
 * für jede aktive Regel, ob sie erfüllt ist, samt Soll, Ist und Meldung.
 * Wird in der App UND in der Datei für die Studierenden verwendet (dort
 * eingebettet), greift deshalb weder auf document/window noch auf fetch zu.
 *
 * Klassisches Skript (kein Modul). Nach außen sichtbar sind nur:
 *   pruefeExpose(regelsatz, angaben, { heute, abgesendet })
 *   pruefeRegelsatz(daten)
 *   pruefeEntwurf(daten)
 *   leereAngaben()
 *   meldungMitWerten(regel)
 * Alles andere bleibt in der Funktion unten gekapselt, damit sich die Namen
 * nicht mit formular.js, editor.js usw. überschneiden.
 */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Konstanten                                                          */
  /* ------------------------------------------------------------------ */

  const REGELSATZ_FORMAT = 'expose-check-regelsatz';
  const ENTWURF_FORMAT = 'expose-check-entwurf';
  const UNTERSTUETZTE_VERSION = 1;

  const ID_MUSTER = /^[a-z0-9-]+$/;
  const DATUM_MUSTER = /^(\d{4})-(\d{2})-(\d{2})$/;
  const ID_REGEL_TEXT = 'Erlaubt sind nur die Kleinbuchstaben a bis z, die Ziffern 0 bis 9 und der Bindestrich.';

  const ARBEITSFORMEN = ['einzel', 'gruppe'];
  const NOTENFORMEN = ['gruppennote', 'einzelnoten'];
  const AUSWAHL_TEXTE = {
    einzel: 'Einzelarbeit',
    gruppe: 'Gruppenarbeit',
    gruppennote: 'Gruppennote',
    einzelnoten: 'Einzelnoten'
  };

  const SCHWEREN = ['verletzt', 'hinweis'];
  const ZUSATZ_ARTEN = ['einzeilig', 'mehrzeilig'];
  const PLATZHALTER = ['max', 'laenge', 'datum', 'anzahl'];

  /*
   * Felder, auf die sich eine Regel beziehen kann (außer zusatz.<id>).
   * art: 'text' (wird geschrieben) oder 'auswahl' (Radiobuttons, Auswahlliste).
   * nomen: lesbarer Name für Fehlermeldungen (ohne Programmierkenntnisse verständlich).
   * anders: nur für Personenfelder, für die Texte der Eindeutigkeit.
   */
  const FELDER = {
    'arbeitsform': { art: 'auswahl', nomen: 'Arbeitsform' },
    'notenform': { art: 'auswahl', nomen: 'Benotung' },
    'projekttitel': { art: 'text', nomen: 'Projekttitel' },
    'problem': { art: 'text', nomen: 'Problem' },
    'zweck': { art: 'text', nomen: 'Zweck' },
    'person.name': { art: 'text', nomen: 'Name', anders: 'ein anderer Name' },
    'person.matrikelnummer': { art: 'text', nomen: 'Matrikelnummer', anders: 'eine andere Matrikelnummer' },
    'person.schwerpunkt': { art: 'auswahl', nomen: 'Schwerpunkt', anders: 'ein anderer Schwerpunkt' }
  };

  /*
   * IDs der Eingabefelder im Formular (für "felder" in den Ergebnissen).
   * Bei Radiogruppen steht hier die ID der ersten Option: Dorthin springt der
   * Link aus der Fehlerübersicht. Personenfelder: person-<nr>-<feld>,
   * Zusatzfelder: zusatz-<id>.
   */
  const FELD_IDS = {
    'arbeitsform': 'arbeitsform-einzel',
    'notenform': 'notenform-gruppennote',
    'projekttitel': 'projekttitel',
    'problem': 'problem',
    'zweck': 'zweck'
  };

  /*
   * Regeltypen mit ihren Parametern.
   * feld: Feldname; ganzzahl: ganze Zahl ab min; datum: JJJJ-MM-TT.
   * name: lesbarer Name für Fehlermeldungen (Typ und Parameter).
   * feldArten / nurPersonen schränken ein, auf welche Felder der Typ passt.
   */
  const PARAMETER_FELD = { art: 'feld', name: 'Feld' };
  const TYPEN = {
    pflichtangabe: { name: 'Pflichtangabe', parameter: { feld: PARAMETER_FELD } },
    zeichengrenze: {
      name: 'Zeichengrenze',
      parameter: { feld: PARAMETER_FELD, max: { art: 'ganzzahl', min: 1, name: 'Höchstwert' } },
      feldArten: ['text']
    },
    hoechstanzahl: { name: 'Höchstanzahl', parameter: { max: { art: 'ganzzahl', min: 2, name: 'Höchstwert' } } },
    format: {
      name: 'Format',
      parameter: { feld: PARAMETER_FELD, laenge: { art: 'ganzzahl', min: 1, name: 'Anzahl der Ziffern' } },
      feldArten: ['text']
    },
    eindeutigkeit: { name: 'Eindeutigkeit', parameter: { feld: PARAMETER_FELD }, nurPersonen: true },
    frist: { name: 'Frist', parameter: { datum: { art: 'datum', name: 'Datum' } } }
  };

  /* ------------------------------------------------------------------ */
  /* Kleine Hilfsfunktionen                                              */
  /* ------------------------------------------------------------------ */

  function istObjekt(wert) {
    return wert !== null && typeof wert === 'object' && !Array.isArray(wert);
  }

  function istText(wert) {
    return typeof wert === 'string' && wert.trim() !== '';
  }

  function istLeer(wert) {
    return wert === null || wert === undefined || String(wert).trim() === '';
  }

  function istPersonenfeld(feld) {
    return feld.startsWith('person.');
  }

  function istZusatzfeld(feld) {
    return feld.startsWith('zusatz.');
  }

  /** Art eines Feldes ('text' oder 'auswahl'); Zusatzfelder sind immer Text. */
  function feldArt(feld) {
    return istZusatzfeld(feld) ? 'text' : FELDER[feld].art;
  }

  /** ID des Eingabefeldes im Formular; personNr zählt ab 1. */
  function feldId(feld, personNr) {
    if (istPersonenfeld(feld)) {
      return 'person-' + personNr + '-' + feld.slice('person.'.length);
    }
    if (istZusatzfeld(feld)) {
      return 'zusatz-' + feld.slice('zusatz.'.length);
    }
    return FELD_IDS[feld];
  }

  /** Prüft, ob JJJJ-MM-TT ein echtes Kalenderdatum ist (kein 30.02.). */
  function istGueltigesDatum(text) {
    const teile = typeof text === 'string' ? DATUM_MUSTER.exec(text) : null;
    if (!teile) {
      return false;
    }
    const jahr = Number(teile[1]);
    const monat = Number(teile[2]);
    const tag = Number(teile[3]);
    const datum = new Date(Date.UTC(jahr, monat - 1, tag));
    return datum.getUTCFullYear() === jahr && datum.getUTCMonth() === monat - 1 && datum.getUTCDate() === tag;
  }

  /** "2026-11-06" → "06.11.2026" */
  function datumDeutsch(iso) {
    const teile = typeof iso === 'string' ? DATUM_MUSTER.exec(iso) : null;
    return teile ? teile[3] + '.' + teile[2] + '.' + teile[1] : String(iso);
  }

  /** heute als JJJJ-MM-TT; erlaubt sind ein Date (Ortszeit) oder ein Text JJJJ-MM-TT. */
  function alsIsoDatum(wert) {
    // nicht instanceof: ein Date aus einem anderen Fenster/Frame wäre sonst keins
    if (Object.prototype.toString.call(wert) === '[object Date]' && !Number.isNaN(wert.getTime())) {
      const monat = String(wert.getMonth() + 1).padStart(2, '0');
      const tag = String(wert.getDate()).padStart(2, '0');
      return wert.getFullYear() + '-' + monat + '-' + tag;
    }
    return istGueltigesDatum(wert) ? wert : null;
  }

  function anzahlPersonen(anzahl) {
    if (anzahl === 0) {
      return 'keine Person';
    }
    return anzahl === 1 ? '1 Person' : anzahl + ' Personen';
  }

  function anzahlZiffern(anzahl) {
    return anzahl === 1 ? '1 Ziffer' : anzahl + ' Ziffern';
  }

  /** ["a", "b", "c"] → "a, b und c" (verbinder: "und" oder "oder") */
  function aufzaehlung(teile, verbinder) {
    if (teile.length <= 1) {
      return teile.join('');
    }
    return teile.slice(0, -1).join(', ') + ' ' + verbinder + ' ' + teile[teile.length - 1];
  }

  /** [1, 2, 3] → "Person 1, 2 und 3" */
  function personenListe(nummern) {
    return 'Person ' + aufzaehlung(nummern.map(String), 'und');
  }

  /** Parameter lesbar und mit technischem Namen zum Wiederfinden in der Datei: "Höchstwert (‚max‘)" */
  function parameterName(typ, schluessel) {
    return typ.parameter[schluessel].name + ' (‚' + schluessel + '‘)';
  }

  /** Lesbarer Feldname für Fehlermeldungen: "Schwerpunkt", Zusatzfelder als "Zusatzfeld ‚id‘" */
  function feldNomen(feld) {
    return istZusatzfeld(feld) ? 'Zusatzfeld ‚' + feld.slice('zusatz.'.length) + '‘' : FELDER[feld].nomen;
  }

  /* ------------------------------------------------------------------ */
  /* Angaben in eine saubere Form bringen                                */
  /* ------------------------------------------------------------------ */

  function alsText(wert) {
    if (typeof wert === 'number' && Number.isFinite(wert)) {
      wert = String(wert);
    }
    // Zeilenumbrüche wie im Textfeld (nur \n), damit die Zeichenzahl passt
    return typeof wert === 'string' ? wert.replace(/\r\n?/g, '\n') : '';
  }

  function alsSchwerpunkt(wert) {
    if (typeof wert === 'string' && /^\s*\d+\s*$/.test(wert)) {
      wert = Number(wert);
    }
    return Number.isInteger(wert) && wert >= 1 ? wert : null;
  }

  function leerePerson() {
    return { name: '', matrikelnummer: '', schwerpunkt: null };
  }

  function normalisierePerson(roh) {
    const person = istObjekt(roh) ? roh : {};
    return {
      name: alsText(person.name),
      matrikelnummer: alsText(person.matrikelnummer),
      schwerpunkt: alsSchwerpunkt(person.schwerpunkt)
    };
  }

  function normalisiereZusatzfelder(roh) {
    const ergebnis = {};
    if (istObjekt(roh)) {
      Object.keys(roh).forEach(function (id) {
        if (ID_MUSTER.test(id)) {
          ergebnis[id] = alsText(roh[id]);
        }
      });
    }
    return ergebnis;
  }

  /** Unbekannte Felder fallen weg, fehlende oder unbrauchbare gelten als leer. */
  function normalisiereAngaben(roh) {
    const angaben = istObjekt(roh) ? roh : {};
    return {
      arbeitsform: ARBEITSFORMEN.includes(angaben.arbeitsform) ? angaben.arbeitsform : '',
      notenform: NOTENFORMEN.includes(angaben.notenform) ? angaben.notenform : '',
      projekttitel: alsText(angaben.projekttitel),
      problem: alsText(angaben.problem),
      zweck: alsText(angaben.zweck),
      personen: Array.isArray(angaben.personen) ? angaben.personen.map(normalisierePerson) : [],
      zusatzfelder: normalisiereZusatzfelder(angaben.zusatzfelder)
    };
  }

  function feldWert(angaben, feld) {
    if (istZusatzfeld(feld)) {
      const wert = angaben.zusatzfelder[feld.slice('zusatz.'.length)];
      return wert === undefined ? '' : wert;
    }
    return angaben[feld];
  }

  function personenWert(person, feld) {
    return person[feld.slice('person.'.length)];
  }

  /* ------------------------------------------------------------------ */
  /* Prüfung der einzelnen Regeltypen                                    */
  /* Jede Funktion liefert { erfuellt, soll, ist, felder }.               */
  /* felder: IDs der Felder, die geändert werden müssen (nur bei Verstoß). */
  /* ------------------------------------------------------------------ */

  function pruefePflichtangabe(regel, kontext) {
    const feld = regel.parameter.feld;

    if (istPersonenfeld(feld)) {
      const personen = kontext.angaben.personen;
      const soll = 'bei allen Personen angegeben';
      if (personen.length === 0) {
        return { erfuellt: false, soll: soll, ist: 'keine Person eingetragen', felder: [] };
      }
      const fehlend = [];
      personen.forEach(function (person, index) {
        if (istLeer(personenWert(person, feld))) {
          fehlend.push(index + 1);
        }
      });
      const anzahl = personen.length;
      let ist;
      if (fehlend.length === 0) {
        ist = anzahl === 1 ? 'angegeben' : 'bei allen ' + anzahl + ' Personen angegeben';
      } else if (anzahl === 1) {
        ist = 'nicht angegeben';
      } else {
        ist = 'bei ' + (anzahl - fehlend.length) + ' von ' + anzahlPersonen(anzahl) +
          ' angegeben, fehlt bei ' + personenListe(fehlend);
      }
      return {
        erfuellt: fehlend.length === 0,
        soll: soll,
        ist: ist,
        felder: fehlend.map(function (nr) { return feldId(feld, nr); })
      };
    }

    const wert = feldWert(kontext.angaben, feld);
    const erfuellt = !istLeer(wert);
    if (feldArt(feld) === 'auswahl') {
      return {
        erfuellt: erfuellt,
        soll: 'ausgewählt',
        ist: erfuellt ? 'ausgewählt: ' + (AUSWAHL_TEXTE[wert] || wert) : 'nichts ausgewählt',
        felder: erfuellt ? [] : [feldId(feld)]
      };
    }
    return {
      erfuellt: erfuellt,
      soll: 'ausgefüllt',
      ist: erfuellt ? 'ausgefüllt' : 'nicht ausgefüllt',
      felder: erfuellt ? [] : [feldId(feld)]
    };
  }

  function pruefeZeichengrenze(regel, kontext) {
    const feld = regel.parameter.feld;
    const max = regel.parameter.max;
    const soll = 'höchstens ' + max + ' Zeichen';

    if (istPersonenfeld(feld)) {
      const personen = kontext.angaben.personen;
      const zuLang = [];
      personen.forEach(function (person, index) {
        const laenge = personenWert(person, feld).length;
        if (laenge > max) {
          zuLang.push({ nr: index + 1, laenge: laenge });
        }
      });
      let ist;
      if (zuLang.length === 0) {
        ist = personen.length === 1 ? personenWert(personen[0], feld).length + ' Zeichen' : 'bei allen Personen eingehalten';
      } else if (personen.length === 1) {
        ist = zuLang[0].laenge + ' Zeichen';
      } else {
        ist = zuLang.map(function (z) { return 'bei Person ' + z.nr + ': ' + z.laenge + ' Zeichen'; }).join(', ');
      }
      return {
        erfuellt: zuLang.length === 0,
        soll: soll,
        ist: ist,
        felder: zuLang.map(function (z) { return feldId(feld, z.nr); })
      };
    }

    // String.length zählt wie maxlength im HTML-Standard (UTF-16-Codeeinheiten)
    const laenge = feldWert(kontext.angaben, feld).length;
    const erfuellt = laenge <= max;
    return { erfuellt: erfuellt, soll: soll, ist: laenge + ' Zeichen', felder: erfuellt ? [] : [feldId(feld)] };
  }

  function pruefeHoechstanzahl(regel, kontext) {
    const max = regel.parameter.max;
    const angaben = kontext.angaben;
    const anzahl = angaben.personen.length;
    const untergrenze = kontext.istGruppe ? 2 : 1;
    const obergrenze = kontext.istGruppe ? max : 1;

    let soll;
    if (!kontext.istGruppe) {
      soll = '1 Person';
    } else {
      soll = max === 2 ? '2 Personen' : '2 bis ' + max + ' Personen';
    }

    const erfuellt = anzahl >= untergrenze && anzahl <= obergrenze;
    let ist = anzahlPersonen(anzahl);
    if (!erfuellt && angaben.arbeitsform === '') {
      ist += ', Arbeitsform noch nicht gewählt';
    }

    let felder = [];
    if (anzahl > obergrenze) {
      // die überzähligen Personen, ab der ersten zu viel
      for (let nr = obergrenze + 1; nr <= anzahl; nr++) {
        felder.push(feldId('person.name', nr));
      }
    } else if (anzahl < untergrenze) {
      felder = [feldId('arbeitsform')];
    }
    return { erfuellt: erfuellt, soll: soll, ist: ist, felder: felder };
  }

  /** Beschreibt, was an einem Wert nicht stimmt, oder null, wenn er passt. */
  function formatProblem(wert, laenge) {
    const text = wert.trim();
    if (text === '' || new RegExp('^[0-9]{' + laenge + '}$').test(text)) {
      return null;
    }
    const probleme = [];
    if (text.length !== laenge) {
      probleme.push(text.length + ' Zeichen');
    }
    const buchstaben = /\p{L}/u.test(text);
    const andere = /[^\p{L}0-9]/u.test(text);
    if (buchstaben && andere) {
      probleme.push('enthält Buchstaben und Sonderzeichen');
    } else if (buchstaben) {
      probleme.push('enthält Buchstaben');
    } else if (andere) {
      probleme.push('enthält Leer- oder Sonderzeichen');
    }
    return probleme.join(', ');
  }

  function pruefeFormat(regel, kontext) {
    const feld = regel.parameter.feld;
    const laenge = regel.parameter.laenge;
    const soll = anzahlZiffern(laenge);

    if (istPersonenfeld(feld)) {
      const personen = kontext.angaben.personen;
      const fehler = [];
      let etwasEingegeben = false;
      personen.forEach(function (person, index) {
        const wert = personenWert(person, feld);
        if (wert.trim() !== '') {
          etwasEingegeben = true;
        }
        const problem = formatProblem(wert, laenge);
        if (problem) {
          fehler.push({ nr: index + 1, problem: problem });
        }
      });
      let ist;
      if (fehler.length === 0) {
        ist = etwasEingegeben ? 'eingehalten' : 'nichts eingegeben';
      } else if (personen.length === 1) {
        ist = fehler[0].problem;
      } else {
        ist = fehler.map(function (f) { return 'bei Person ' + f.nr + ': ' + f.problem; }).join(', ');
      }
      return {
        erfuellt: fehler.length === 0,
        soll: soll,
        ist: ist,
        felder: fehler.map(function (f) { return feldId(feld, f.nr); })
      };
    }

    const wert = feldWert(kontext.angaben, feld);
    const problem = formatProblem(wert, laenge);
    let ist = problem;
    if (!problem) {
      ist = wert.trim() === '' ? 'nichts eingegeben' : 'eingehalten';
    }
    return { erfuellt: !problem, soll: soll, ist: ist, felder: problem ? [feldId(feld)] : [] };
  }

  function pruefeEindeutigkeit(regel, kontext) {
    const feld = regel.parameter.feld;
    const info = FELDER[feld];
    const gruppen = new Map();

    kontext.angaben.personen.forEach(function (person, index) {
      const wert = personenWert(person, feld);
      if (istLeer(wert)) {
        return;
      }
      // Texte ohne Leerzeichen am Rand und ohne Groß-/Kleinschreibung vergleichen
      const schluessel = typeof wert === 'string' ? wert.trim().toLocaleLowerCase('de') : wert;
      if (!gruppen.has(schluessel)) {
        gruppen.set(schluessel, { wert: typeof wert === 'string' ? wert.trim() : wert, nummern: [] });
      }
      gruppen.get(schluessel).nummern.push(index + 1);
    });

    const doppelt = Array.from(gruppen.values()).filter(function (g) { return g.nummern.length > 1; });
    const ist = doppelt.length === 0 ? 'alle verschieden' : doppelt.map(function (g) {
      const anzeige = typeof g.wert === 'string' ? '„' + g.wert + '“' : String(g.wert);
      return info.nomen + ' ' + anzeige + ' ' + (g.nummern.length === 2 ? 'doppelt' : 'mehrfach') +
        ' (' + personenListe(g.nummern) + ')';
    }).join(', ');

    const nummern = [];
    doppelt.forEach(function (g) { nummern.push.apply(nummern, g.nummern); });
    nummern.sort(function (a, b) { return a - b; });

    return {
      erfuellt: doppelt.length === 0,
      soll: 'jede Person ' + info.anders,
      ist: ist,
      felder: nummern.map(function (nr) { return feldId(feld, nr); })
    };
  }

  function pruefeFrist(regel, kontext) {
    if (!kontext.heute) {
      throw new TypeError('pruefeExpose: Für die Frist fehlt optionen.heute (Date oder Text JJJJ-MM-TT).');
    }
    const datum = regel.parameter.datum;
    return {
      erfuellt: kontext.heute <= datum, // JJJJ-MM-TT lässt sich als Text vergleichen
      soll: 'bis ' + datumDeutsch(datum),
      ist: 'heute: ' + datumDeutsch(kontext.heute),
      felder: []
    };
  }

  const PRUEFUNGEN = {
    pflichtangabe: pruefePflichtangabe,
    zeichengrenze: pruefeZeichengrenze,
    hoechstanzahl: pruefeHoechstanzahl,
    format: pruefeFormat,
    eindeutigkeit: pruefeEindeutigkeit,
    frist: pruefeFrist
  };

  /* ------------------------------------------------------------------ */
  /* Öffentliche Funktionen                                              */
  /* ------------------------------------------------------------------ */

  /** Leere Angaben mit einer Person. */
  function leereAngaben() {
    return {
      arbeitsform: '',
      notenform: '',
      projekttitel: '',
      problem: '',
      zweck: '',
      personen: [leerePerson()],
      zusatzfelder: {}
    };
  }

  /** Meldung der Regel mit ersetzten Platzhaltern {max}, {laenge}, {datum}, {anzahl}. */
  function meldungMitWerten(regel) {
    const parameter = regel && istObjekt(regel.parameter) ? regel.parameter : {};
    const meldung = regel && typeof regel.meldung === 'string' ? regel.meldung : '';
    return meldung.replace(/\{(max|laenge|datum|anzahl)\}/g, function (ganz, name) {
      if (parameter[name] === undefined || parameter[name] === null) {
        return ganz;
      }
      return name === 'datum' ? datumDeutsch(parameter[name]) : String(parameter[name]);
    });
  }

  /**
   * Prüft die Angaben gegen einen (gültigen) Regelsatz.
   * optionen.heute: Date oder "JJJJ-MM-TT" (wird nicht selbst ermittelt, damit
   * sich die Frist testen lässt); optionen.abgesendet: true nach dem Absenden.
   */
  function pruefeExpose(regelsatz, angaben, optionen) {
    const opt = optionen || {};
    const abgesendet = opt.abgesendet === true;
    const normal = normalisiereAngaben(angaben);

    // Ein Schwerpunkt, den es im Katalog nicht gibt, gilt als nicht gewählt
    const katalog = new Set((regelsatz.schwerpunkte || []).map(function (s) { return s.nr; }));
    normal.personen.forEach(function (person) {
      if (person.schwerpunkt !== null && !katalog.has(person.schwerpunkt)) {
        person.schwerpunkt = null;
      }
    });

    const kontext = {
      angaben: normal,
      istGruppe: normal.arbeitsform === 'gruppe', // leer zählt wie Einzelarbeit
      heute: alsIsoDatum(opt.heute)
    };

    const ergebnisse = [];
    let kannErzeugen = true;

    (regelsatz.regeln || []).forEach(function (regel) {
      if (regel.aktiv !== true) {
        return;
      }
      const pruefung = PRUEFUNGEN[regel.typ];
      if (!pruefung) {
        throw new TypeError('pruefeExpose: Unbekannter Regeltyp "' + regel.typ + '". Regelsatz vorher mit pruefeRegelsatz prüfen.');
      }
      const befund = pruefung(regel, kontext);
      const entfaellt = regel.bedingung === 'gruppe' && !kontext.istGruppe;

      let status;
      if (entfaellt) {
        status = 'entfällt';
      } else if (befund.erfuellt) {
        status = 'erfüllt';
      } else if (regel.schwere === 'hinweis') {
        status = 'hinweis';
      } else {
        status = abgesendet ? 'verletzt' : 'offen';
        kannErzeugen = false;
      }

      ergebnisse.push({
        regelId: regel.id,
        bezeichnung: regel.bezeichnung,
        status: status,
        soll: befund.soll,
        ist: entfaellt ? 'gilt nur bei Gruppenarbeit' : befund.ist,
        meldung: meldungMitWerten(regel),
        felder: entfaellt || befund.erfuellt ? [] : befund.felder
      });
    });

    function zaehle(status) {
      return ergebnisse.filter(function (e) { return e.status === status; }).length;
    }

    return {
      ergebnisse: ergebnisse,
      zusammenfassung: {
        erfuellt: zaehle('erfüllt'),
        relevant: ergebnisse.length - zaehle('entfällt'),
        verletzt: zaehle('verletzt'),
        offen: zaehle('offen'),
        hinweise: zaehle('hinweis')
      },
      kannErzeugen: kannErzeugen
    };
  }

  /** Prüft Format und Version; liefert einen Fehlertext oder null. */
  function pruefeKopf(daten, format, art, andereArt) {
    if (!istObjekt(daten)) {
      return 'Die Datei ist kein ' + art.name + ': Sie enthält kein JSON-Objekt.';
    }
    if (!('format' in daten)) {
      return 'Die Datei ist kein ' + art.name + ': Feld ‚format‘ fehlt.';
    }
    if (daten.format === andereArt.format) {
      return 'Die Datei ist ein ' + andereArt.name + ' und kein ' + art.name + '.';
    }
    if (daten.format !== format) {
      return 'Die Datei ist kein ' + art.name + ': Feld ‚format‘ muss „' + format + '“ lauten.';
    }
    if (!('version' in daten)) {
      return 'Die Datei ist kein ' + art.name + ': Feld ‚version‘ fehlt.';
    }
    if (Number.isInteger(daten.version) && daten.version > UNTERSTUETZTE_VERSION) {
      return 'Die Datei stammt aus einer neueren Version von Exposé-Check (Version ' + daten.version +
        '). Gelesen werden nur Dateien der Version ' + UNTERSTUETZTE_VERSION + '.';
    }
    if (daten.version !== UNTERSTUETZTE_VERSION) {
      return 'Die Datei ist kein ' + art.name + ': Feld ‚version‘ muss ' + UNTERSTUETZTE_VERSION + ' sein.';
    }
    return null;
  }

  const ART_REGELSATZ = { name: 'Regelsatz', format: REGELSATZ_FORMAT };
  const ART_ENTWURF = { name: 'gespeicherter Entwurf', format: ENTWURF_FORMAT };

  /**
   * Prüft ein Objekt (z. B. eine importierte Datei) darauf, ob es ein
   * gültiger Regelsatz ist. Liefert { gueltig, fehler } mit deutschen Sätzen.
   */
  function pruefeRegelsatz(daten) {
    const fehler = [];
    function ergebnis() {
      return { gueltig: fehler.length === 0, fehler: fehler };
    }

    const kopf = pruefeKopf(daten, REGELSATZ_FORMAT, ART_REGELSATZ, ART_ENTWURF);
    if (kopf) {
      fehler.push(kopf);
      return ergebnis();
    }

    // Pflichtfelder auf oberster Ebene
    ['titel', 'schwerpunkte', 'zusatzfelder', 'regeln'].forEach(function (name) {
      if (!(name in daten)) {
        fehler.push('Die Datei ist kein Regelsatz: Feld ‚' + name + '‘ fehlt.');
      }
    });
    if (fehler.length > 0) {
      return ergebnis();
    }

    if (!istText(daten.titel)) {
      fehler.push('Der Regelsatz hat keinen Titel: Feld ‚titel‘ ist leer oder kein Text.');
    }

    // Schwerpunkte
    if (!Array.isArray(daten.schwerpunkte)) {
      fehler.push('Feld ‚schwerpunkte‘ muss eine Liste sein.');
    } else if (daten.schwerpunkte.length === 0) {
      fehler.push('Der Regelsatz braucht mindestens einen Theorieschwerpunkt.');
    } else {
      const nummern = new Set();
      daten.schwerpunkte.forEach(function (s, index) {
        const position = index + 1;
        if (!istObjekt(s)) {
          fehler.push('Der Schwerpunkt an Position ' + position + ' ist kein Objekt.');
          return;
        }
        if (!Number.isInteger(s.nr) || s.nr < 1) {
          fehler.push('Der Schwerpunkt an Position ' + position + ' hat keine gültige Nummer. Erlaubt sind ganze Zahlen ab 1.');
        } else if (nummern.has(s.nr)) {
          fehler.push('Die Schwerpunkt-Nummer ' + s.nr + ' kommt mehrfach vor.');
        } else {
          nummern.add(s.nr);
        }
        if (!istText(s.titel)) {
          fehler.push('Der Schwerpunkt an Position ' + position + ' hat keinen Titel.');
        }
      });
    }

    // Zusatzfelder
    const zusatzIds = new Set();
    if (!Array.isArray(daten.zusatzfelder)) {
      fehler.push('Feld ‚zusatzfelder‘ muss eine Liste sein.');
    } else {
      daten.zusatzfelder.forEach(function (z, index) {
        const position = index + 1;
        if (!istObjekt(z)) {
          fehler.push('Das Zusatzfeld an Position ' + position + ' ist kein Objekt.');
          return;
        }
        let name = 'an Position ' + position;
        if (typeof z.id !== 'string' || !ID_MUSTER.test(z.id)) {
          fehler.push('Das Zusatzfeld an Position ' + position + ' hat keine gültige ID. ' + ID_REGEL_TEXT);
        } else if (zusatzIds.has(z.id)) {
          fehler.push('Die ID ‚' + z.id + '‘ wird für mehrere Zusatzfelder verwendet.');
        } else {
          zusatzIds.add(z.id);
          name = '‚' + z.id + '‘';
        }
        if (!istText(z.label)) {
          fehler.push('Das Zusatzfeld ' + name + ' hat keine Beschriftung (Feld ‚label‘).');
        }
        if (!ZUSATZ_ARTEN.includes(z.art)) {
          fehler.push('Beim Zusatzfeld ' + name + ' muss ‚art‘ „einzeilig“ oder „mehrzeilig“ sein.');
        }
      });
    }

    // Regeln
    if (!Array.isArray(daten.regeln)) {
      fehler.push('Feld ‚regeln‘ muss eine Liste sein.');
      return ergebnis();
    }
    const regelIds = new Set();
    daten.regeln.forEach(function (regel, index) {
      const position = index + 1;
      if (!istObjekt(regel)) {
        fehler.push('Die Regel an Position ' + position + ' ist kein Objekt.');
        return;
      }

      let name = 'an Position ' + position;
      if (typeof regel.id !== 'string' || !ID_MUSTER.test(regel.id)) {
        fehler.push('Die Regel an Position ' + position + ' hat keine gültige ID. ' + ID_REGEL_TEXT);
      } else if (regelIds.has(regel.id)) {
        fehler.push('Die ID ‚' + regel.id + '‘ wird für mehrere Regeln verwendet.');
        name = '‚' + regel.id + '‘ an Position ' + position;
      } else {
        regelIds.add(regel.id);
        name = '‚' + regel.id + '‘';
      }

      const typ = TYPEN[regel.typ];
      if (!('typ' in regel)) {
        fehler.push('Bei der Regel ' + name + ' fehlt der Typ (Feld ‚typ‘).');
      } else if (!typ) {
        fehler.push('Die Regel ' + name + ' hat den unbekannten Typ ‚' + regel.typ + '‘. Erlaubt sind ' +
          aufzaehlung(Object.keys(TYPEN).map(function (t) { return TYPEN[t].name; }), 'und') + '.');
      }
      if (!istText(regel.bezeichnung)) {
        fehler.push('Die Regel ' + name + ' hat keine Bezeichnung.');
      }
      if (typeof regel.aktiv !== 'boolean') {
        fehler.push('Bei der Regel ' + name + ' muss ‚aktiv‘ true oder false sein.');
      }
      if (!SCHWEREN.includes(regel.schwere)) {
        fehler.push('Bei der Regel ' + name + ' muss ‚schwere‘ „verletzt“ oder „hinweis“ sein.');
      }
      if (!('bedingung' in regel) || (regel.bedingung !== null && regel.bedingung !== 'gruppe')) {
        fehler.push('Bei der Regel ' + name + ' muss ‚bedingung‘ null oder „gruppe“ sein.');
      }
      if (!istText(regel.meldung)) {
        fehler.push('Die Regel ' + name + ' hat keine Meldung.');
      }
      if (typeof regel.herkunft !== 'string') {
        fehler.push('Bei der Regel ' + name + ' muss ‚herkunft‘ ein Text sein (darf leer sein).');
      }

      if (!istObjekt(regel.parameter)) {
        fehler.push('Bei der Regel ' + name + ' fehlen die Parameter (Feld ‚parameter‘).');
        return;
      }
      if (!typ) {
        return;
      }
      pruefeParameter(regel, typ, name, zusatzIds, fehler);

      // Die Benotung wird nur bei Gruppenarbeit abgefragt (sonst ein verstecktes Pflichtfeld)
      if (regel.typ === 'pflichtangabe' && regel.parameter.feld === 'notenform' && regel.bedingung === null) {
        fehler.push('Die Regel ' + name + ' macht die Benotung zur Pflichtangabe. Die Benotung wird nur bei ' +
          'Gruppenarbeit abgefragt, deshalb muss ‚bedingung‘ hier „gruppe“ sein.');
      }
    });

    return ergebnis();
  }

  /** Parameter und Platzhalter einer Regel mit bekanntem Typ prüfen. */
  function pruefeParameter(regel, typ, name, zusatzIds, fehler) {
    const erwartet = Object.keys(typ.parameter);

    Object.keys(regel.parameter).forEach(function (schluessel) {
      if (!erwartet.includes(schluessel)) {
        fehler.push('Die Regel ' + name + ' hat den unbekannten Parameter ‚' + schluessel + '‘. Der Typ ' +
          typ.name + ' erwartet nur ' +
          aufzaehlung(erwartet.map(function (e) { return parameterName(typ, e); }), 'und') + '.');
      }
    });

    erwartet.forEach(function (schluessel) {
      const art = typ.parameter[schluessel];
      const wert = regel.parameter[schluessel];
      if (wert === undefined) {
        fehler.push('Bei der Regel ' + name + ' fehlt der Parameter ' + parameterName(typ, schluessel) + '.');
        return;
      }
      if (art.art === 'ganzzahl' && (!Number.isInteger(wert) || wert < art.min)) {
        fehler.push('Bei der Regel ' + name + ' muss der Parameter ' + parameterName(typ, schluessel) +
          ' eine ganze Zahl ab ' + art.min + ' sein.');
      }
      if (art.art === 'datum' && !istGueltigesDatum(wert)) {
        fehler.push('Bei der Regel ' + name + ' ist der Parameter ' + parameterName(typ, schluessel) +
          ' kein gültiges Datum im Format JJJJ-MM-TT.');
      }
      if (art.art === 'feld') {
        pruefeFeldverweis(wert, typ, name, zusatzIds, fehler);
      }
    });

    PLATZHALTER.forEach(function (platzhalter) {
      if (typeof regel.meldung === 'string' && regel.meldung.includes('{' + platzhalter + '}') &&
          !erwartet.includes(platzhalter)) {
        fehler.push('Die Meldung der Regel ' + name + ' enthält den Platzhalter {' + platzhalter +
          '}, für den es beim Typ ' + typ.name + ' keinen Wert gibt.');
      }
    });
  }

  function pruefeFeldverweis(feld, typ, name, zusatzIds, fehler) {
    if (typeof feld !== 'string') {
      fehler.push('Bei der Regel ' + name + ' muss der Parameter ' + parameterName(typ, 'feld') + ' ein Feldname sein.');
      return;
    }
    if (istZusatzfeld(feld)) {
      const id = feld.slice('zusatz.'.length);
      if (!zusatzIds.has(id)) {
        fehler.push('Die Regel ' + name + ' bezieht sich auf das Zusatzfeld ‚' + id + '‘, das es im Regelsatz nicht gibt.');
        return;
      }
    } else if (!Object.prototype.hasOwnProperty.call(FELDER, feld)) {
      fehler.push('Die Regel ' + name + ' bezieht sich auf das unbekannte Feld ‚' + feld + '‘.');
      return;
    }
    if (typ.feldArten && !typ.feldArten.includes(feldArt(feld))) {
      fehler.push('Der Typ ' + typ.name + ' der Regel ' + name + ' passt nicht zum Feld ' + feldNomen(feld) +
        ', weil dort etwas ausgewählt und kein Text eingegeben wird.');
    }
    if (typ.nurPersonen && !istPersonenfeld(feld)) {
      fehler.push('Der Typ ' + typ.name + ' der Regel ' + name + ' vergleicht die Angaben der Personen und geht ' +
        'deshalb nur mit Name, Matrikelnummer oder Schwerpunkt der Personen.');
    }
  }

  /**
   * Prüft eine Entwurfsdatei und bringt die Angaben in eine saubere Form.
   * Liefert { gueltig, fehler, angaben, gespeichertAm, regelsatzTitel };
   * bei ungültiger Datei ist angaben null.
   */
  function pruefeEntwurf(daten) {
    const kopf = pruefeKopf(daten, ENTWURF_FORMAT, ART_ENTWURF, ART_REGELSATZ);
    if (kopf) {
      return { gueltig: false, fehler: [kopf], angaben: null, gespeichertAm: null, regelsatzTitel: null };
    }
    if ('angaben' in daten && !istObjekt(daten.angaben)) {
      return {
        gueltig: false,
        fehler: ['Die Datei ist kein gespeicherter Entwurf: Feld ‚angaben‘ hat ein falsches Format.'],
        angaben: null,
        gespeichertAm: null,
        regelsatzTitel: null
      };
    }

    const angaben = normalisiereAngaben(daten.angaben);
    if (angaben.personen.length === 0) {
      angaben.personen.push(leerePerson());
    }
    return {
      gueltig: true,
      fehler: [],
      angaben: angaben,
      gespeichertAm: typeof daten.gespeichertAm === 'string' ? daten.gespeichertAm : null,
      regelsatzTitel: typeof daten.regelsatzTitel === 'string' ? daten.regelsatzTitel : null
    };
  }

  global.pruefeExpose = pruefeExpose;
  global.pruefeRegelsatz = pruefeRegelsatz;
  global.pruefeEntwurf = pruefeEntwurf;
  global.leereAngaben = leereAngaben;
  global.meldungMitWerten = meldungMitWerten;
})(globalThis);
