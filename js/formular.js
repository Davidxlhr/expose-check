/*
 * formular.js – Exposé-Formular: Felder aus dem Regelsatz aufbauen, Personen
 * hinzufügen und entfernen, jede Eingabe an pruefung.js geben und das Ergebnis
 * anzeigen (Prüfübersicht mit Fortschritt, Fehler am Feld, Fehlerübersicht
 * nach dem Absenden), Entwurf als Datei speichern und laden.
 * Wird in der App (Vorschau) UND in der Datei für die Studierenden verwendet,
 * darf deshalb kein fetch enthalten (Regel B20). Braucht pruefung.js (vorher laden).
 * Es wird nichts im Browser gespeichert (kein localStorage, keine Cookies).
 *
 * Klassisches Skript (kein Modul). Nach außen sichtbar ist nur:
 *   starteFormular(wurzelElement, regelsatz, { modus, musterPdfUrl })
 *     modus: "vorschau" (im Regel-Editor, unter einer h2) oder "studierende" (ganze Seite)
 *     musterPdfUrl (optional): Adresse des Muster-Exposés (PDF). In der App
 *       "assets/muster-expose.pdf", in der Datei für die Studierenden eine
 *       Blob-Adresse aus dem eingebetteten PDF. Ohne Adresse kein Muster.
 *   Rückgabe: { aktualisiereRegelsatz(regelsatz), gibAngaben(), gibErgebnis() }
 *
 * Grundsatz: Die Angaben liegen in einem Objekt (Form wie in pruefung.js).
 * Das HTML wird daraus erzeugt. Darum gehen beim Neuaufbau (andere Regeln,
 * Person entfernt) keine Eingaben verloren, und es wird nie etwas gelöscht,
 * das jemand eingetippt hat, außer beim ausdrücklichen „Person entfernen“ und
 * beim Laden eines Entwurfs (ersetzt die Angaben, steht im Hinweis am Feld).
 *
 * Anzeige des Ergebnisses von pruefeExpose (zeigeErgebnis, nach jeder Eingabe):
 *   - Prüfübersicht „Prüfung“ unter dem Formular, ohne Live-Region
 *   - Fehler am Feld erst nach „Exposé erzeugen“ (abgesendet), Absatz <feld-id>-fehler
 *   - Fehlerübersicht über dem Formular, wenn abgesendet und kannErzeugen false
 *
 * Druckansicht (Stufe 5): Passt beim Absenden alles, entsteht am Ende von
 * div.expose ein article.druckansicht mit dem Exposé (nur die Angaben, ohne
 * Formular), danach öffnet window.print() den Druckdialog. Am Bildschirm ist
 * der Artikel ausgeblendet (formular.css), beim Drucken alles andere
 * (druck.css). Ändert sich danach eine Angabe, wird er verworfen, damit nie
 * ein veraltetes Exposé gedruckt wird.
 *
 * Muster-Exposé (Stufe 6): details „Muster-Exposé ansehen“ zwischen Kopf und
 * Entwurf, darin zwei Links (neuer Tab, Herunterladen) und das PDF in einem
 * iframe. Die Links sind da, falls ein Browser das PDF nicht anzeigen kann.
 * Der Bereich wird einmal erzeugt und beim Neuaufbau nicht entfernt, sonst
 * würde das iframe neu laden und der Bereich zuklappen.
 */
(function (global) {
  'use strict';

  const MODI = ['vorschau', 'studierende'];
  const ANSAGE_PAUSE_MS = 1000; // Zählerstand erst nach 1 s Tipp-Pause vorlesen
  const STATUS_ID = 'statusmeldung';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  /* Öffnungsparameter für das Muster-PDF im iframe: Seitenbreite, ohne Seitenleiste.
     view/navpanes versteht Chrome, zoom/pagemode Firefox; Unbekanntes ignorieren beide. */
  const MUSTER_ANSICHT = '#view=FitH&navpanes=0&zoom=page-width&pagemode=none';

  /* Entwurfsdatei: Form wie in pruefung.js (pruefeEntwurf) */
  const ENTWURF_FORMAT = 'expose-check-entwurf';
  const ENTWURF_VERSION = 1;
  const ENTWURF_KEIN_ENTWURF = 'Diese Datei ist kein Exposé-Entwurf. Wählen Sie eine JSON-Datei, ' +
    'die Sie mit „Entwurf speichern“ erstellt haben.';

  /*
   * Darstellung der Status in der Prüfübersicht. Das Statuswort trägt die
   * Information (B14), Symbol und Farbe (Klasse) sind nur zusätzlich.
   */
  const STATUS_ANZEIGE = {
    'erfüllt': { wort: 'erfüllt', symbol: '✓', klasse: 'erfuellt' },
    'offen': { wort: 'offen', symbol: '○', klasse: 'offen' },
    'verletzt': { wort: 'verletzt', symbol: '✗', klasse: 'verletzt' },
    'hinweis': { wort: 'Hinweis', symbol: '!', klasse: 'hinweis' },
    'entfällt': { wort: 'entfällt', symbol: '–', klasse: 'entfaellt' }
  };

  /* Beschriftungen der festen Felder */
  const TEXTE = {
    arbeitsform: 'Arbeitsform',
    notenform: 'Benotung',
    projekttitel: 'Projekttitel',
    problem: 'Problem',
    zweck: 'Zweck',
    'person.name': 'Name',
    'person.matrikelnummer': 'Matrikelnummer',
    'person.schwerpunkt': 'Theorieschwerpunkt'
  };

  /* Erklärender Teil des Hinweistexts (die Regeln werden angehängt) */
  const BESCHREIBUNGEN = {
    problem: 'Beschreiben Sie das Problem, das Ihre Anwendung löst.',
    zweck: 'Beschreiben Sie, was Ihre Anwendung tun soll.'
  };

  /* Satzende für die Eindeutigkeit: „In einer Gruppe “ + Text */
  const EINDEUTIG_TEXTE = {
    'person.name': 'hat jede Person einen anderen Namen.',
    'person.matrikelnummer': 'hat jede Person eine andere Matrikelnummer.',
    'person.schwerpunkt': 'wählt jede Person einen anderen Schwerpunkt.'
  };

  /* ------------------------------------------------------------------ */
  /* Kleine Hilfsfunktionen                                              */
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

  function leerePerson() {
    return { name: '', matrikelnummer: '', schwerpunkt: null };
  }

  /** "2026-11-06" → "06.11.2026" */
  function datumDeutsch(iso) {
    const teile = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    return teile ? teile[3] + '.' + teile[2] + '.' + teile[1] : iso;
  }

  function zweistellig(zahl) {
    return String(zahl).padStart(2, '0');
  }

  /** Date → "2026-12-06" (Ortszeit, für den Dateinamen) */
  function isoDatum(datum) {
    return datum.getFullYear() + '-' + zweistellig(datum.getMonth() + 1) + '-' + zweistellig(datum.getDate());
  }

  /** Zeitpunkt aus der Entwurfsdatei (ISO) → "06.12.2026" (Ortszeit) oder null */
  function gespeichertAmDeutsch(text) {
    const datum = typeof text === 'string' ? new Date(text) : null;
    if (!datum || Number.isNaN(datum.getTime())) {
      return null;
    }
    return zweistellig(datum.getDate()) + '.' + zweistellig(datum.getMonth() + 1) + '.' + datum.getFullYear();
  }

  /** 1 → "1 Hinweis", 2 → "2 Hinweise" */
  function anzahlText(anzahl, einzahl, mehrzahl) {
    return anzahl + ' ' + (anzahl === 1 ? einzahl : mehrzahl);
  }

  /** Element im SVG-Namensraum (für die Fortschrittsanzeige) */
  function svgEl(tag, attribute) {
    const element = document.createElementNS(SVG_NS, tag);
    Object.keys(attribute || {}).forEach(function (name) {
      element.setAttribute(name, String(attribute[name]));
    });
    return element;
  }

  /**
   * Setzt die Fehler-IDs (endend auf „-fehler“) in aria-describedby, direkt
   * hinter den Hinweis (B9). Andere Verweise (Hinweis, Zähler) bleiben stehen.
   * Ändert das Attribut nur, wenn sich wirklich etwas ändert.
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

  /**
   * Text einer Fehlermeldung, sichtbar mit „Fehler“ vorne (B9).
   * Ohne einleitung: „Fehler: <text>“. Mit einleitung (z. B. „im Feld“):
   * „Fehler im Feld Zweck: Kürzen Sie …“, text ist dann „Zweck: Kürzen Sie …“,
   * also genau der Wortlaut des Links in der Fehlerübersicht.
   */
  function fuelleFehlertext(absatz, text, einleitung) {
    const ganz = einleitung ? einleitung + ' ' + text : ': ' + text;
    if (absatz.getAttribute('data-text') === ganz) {
      return; // gleicher Text: nichts anfassen, damit nichts neu vorgelesen wird
    }
    absatz.setAttribute('data-text', ganz);
    if (einleitung) {
      absatz.replaceChildren(el('strong', { text: 'Fehler' }), ' ' + ganz);
    } else {
      absatz.replaceChildren(el('strong', { text: 'Fehler:' }), ' ' + text);
    }
  }

  function zaehlerText(laenge, max) {
    let text = laenge + ' von ' + max + ' Zeichen';
    if (laenge > max) {
      text += ', ' + (laenge - max) + ' zu viel'; // nicht nur über Farbe (B14)
    }
    return text;
  }

  /** Feldname aus pruefung.js → ID im Formular (personIndex zählt ab 0) */
  function feldId(feld, personIndex) {
    if (feld.startsWith('person.')) {
      return 'person-' + (personIndex + 1) + '-' + feld.slice('person.'.length);
    }
    if (feld.startsWith('zusatz.')) {
      return 'zusatz-' + feld.slice('zusatz.'.length);
    }
    return feld;
  }

  /* ------------------------------------------------------------------ */
  /* Formular                                                            */
  /* ------------------------------------------------------------------ */

  function starteFormular(wurzelElement, regelsatz, optionen) {
    const opt = optionen || {};
    if (!wurzelElement || typeof wurzelElement.append !== 'function') {
      throw new TypeError('starteFormular: wurzelElement muss ein HTML-Element sein.');
    }
    if (!MODI.includes(opt.modus)) {
      throw new TypeError('starteFormular: optionen.modus muss "vorschau" oder "studierende" sein.');
    }
    const modus = opt.modus;
    const musterUrl = typeof opt.musterPdfUrl === 'string' && opt.musterPdfUrl !== '' ? opt.musterPdfUrl : null;
    let musterElement = null; // details „Muster-Exposé ansehen“, bleibt über Neuaufbauten erhalten
    // Vorschau steht im Editor unter der h2 „Vorschau …“, die Studierenden-Seite beginnt mit h1
    const ebene = modus === 'vorschau' ? 3 : 1;

    const zustand = {
      regelsatz: null,
      aktiveRegeln: [],
      angaben: global.leereAngaben(),
      abgesendet: false, // erst nach „Exposé erzeugen“ gibt es Fehler am Feld
      ergebnis: null,
      // Rückmeldungen beim Entwurf (überleben den Neuaufbau des Formulars)
      entwurf: { meldung: '', fehler: '', hinweise: [] }
    };

    // Verweise auf Teile, die sich ohne Neuaufbau ändern (werden bei jedem Aufbau neu gesetzt)
    let teile = {};
    const ansageTimer = new Map(); // Feld-ID → Timeout der Zähler-Ansage
    let statusTimer = null;

    const status = statusbereich();

    // Eigener Behälter: Neuaufbau ersetzt nur ihn, nie den Statusbereich (falls der im Wurzelelement liegt)
    const inhalt = el('div', { class: 'expose' });
    uebernimmRegelsatz(regelsatz);
    Array.from(wurzelElement.childNodes).forEach(function (kind) {
      if (kind !== status) {
        kind.remove(); // z. B. „Die Vorschau wird geladen …“
      }
    });
    wurzelElement.prepend(inhalt);
    wurzelElement.addEventListener('input', beiEingabe);
    wurzelElement.addEventListener('change', beiAuswahl);
    wurzelElement.addEventListener('click', beiKlick);
    wurzelElement.addEventListener('focusout', beiFokusVerlust);
    wurzelElement.addEventListener('submit', beiAbsenden);
    aufbauen();
    pruefen();

    return {
      /** Neue Regeln übernehmen (z. B. aus dem Editor). Eingaben bleiben erhalten. */
      aktualisiereRegelsatz: function (neuerRegelsatz) {
        uebernimmRegelsatz(neuerRegelsatz);
        neuAufbauenMitFokus();
        pruefen();
      },
      gibAngaben: function () {
        return kopie(zustand.angaben);
      },
      gibErgebnis: function () {
        return zustand.ergebnis;
      }
    };

    /* ---------------- Regeln ---------------- */

    function uebernimmRegelsatz(neu) {
      const pruefung = global.pruefeRegelsatz(neu);
      if (!pruefung.gueltig) {
        throw new TypeError('starteFormular: Der Regelsatz ist ungültig. ' + pruefung.fehler.join(' '));
      }
      // Kopie: spätere Änderungen am Objekt des Editors wirken erst über aktualisiereRegelsatz
      zustand.regelsatz = kopie(neu);
      // Inaktive Regeln haben gar keine Wirkung
      zustand.aktiveRegeln = zustand.regelsatz.regeln.filter(function (r) { return r.aktiv === true; });
    }

    function regeln(typ, feld) {
      return zustand.aktiveRegeln.filter(function (r) {
        return r.typ === typ && (feld === undefined || r.parameter.feld === feld);
      });
    }

    function istGruppe() {
      return zustand.angaben.arbeitsform === 'gruppe';
    }

    /** Pflicht, wenn eine aktive Pflichtangabe gilt (bedingung "gruppe" nur bei Gruppenarbeit). */
    function istPflicht(feld) {
      return regeln('pflichtangabe', feld).some(function (r) {
        return r.bedingung !== 'gruppe' || istGruppe();
      });
    }

    /** Kleinste Zeichengrenze des Feldes oder null */
    function zeichengrenze(feld) {
      const werte = regeln('zeichengrenze', feld).map(function (r) { return r.parameter.max; });
      return werte.length ? Math.min.apply(null, werte) : null;
    }

    function formatLaenge(feld) {
      const treffer = regeln('format', feld);
      return treffer.length ? treffer[0].parameter.laenge : null;
    }

    /** Höchstzahl der Personen oder null (keine Grenze) */
    function hoechstanzahl() {
      const werte = regeln('hoechstanzahl').map(function (r) { return r.parameter.max; });
      return werte.length ? Math.min.apply(null, werte) : null;
    }

    function mindestanzahl() {
      return istGruppe() ? 2 : 1;
    }

    function nurBeiGruppe(regel, text) {
      return regel.bedingung === 'gruppe' ? 'Bei Gruppenarbeit: ' + text : text;
    }

    /** Hinweistext vor dem Feld (B16): Beschreibung + Format + Zeichengrenze */
    function hinweisText(feld) {
      const saetze = [];
      if (BESCHREIBUNGEN[feld]) {
        saetze.push(BESCHREIBUNGEN[feld]);
      }
      regeln('format', feld).slice(0, 1).forEach(function (r) {
        saetze.push(nurBeiGruppe(r, r.parameter.laenge + (r.parameter.laenge === 1 ? ' Ziffer.' : ' Ziffern.')));
      });
      const max = zeichengrenze(feld);
      if (max !== null) {
        const regel = regeln('zeichengrenze', feld).filter(function (r) { return r.parameter.max === max; })[0];
        saetze.push(nurBeiGruppe(regel, 'Höchstens ' + max + ' Zeichen.'));
      }
      return saetze.join(' ');
    }

    function beschriftung(feld) {
      return TEXTE[feld] || feld;
    }

    /* ---------------- Statusbereich (B12) ---------------- */

    /**
     * Nimmt den vorhandenen Statusbereich der Seite (index.html bzw. Datei der
     * Studierenden haben ihn schon im HTML). Fehlt er, wird er sofort beim Start
     * leer angelegt, also bevor die erste Meldung hineinkommt.
     */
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

    /* ---------------- Aufbau ---------------- */

    function ueberschrift(stufe, attribute) {
      return el('h' + Math.min(ebene + stufe, 6), attribute);
    }

    function aufbauen() {
      ansageTimer.forEach(clearTimeout);
      ansageTimer.clear();
      teile = {};

      const rs = zustand.regelsatz;
      // document.title setzt aktualisiereTitel() nach jeder Prüfung (nur im Modus studierende)

      const kopf = el('div', { class: 'formular-kopf' }, [
        ueberschrift(0, { text: 'Exposé erstellen – ' + rs.titel }),
        el('p', { text: 'Füllen Sie das Formular aus, prüfen Sie Ihre Angaben anhand der Vorgaben und ' +
          'speichern Sie das Exposé anschließend als PDF.' }),
        el('p', { text: 'Alle Felder sind Pflichtfelder, außer sie sind als (optional) gekennzeichnet.' }),
        el('p', {}, [
          el('strong', { text: 'Hinweis:' }),
          ' Das Exposé wird als PDF ausgegeben. „Exposé erzeugen“ öffnet dazu die Druckfunktion Ihres ' +
          'Browsers. Wählen Sie dort „Als PDF speichern“.'
        ])
      ]);
      regeln('frist').forEach(function (r) {
        kopf.append(el('p', { class: 'frist' }, [
          el('strong', { text: r.bezeichnung + ':' }),
          ' ',
          el('time', { datetime: r.parameter.datum, text: datumDeutsch(r.parameter.datum) })
        ]));
      });

      const formular = el('form', { class: 'formular', novalidate: true }, [
        auswahlGruppe('arbeitsform', [['einzel', 'Einzelarbeit'], ['gruppe', 'Gruppenarbeit']]),
        auswahlGruppe('notenform', [['gruppennote', 'Gruppennote'], ['einzelnoten', 'Einzelnoten']]),
        textfeld({ feld: 'projekttitel', id: 'projekttitel', wert: zustand.angaben.projekttitel }),
        personenBereich(),
        textfeld({ feld: 'problem', id: 'problem', wert: zustand.angaben.problem, mehrzeilig: true }),
        textfeld({ feld: 'zweck', id: 'zweck', wert: zustand.angaben.zweck, mehrzeilig: true })
      ]);
      zusatzfelder().forEach(function (z) {
        const feld = 'zusatz.' + z.id;
        formular.append(textfeld({
          feld: feld,
          id: feldId(feld),
          text: z.label,
          wert: zustand.angaben.zusatzfelder[z.id] || '',
          mehrzeilig: z.art === 'mehrzeilig'
        }));
      });
      teile.absendenMeldung = el('p', { id: 'absenden-meldung', class: 'erfolg' });
      formular.append(el('div', { class: 'absenden' }, [
        // Vorher sagen, was passiert und was im Druckdialog zu wählen ist (B16)
        el('p', {
          id: 'absenden-hinweis',
          class: 'hinweis',
          text: 'Prüft Ihre Angaben. Passt alles, öffnet sich die Druckfunktion Ihres Browsers. ' +
            'Wählen Sie dort als Ziel „Als PDF speichern“ und lassen Sie die Ränder auf „Standard“.'
        }),
        el('button', {
          type: 'submit',
          class: 'knopf-haupt',
          'aria-describedby': 'absenden-hinweis',
          text: 'Exposé erzeugen'
        }),
        teile.absendenMeldung
      ]));

      teile.formular = formular;
      teile.benotung = formular.querySelector('[data-gruppe="notenform"]');
      teile.druck = null; // Druckansicht gibt es erst nach erfolgreichem Absenden
      // Reihenfolge: Kopf, Muster, Entwurf, (Fehlerübersicht, nur bei Bedarf), Formular, Prüfung
      fehleruebersicht();
      const muster = musterBereich();
      // Das Muster bleibt im DOM (kein Neuladen des PDFs, bleibt aufgeklappt), alles andere wird ersetzt
      Array.from(inhalt.childNodes).forEach(function (kind) {
        if (kind !== muster) {
          kind.remove();
        }
      });
      if (muster) {
        if (muster.parentNode !== inhalt) {
          inhalt.append(muster);
        }
        inhalt.prepend(kopf);
      } else {
        inhalt.append(kopf);
      }
      inhalt.append(entwurfBereich(), formular, pruefBereich());
      if (modus === 'studierende') {
        // Nur im Druck sichtbar, wenn jemand die Seite druckt, bevor ein Exposé erzeugt ist (druck.css)
        inhalt.append(el('p', {
          class: 'druck-leer',
          text: 'Es wurde noch kein Exposé erzeugt. Klicken Sie im Formular auf „Exposé erzeugen“ und wählen ' +
            'Sie im Druckdialog „Als PDF speichern“.'
        }));
      }
      aktualisiereZustand();
    }

    /* ---------------- Muster-Exposé ---------------- */

    /**
     * Aufklappbarer Bereich mit dem Muster-Exposé (nativ per details/summary,
     * Tastatur und Screenreader ohne Nachbau). Zuerst Erklärung und Links, dann
     * das PDF: Wer per Tastatur weitergeht, kommt an den Links vorbei, bevor der
     * Fokus in den PDF-Betrachter wandert. loading="lazy": Das PDF lädt erst,
     * wenn der Bereich aufgeklappt wird.
     */
    function musterBereich() {
      if (!musterUrl) {
        return null;
      }
      if (musterElement) {
        return musterElement;
      }
      musterElement = el('details', { class: 'muster' }, [
        el('summary', { text: 'Muster-Exposé ansehen' }),
        el('div', { class: 'muster-inhalt' }, [
          el('p', { text: 'So sieht ein fertiges Exposé aus, das „Exposé erzeugen“ als PDF gespeichert hat: eine ' +
            'Gruppenarbeit mit zwei Personen und ausgedachten Angaben. Das Muster folgt den Standardvorgaben, ' +
            'für Ihr Exposé gelten die Vorgaben in diesem Formular.' }),
          el('ul', { class: 'muster-links' }, [
            el('li', {}, [el('a', { href: musterUrl, target: '_blank', text: 'Muster-Exposé in neuem Tab öffnen (PDF)' })]),
            el('li', {}, [el('a', { href: musterUrl, download: 'muster-expose.pdf', text: 'Muster-Exposé herunterladen (PDF)' })])
          ]),
          el('iframe', { class: 'muster-pdf', src: musterUrl + MUSTER_ANSICHT, title: 'Muster-Exposé (PDF)', loading: 'lazy' })
        ])
      ]);
      return musterElement;
    }

    /* ---------------- Entwurf speichern und laden ---------------- */

    /**
     * Bereich „Entwurf“: Speichern als Download, Laden über ein natives
     * input type="file" mit sichtbarem label (Tastatur, Screenreader, B3).
     */
    function entwurfBereich() {
      const titelId = 'entwurf-titel';
      const datei = el('input', {
        type: 'file',
        id: 'entwurf-datei',
        name: 'entwurf-datei',
        accept: '.json,application/json',
        'aria-describedby': 'entwurf-datei-hinweis'
      });
      const bereich = el('section', { class: 'entwurf', 'aria-labelledby': titelId }, [
        ueberschrift(1, { id: titelId, text: 'Entwurf' }),
        el('p', { text: 'Speichern Sie Ihre Angaben als Datei, um später weiterzuarbeiten. Im Browser wird ' +
          'nichts gespeichert: Ohne Entwurfsdatei sind die Angaben nach dem Schließen der Seite verloren.' }),
        el('div', { class: 'entwurf-speichern' }, [
          el('button', { type: 'button', 'data-aktion': 'entwurf-speichern', text: 'Entwurf speichern' })
        ]),
        el('div', { class: 'feld entwurf-laden' }, [
          el('label', { for: 'entwurf-datei', text: 'Entwurf laden' }),
          el('p', {
            id: 'entwurf-datei-hinweis',
            class: 'hinweis',
            text: 'JSON-Datei, die Sie mit „Entwurf speichern“ erstellt haben. Die Angaben im Formular ' +
              'werden dabei durch die Angaben aus der Datei ersetzt.'
          }),
          datei
        ]),
        el('p', { id: 'entwurf-meldung', class: 'erfolg' }),
        el('div', { id: 'entwurf-hinweise', class: 'entwurf-hinweise' })
      ]);
      teile.entwurf = bereich;
      teile.entwurfDatei = datei;
      zeichneEntwurf();
      return bereich;
    }

    /** Zeigt Fehler, Erfolgsmeldung und Hinweise aus zustand.entwurf an. */
    function zeichneEntwurf() {
      const angaben = zustand.entwurf;
      const datei = teile.entwurfDatei;
      let fehler = teile.entwurf.querySelector('#entwurf-datei-fehler');

      if (angaben.fehler) {
        // zwischen Beschriftung/Hinweis und Feld, wie bei den Formularfeldern
        if (!fehler) {
          fehler = el('p', { id: 'entwurf-datei-fehler', class: 'fehlertext' });
          datei.before(fehler);
        }
        fuelleFehlertext(fehler, angaben.fehler);
        datei.setAttribute('aria-invalid', 'true');
        setzeFehlerVerweise(datei, ['entwurf-datei-fehler']);
      } else {
        if (fehler) {
          fehler.remove();
        }
        datei.removeAttribute('aria-invalid');
        setzeFehlerVerweise(datei, []);
      }

      teile.entwurf.querySelector('#entwurf-meldung').textContent = angaben.meldung;
      const hinweise = teile.entwurf.querySelector('#entwurf-hinweise');
      hinweise.replaceChildren();
      if (angaben.hinweise.length > 0) {
        hinweise.append(
          el('p', {}, [el('strong', {
            text: angaben.hinweise.length === 1 ? 'Hinweis zum geladenen Entwurf:' : 'Hinweise zum geladenen Entwurf:'
          })]),
          el('ul', {}, angaben.hinweise.map(function (text) { return el('li', { text: text }); }))
        );
      }
    }

    /** Lädt die Angaben als Datei herunter (Blob + createObjectURL, kein Speichern im Browser). */
    function entwurfSpeichern() {
      const jetzt = new Date();
      const entwurf = {
        format: ENTWURF_FORMAT,
        version: ENTWURF_VERSION,
        gespeichertAm: jetzt.toISOString(),
        regelsatzTitel: zustand.regelsatz.titel,
        angaben: kopie(zustand.angaben)
      };
      const blob = new Blob([JSON.stringify(entwurf, null, 2) + '\n'], { type: 'application/json' });
      const adresse = URL.createObjectURL(blob);
      const link = el('a', { href: adresse, download: 'expose-entwurf_' + isoDatum(jetzt) + '.json', hidden: true });
      document.body.append(link);
      link.click();
      link.remove();
      // Firefox braucht die Adresse noch kurz nach dem Klick
      setTimeout(function () { URL.revokeObjectURL(adresse); }, 5000);

      zustand.entwurf.meldung = 'Entwurf gespeichert.';
      zustand.entwurf.fehler = '';
      zeichneEntwurf();
      ansagen('Entwurf gespeichert.');
    }

    /** Liest die gewählte Datei; das Ergebnis übernimmt entwurfUebernehmen. */
    function entwurfLaden(eingabe) {
      const datei = eingabe.files && eingabe.files[0];
      if (!datei) {
        return;
      }
      datei.text().then(function (text) {
        let daten;
        try {
          daten = JSON.parse(text);
        } catch (fehler) {
          daten = undefined; // kein JSON: pruefeEntwurf meldet „kein Entwurf“
        }
        entwurfUebernehmen(daten);
      }, function () {
        entwurfUebernehmen(undefined);
      });
    }

    /**
     * Prüft die Daten mit pruefeEntwurf. Passt die Datei, ersetzt sie die
     * Angaben, das Formular wird neu aufgebaut und abgesendet ist wieder false.
     * Sonst bleibt das Formular, wie es war, und neben dem Feld steht ein Fehler.
     */
    function entwurfUebernehmen(daten) {
      const pruefung = global.pruefeEntwurf(daten);
      if (!pruefung.gueltig) {
        const neuer = daten !== null && typeof daten === 'object' && daten.format === ENTWURF_FORMAT &&
          Number.isInteger(daten.version) && daten.version > ENTWURF_VERSION;
        zustand.entwurf = { meldung: '', fehler: neuer ? pruefung.fehler[0] : ENTWURF_KEIN_ENTWURF, hinweise: [] };
        teile.entwurfDatei.value = ''; // dieselbe Datei kann erneut gewählt werden
        zeichneEntwurf();
        ansagen('Fehler: ' + zustand.entwurf.fehler);
        return;
      }

      const angaben = pruefung.angaben;
      const hinweise = [];

      if (pruefung.regelsatzTitel !== null && pruefung.regelsatzTitel !== zustand.regelsatz.titel) {
        hinweise.push('Der Entwurf wurde mit dem Regelsatz „' + pruefung.regelsatzTitel + '“ gespeichert. ' +
          'Dieses Formular verwendet den Regelsatz „' + zustand.regelsatz.titel + '“. Prüfen Sie Ihre ' +
          'Angaben anhand der Prüfung unter dem Formular.');
      }

      // Schwerpunkte, die es im Katalog nicht gibt, werden leer gesetzt
      const katalog = zustand.regelsatz.schwerpunkte.map(function (s) { return s.nr; });
      angaben.personen.forEach(function (person, index) {
        if (person.schwerpunkt !== null && !katalog.includes(person.schwerpunkt)) {
          hinweise.push('Person ' + (index + 1) + ': Den Schwerpunkt mit der Nummer ' + person.schwerpunkt +
            ' gibt es in diesem Formular nicht. Die Auswahl wurde zurückgesetzt, bitte wählen Sie neu.');
          person.schwerpunkt = null;
        }
      });

      // wie im Formular: Gruppenarbeit hat mindestens 2 Personen (es kommt nur eine leere dazu)
      if (angaben.arbeitsform === 'gruppe') {
        while (angaben.personen.length < 2) {
          angaben.personen.push(leerePerson());
        }
      }

      // zu viele Personen werden trotzdem geladen und als Verstoß geprüft
      const max = hoechstanzahl();
      if (max !== null) {
        const gruppe = angaben.arbeitsform === 'gruppe';
        const erlaubt = gruppe ? max : 1;
        if (angaben.personen.length > erlaubt) {
          hinweise.push('Der Entwurf enthält ' + anzahlText(angaben.personen.length, 'Person', 'Personen') + ', ' +
            (gruppe ? 'erlaubt sind höchstens ' + max + '.' : 'bei Einzelarbeit ist es 1 Person.') +
            ' Entfernen Sie überzählige Personen oder ändern Sie die Arbeitsform.');
        }
      }

      const datum = gespeichertAmDeutsch(pruefung.gespeichertAm);
      const meldung = datum ? 'Entwurf vom ' + datum + ' geladen.' : 'Entwurf geladen.';
      zustand.angaben = angaben;
      zustand.abgesendet = false;
      zustand.entwurf = { meldung: meldung, fehler: '', hinweise: hinweise };
      neuAufbauenMitFokus(); // Fokus bleibt auf „Entwurf laden“
      pruefen();

      let ansage = meldung;
      if (hinweise.length > 0) {
        ansage += ' ' + (hinweise.length === 1 ? 'Hinweis: ' : anzahlText(hinweise.length, 'Hinweis', 'Hinweise') + ': ') +
          hinweise.join(' ');
      }
      ansagen(ansage);
    }

    /* ---------------- Fehlerübersicht und Prüfung (Aufbau) ---------------- */

    /**
     * Fehlerübersicht direkt über dem Formular (B11). Steht nur im DOM, solange
     * nach dem Absenden etwas fehlt (keine versteckte, leere Überschrift).
     * Die Überschrift bekommt per Skript den Fokus (tabindex="-1", B6).
     */
    function fehleruebersicht() {
      teile.uebersichtTitel = ueberschrift(1, { id: 'fehleruebersicht-titel', tabindex: '-1' });
      teile.uebersichtListe = el('ul', { class: 'fehlerliste' });
      teile.uebersicht = el('div', { id: 'fehleruebersicht', class: 'fehleruebersicht' }, [
        teile.uebersichtTitel,
        teile.uebersichtListe
      ]);
      return teile.uebersicht;
    }

    /**
     * Abschnitt „Prüfung“ unter dem Formular: Fortschrittsbalken (SVG mit
     * role="img", benannt über den sichtbaren Text daneben) und eine Liste mit
     * einem Eintrag je aktiver Regel. Keine Live-Region: Die Liste ändert sich
     * bei jeder Eingabe und würde den Screenreader sonst überfluten.
     */
    function pruefBereich() {
      const titelId = 'pruefung-titel';
      teile.fuellung = svgEl('rect', { class: 'fortschritt-fuellung', x: 0, y: 0, width: '0%', height: '100%' });
      const balken = svgEl('svg', {
        class: 'fortschritt-balken',
        role: 'img',
        'aria-labelledby': 'fortschritt-text',
        focusable: 'false'
      });
      balken.append(teile.fuellung);
      teile.fortschrittText = el('p', { id: 'fortschritt-text', class: 'fortschritt-text' });
      teile.pruefliste = el('ul', { class: 'pruefliste' });

      return el('section', { class: 'pruefung', 'aria-labelledby': titelId }, [
        ueberschrift(1, { id: titelId, text: 'Prüfung' }),
        el('p', { text: 'Hier sehen Sie für jede Vorgabe, ob Ihre Angaben sie erfüllen. Die Liste ändert ' +
          'sich bei jeder Eingabe. Was noch offen ist, wird nach „Exposé erzeugen“ als Fehler am Feld angezeigt.' }),
        el('div', { class: 'fortschritt' }, [balken, teile.fortschrittText]),
        teile.pruefliste
      ]);
    }

    /** Zusatzfelder erscheinen nur, wenn es eine aktive Pflichtangabe auf sie gibt. */
    function zusatzfelder() {
      return zustand.regelsatz.zusatzfelder.filter(function (z) {
        return regeln('pflichtangabe', 'zusatz.' + z.id).length > 0;
      });
    }

    /**
     * Radiogruppe als fieldset mit legend; IDs <feld>-<wert>.
     * role="radiogroup": aria-invalid ist an einzelnen Radiobuttons nicht
     * erlaubt (ARIA 1.2, Nu Html Checker warnt), an einer Radiogruppe schon.
     * So trägt die Gruppe den Fehlerzustand und über aria-describedby den Text.
     */
    function auswahlGruppe(feld, optionenListe) {
      const legende = el('legend', { 'data-beschriftung': feld, 'data-text': beschriftung(feld) });
      const gruppe = el('fieldset', { class: 'auswahlgruppe', role: 'radiogroup', 'data-gruppe': feld }, [legende]);
      optionenListe.forEach(function (option) {
        const id = feld + '-' + option[0];
        gruppe.append(el('div', { class: 'auswahl' }, [
          el('input', {
            type: 'radio',
            id: id,
            name: feld,
            value: option[0],
            checked: zustand.angaben[feld] === option[0],
            'data-feld': feld
          }),
          el('label', { for: id, text: option[1] })
        ]));
      });
      return gruppe;
    }

    /**
     * Ein Text- oder Zahlfeld mit Label, Hinweis (davor) und Zähler (danach).
     * einstellung: { feld, id, wert, text?, mehrzeilig?, personIndex?, attribute? }
     */
    function textfeld(einstellung) {
      const feld = einstellung.feld;
      const id = einstellung.id;
      const hinweis = hinweisText(feld);
      const max = zeichengrenze(feld);
      const beschreibtMit = [];
      const kinder = [el('label', {
        for: id,
        'data-beschriftung': feld,
        'data-text': einstellung.text || beschriftung(feld)
      })];

      if (hinweis) {
        kinder.push(el('p', { id: id + '-hinweis', class: 'hinweis', text: hinweis }));
        beschreibtMit.push(id + '-hinweis');
      }
      if (max !== null) {
        beschreibtMit.push(id + '-zaehler');
      }

      const laenge = formatLaenge(feld);
      const attribute = Object.assign({
        id: id,
        name: id,
        'data-feld': feld,
        'data-person': einstellung.personIndex,
        'aria-describedby': beschreibtMit.length ? beschreibtMit.join(' ') : null,
        // Format = nur Ziffern: Zifferntastatur und pattern (bedeutungstragend, Prüfung macht pruefung.js)
        inputmode: laenge !== null ? 'numeric' : null,
        pattern: laenge !== null ? '[0-9]{' + laenge + '}' : null
      }, einstellung.attribute || {});

      let eingabe;
      if (einstellung.mehrzeilig) {
        attribute.rows = 8;
        eingabe = el('textarea', attribute); // bewusst ohne maxlength (B8)
      } else {
        attribute.type = 'text';
        eingabe = el('input', attribute);
      }
      eingabe.value = einstellung.wert;
      kinder.push(eingabe);

      if (max !== null) {
        kinder.push(el('p', { id: id + '-zaehler', class: 'zaehler' }));
      }
      const wrapper = el('div', { class: 'feld' }, kinder);
      if (max !== null) {
        zeigeZaehler(wrapper.querySelector('.zaehler'), eingabe.value.length, max);
      }
      return wrapper;
    }

    function zeigeZaehler(zaehler, laenge, max) {
      zaehler.textContent = zaehlerText(laenge, max);
      zaehler.classList.toggle('zaehler--zu-viel', laenge > max);
    }

    /** Hinweise zum Personenbereich: Gruppengröße und Eindeutigkeit (B16) */
    function personenHinweis() {
      const saetze = [];
      const max = hoechstanzahl();
      if (max !== null) {
        saetze.push(max === 2 ? 'Eine Gruppe besteht aus 2 Personen.'
          : 'Eine Gruppe besteht aus 2 bis höchstens ' + max + ' Personen.');
      }
      regeln('eindeutigkeit').forEach(function (r) {
        const anfang = r.bedingung === 'gruppe' ? 'In einer Gruppe ' : 'Bei mehreren Personen ';
        saetze.push(anfang + EINDEUTIG_TEXTE[r.parameter.feld]);
      });
      return saetze.join(' ');
    }

    function personenBereich() {
      const hinweis = personenHinweis();
      const liste = el('div', { class: 'personen-liste' });
      const meldung = el('p', { id: 'person-hinzufuegen-meldung', class: 'meldung' });
      const knopf = el('button', {
        type: 'button',
        id: 'person-hinzufuegen',
        'data-aktion': 'person-hinzufuegen',
        'aria-describedby': 'person-hinzufuegen-meldung' + (hinweis ? ' personen-hinweis' : ''),
        text: 'Person hinzufügen'
      });
      const titel = ueberschrift(1, { text: 'Personen' });
      const hinweisAbsatz = hinweis ? el('p', { id: 'personen-hinweis', class: 'hinweis', text: hinweis }) : null;
      const bereich = el('div', { class: 'personen' }, [
        titel,
        hinweisAbsatz,
        liste,
        el('div', { class: 'hinzufuegen' }, [knopf, meldung])
      ]);
      // Fehler zur Gruppengröße steht hinter Überschrift bzw. Hinweis (personen-fehler)
      teile.personenKopfEnde = hinweisAbsatz || titel;
      teile.personenListe = liste;
      teile.hinzufuegen = knopf.parentElement;
      teile.meldung = meldung;
      teile.personenHinweis = Boolean(hinweis);
      zeichnePersonen(liste);
      return bereich;
    }

    function zeichnePersonen(liste) {
      (liste || teile.personenListe).replaceChildren.apply(
        liste || teile.personenListe,
        zustand.angaben.personen.map(person)
      );
    }

    /** fieldset „Person n“ mit Name, Matrikelnummer, Schwerpunkt und Entfernen-Knopf */
    function person(daten, index) {
      const nr = index + 1;
      const schwerpunktId = feldId('person.schwerpunkt', index);
      const auswahl = el('select', {
        id: schwerpunktId,
        name: schwerpunktId,
        'data-feld': 'person.schwerpunkt',
        'data-person': index
      }, [el('option', { value: '', text: 'Bitte wählen' })]);
      zustand.regelsatz.schwerpunkte.forEach(function (s) {
        auswahl.append(el('option', {
          value: s.nr,
          selected: daten.schwerpunkt === s.nr,
          text: s.nr + ': ' + s.titel
        }));
      });

      return el('fieldset', {
        class: 'person',
        'aria-describedby': teile.personenHinweis ? 'personen-hinweis' : null
      }, [
        el('legend', { text: 'Person ' + nr }),
        textfeld({
          feld: 'person.name',
          id: feldId('person.name', index),
          wert: daten.name,
          personIndex: index,
          attribute: { autocomplete: 'name' }
        }),
        textfeld({
          feld: 'person.matrikelnummer',
          id: feldId('person.matrikelnummer', index),
          wert: daten.matrikelnummer,
          personIndex: index,
          // immer Zifferntastatur (B17), auch wenn die Format-Regel aus ist
          attribute: { inputmode: 'numeric' }
        }),
        el('div', { class: 'feld' }, [
          el('label', {
            for: schwerpunktId,
            'data-beschriftung': 'person.schwerpunkt',
            'data-text': beschriftung('person.schwerpunkt')
          }),
          auswahl
        ]),
        el('button', {
          type: 'button',
          class: 'person-entfernen',
          'data-aktion': 'person-entfernen',
          'data-person': index,
          text: 'Person ' + nr + ' entfernen'
        })
      ]);
    }

    /**
     * Passt alles an, was von Arbeitsform und Personenzahl abhängt, ohne
     * Felder neu zu erzeugen (Fokus und Eingaben bleiben unberührt).
     */
    function aktualisiereZustand() {
      const wurzel = inhalt;
      const gruppe = istGruppe();
      teile.benotung.hidden = !gruppe;
      teile.hinzufuegen.hidden = !gruppe;

      const mehrAlsNoetig = zustand.angaben.personen.length > mindestanzahl();
      wurzel.querySelectorAll('.person-entfernen').forEach(function (knopf) {
        knopf.hidden = !mehrAlsNoetig;
      });

      // „(optional)“ und required hängen an den Pflichtangaben (ggf. nur bei Gruppenarbeit)
      wurzel.querySelectorAll('[data-beschriftung]').forEach(function (element) {
        const feld = element.getAttribute('data-beschriftung');
        element.textContent = element.getAttribute('data-text') + (istPflicht(feld) ? '' : ' (optional)');
      });
      wurzel.querySelectorAll('[data-feld]').forEach(function (eingabe) {
        eingabe.required = istPflicht(eingabe.getAttribute('data-feld'));
      });

      // Meldung „Höchstens … möglich.“ nur, solange sie noch zutrifft
      const max = hoechstanzahl();
      if (!gruppe || max === null || zustand.angaben.personen.length < max) {
        teile.meldung.textContent = '';
      }
    }

    /** Neuaufbau (andere Regeln) mit Fokus und Cursor an derselben Stelle */
    function neuAufbauenMitFokus() {
      const aktiv = document.activeElement;
      const id = aktiv && inhalt.contains(aktiv) ? aktiv.id : '';
      let auswahl = null;
      if (id && typeof aktiv.selectionStart === 'number') {
        auswahl = [aktiv.selectionStart, aktiv.selectionEnd];
      }
      aufbauen();
      const neu = id ? document.getElementById(id) : null;
      if (neu) {
        neu.focus();
        if (auswahl && typeof neu.setSelectionRange === 'function') {
          neu.setSelectionRange(auswahl[0], auswahl[1]);
        }
      }
    }

    /* ---------------- Verhalten ---------------- */

    function pruefen() {
      // Angaben geändert, seit das Exposé erzeugt wurde: nicht mehr drucken, Meldung passt nicht mehr
      if (teile.druck && teile.druckStand !== JSON.stringify(zustand.angaben)) {
        teile.druck.remove();
        teile.druck = null;
        teile.absendenMeldung.textContent = '';
      }
      zustand.ergebnis = global.pruefeExpose(zustand.regelsatz, zustand.angaben, {
        heute: new Date(),
        abgesendet: zustand.abgesendet
      });
      zeigeErgebnis(zustand.ergebnis);
    }

    /**
     * Zeigt das Ergebnis an: Prüfübersicht und Fortschritt immer, Fehler am
     * Feld und Fehlerübersicht erst nach dem Absenden. Wird nach jeder Eingabe
     * und nach jedem Neuaufbau aufgerufen und arbeitet deshalb vollständig
     * (nicht nur Änderungen), fasst aber nur an, was sich wirklich ändert.
     */
    function zeigeErgebnis(ergebnis) {
      zeigePruefliste(ergebnis);
      zeigeFortschritt(ergebnis.zusammenfassung);
      const fehler = zustand.abgesendet ? sammleFehler(ergebnis) : [];
      zeigeFeldfehler(fehler);
      zeigeUebersicht(fehler, zustand.abgesendet && !ergebnis.kannErzeugen);
      aktualisiereTitel();
      if (!ergebnis.kannErzeugen) {
        teile.absendenMeldung.textContent = '';
      }
    }

    /* ---------------- Prüfübersicht und Fortschritt ---------------- */

    function zeigePruefliste(ergebnis) {
      teile.pruefliste.replaceChildren.apply(teile.pruefliste, ergebnis.ergebnisse.map(pruefpunkt));
    }

    /**
     * Ein Eintrag: Symbol (nur Deko, aria-hidden), Statuswort, Bezeichnung,
     * bei nicht erfüllten Regeln Soll und Ist. Bei „Hinweis“ zusätzlich die
     * Meldung, weil Hinweise nie als Fehler am Feld erscheinen.
     * Unsichtbare Satzzeichen sorgen für Pausen beim Vorlesen.
     */
    function pruefpunkt(e) {
      const anzeige = STATUS_ANZEIGE[e.status];
      const text = el('span', { class: 'pruefpunkt-text' }, [
        el('span', { class: 'pruefpunkt-bezeichnung', text: e.bezeichnung })
      ]);
      const details = [];
      if (e.status === 'entfällt') {
        details.push(e.ist);
      } else if (e.status !== 'erfüllt') {
        details.push('Soll: ' + e.soll + '.', 'Ist: ' + e.ist + '.');
        if (e.status === 'hinweis') {
          details.push(e.meldung);
        }
      }
      if (details.length > 0) {
        text.append(
          el('span', { class: 'visuell-versteckt', text: '. ' }),
          el('span', { class: 'pruefpunkt-details', text: details.join(' ') })
        );
      }
      return el('li', { class: 'pruefpunkt pruefpunkt--' + anzeige.klasse }, [
        el('span', { class: 'pruefpunkt-symbol', 'aria-hidden': 'true', text: anzeige.symbol }),
        el('span', { class: 'pruefpunkt-status' }, [
          anzeige.wort,
          el('span', { class: 'visuell-versteckt', text: ':' })
        ]),
        text
      ]);
    }

    /** Balken: Anteil erfüllt von relevant; Text daneben benennt das SVG. */
    function zeigeFortschritt(zusammenfassung) {
      const z = zusammenfassung;
      const anteil = z.relevant > 0 ? z.erfuellt / z.relevant : 0;
      teile.fuellung.setAttribute('width', Math.round(anteil * 1000) / 10 + '%');
      let text = z.relevant > 0
        ? z.erfuellt + ' von ' + anzahlText(z.relevant, 'Regel', 'Regeln') + ' erfüllt'
        : 'Keine Regeln zu prüfen';
      if (z.hinweise > 0) {
        text += ', ' + anzahlText(z.hinweise, 'Hinweis', 'Hinweise');
      }
      teile.fortschrittText.textContent = text;
    }

    /* ---------------- Fehler am Feld ---------------- */

    function finde(id) {
      return inhalt.querySelector('[id="' + id + '"]');
    }

    function regelMitId(id) {
      return zustand.aktiveRegeln.filter(function (r) { return r.id === id; })[0];
    }

    /**
     * Wohin gehört die Meldung zu einem Feld aus ergebnis.felder?
     * Liefert { fehlerId, bezug, einleitung, linkId, anker, beschrieben, ungueltig, setze }
     * oder null, wenn das Feld gerade nicht sichtbar ist.
     *  - Textfeld/Auswahlliste: Absatz <id>-fehler direkt vor dem Feld
     *  - Radiobutton: Absatz <gruppe>-fehler direkt nach der legend; aria-invalid
     *    und aria-describedby an der Radiogruppe (fieldset)
     */
    function fehlerZiel(id) {
      const feld = finde(id);
      if (!feld || !teile.formular.contains(feld) || feld.closest('[hidden]')) {
        return null;
      }
      if (feld.type === 'radio') {
        const gruppe = feld.closest('fieldset');
        const legende = gruppe.querySelector('legend');
        return {
          fehlerId: gruppe.getAttribute('data-gruppe') + '-fehler',
          bezug: legende.getAttribute('data-text'),
          einleitung: 'im Feld',
          linkId: id,
          anker: gruppe,
          beschrieben: [gruppe],
          ungueltig: [gruppe],
          setze: function (absatz) { legende.after(absatz); }
        };
      }
      let bezug = feld.labels && feld.labels[0] ? feld.labels[0].getAttribute('data-text') : id;
      if (feld.hasAttribute('data-person')) {
        bezug = bezug + ' von Person ' + (Number(feld.getAttribute('data-person')) + 1);
      }
      return {
        fehlerId: id + '-fehler',
        bezug: bezug,
        einleitung: 'im Feld',
        linkId: id,
        anker: feld,
        beschrieben: [feld],
        ungueltig: [feld],
        setze: function (absatz) { feld.before(absatz); }
      };
    }

    /**
     * Zu viele Personen: Die Meldung steht einmal beim Personenbereich, nicht an
     * einzelnen Feldern (kein Feld ist falsch ausgefüllt). Die fieldsets der
     * überzähligen Personen verweisen per aria-describedby darauf, der Link der
     * Fehlerübersicht führt zum Namen der ersten überzähligen Person.
     */
    function personenZiel(felder) {
      const fieldsets = felder.map(finde).filter(Boolean).map(function (feld) {
        return feld.closest('fieldset.person');
      });
      if (fieldsets.length === 0) {
        return null;
      }
      return {
        fehlerId: 'personen-fehler',
        bezug: 'Personen',
        einleitung: 'bei den',
        linkId: felder[0],
        anker: teile.personenKopfEnde,
        beschrieben: fieldsets,
        ungueltig: [],
        setze: function (absatz) { teile.personenKopfEnde.after(absatz); }
      };
    }

    /**
     * Alle Fehler (nur Status „verletzt“; Hinweise blockieren nicht und sind
     * keine Fehler). Mehrere Regeln am selben Feld ergeben einen Eintrag.
     * Text = „<Feld>: <Meldung>“, am Feld steht „Fehler im Feld “ (bei der
     * Gruppengröße „Fehler bei den “) davor; in der Fehlerübersicht steht
     * genau dieser Text als Link (B11), z. B. „Name von Person 2: …“.
     * Reihenfolge wie im Formular; Regeln ohne sichtbares Feld stehen am Ende
     * ohne Link (z. B. Pflicht auf einem gerade versteckten Feld).
     */
    function sammleFehler(ergebnis) {
      const proZiel = new Map();
      const ohneFeld = [];
      ergebnis.ergebnisse.forEach(function (e) {
        if (e.status !== 'verletzt') {
          return;
        }
        const regel = regelMitId(e.regelId);
        let ziele;
        if (regel && regel.typ === 'hoechstanzahl' && e.felder.some(function (id) { return /^person-\d+-name$/.test(id); })) {
          ziele = [personenZiel(e.felder)];
        } else {
          ziele = e.felder.map(fehlerZiel);
        }
        ziele = ziele.filter(Boolean);
        if (ziele.length === 0) {
          ohneFeld.push({ fehlerId: null, linkId: null, anker: null, text: e.bezeichnung + ': ' + e.meldung });
          return;
        }
        ziele.forEach(function (ziel) {
          if (!proZiel.has(ziel.fehlerId)) {
            ziel.meldungen = [];
            proZiel.set(ziel.fehlerId, ziel);
          }
          const vorhanden = proZiel.get(ziel.fehlerId);
          if (!vorhanden.meldungen.includes(e.meldung)) {
            vorhanden.meldungen.push(e.meldung);
          }
        });
      });

      const liste = Array.from(proZiel.values());
      liste.forEach(function (f) {
        f.text = f.bezug + ': ' + f.meldungen.join(' ');
      });
      liste.sort(function (a, b) {
        return a.anker.compareDocumentPosition(b.anker) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
      });
      return liste.concat(ohneFeld);
    }

    /**
     * Setzt Fehlertexte, aria-invalid und aria-describedby passend zur Liste.
     * Was nicht mehr zutrifft, verschwindet; Unverändertes bleibt unangetastet.
     */
    function zeigeFeldfehler(fehler) {
      const formular = teile.formular;
      const soll = new Map();
      fehler.forEach(function (f) {
        if (f.fehlerId) {
          soll.set(f.fehlerId, f);
        }
      });

      formular.querySelectorAll('p.fehlertext').forEach(function (absatz) {
        if (!soll.has(absatz.id)) {
          absatz.remove();
        }
      });

      const ungueltig = new Set();
      const beschrieben = new Map();
      soll.forEach(function (f, id) {
        let absatz = finde(id);
        if (!absatz) {
          absatz = el('p', { id: id, class: 'fehlertext' });
          f.setze(absatz);
        }
        fuelleFehlertext(absatz, f.text, f.einleitung);
        f.ungueltig.forEach(function (element) { ungueltig.add(element); });
        f.beschrieben.forEach(function (element) {
          if (!beschrieben.has(element)) {
            beschrieben.set(element, []);
          }
          beschrieben.get(element).push(id);
        });
      });

      formular.querySelectorAll('[aria-invalid]').forEach(function (element) {
        if (!ungueltig.has(element)) {
          element.removeAttribute('aria-invalid');
        }
      });
      ungueltig.forEach(function (element) {
        if (element.getAttribute('aria-invalid') !== 'true') {
          element.setAttribute('aria-invalid', 'true');
        }
      });

      formular.querySelectorAll('[aria-describedby]').forEach(function (element) {
        setzeFehlerVerweise(element, beschrieben.get(element) || []);
      });
      beschrieben.forEach(function (ids, element) {
        setzeFehlerVerweise(element, ids);
      });
    }

    /* ---------------- Fehlerübersicht, Seitentitel, Absenden ---------------- */

    function zeigeUebersicht(fehler, sichtbar) {
      if (!sichtbar) {
        teile.uebersicht.remove();
        return;
      }
      if (!teile.uebersicht.isConnected) {
        teile.formular.before(teile.uebersicht);
      }
      // gezählt werden Stellen (Links), nicht Regeln: gleicher Schwerpunkt = 2 Stellen
      teile.uebersichtTitel.textContent = 'Es gibt ' + anzahlText(fehler.length, 'Fehlerstelle', 'Fehlerstellen');
      teile.uebersichtListe.replaceChildren.apply(teile.uebersichtListe, fehler.map(function (f) {
        return el('li', {}, [
          f.linkId ? el('a', { href: '#' + f.linkId, 'data-ziel': f.linkId, text: f.text }) : f.text
        ]);
      }));
    }

    /**
     * Seitentitel nur im Modus studierende (dort gehört die Seite dem Formular).
     * In der Vorschau bleibt der Titel der Editor-Seite stehen, wie schon die
     * Überschriften dort (Entscheidung aus Teil 1).
     */
    function aktualisiereTitel() {
      if (modus !== 'studierende') {
        return;
      }
      const titel = (teile.uebersicht.isConnected ? 'Fehler: ' : '') + 'Exposé erstellen – ' + zustand.regelsatz.titel;
      if (document.title !== titel) {
        document.title = titel;
      }
    }

    /**
     * „Exposé erzeugen“: ab jetzt Fehler am Feld. Fehlt etwas, erscheint die
     * Fehlerübersicht und bekommt den Fokus (B11). Hinweise blockieren nicht.
     * Passt alles: Druckansicht erzeugen, Meldung zeigen und ansagen, dann den
     * Druckdialog des Browsers öffnen. Der Fokus bleibt auf dem Knopf.
     */
    function beiAbsenden(ereignis) {
      ereignis.preventDefault();
      zustand.abgesendet = true;
      pruefen();
      if (!zustand.ergebnis.kannErzeugen) {
        teile.uebersichtTitel.focus();
        return;
      }
      if (teile.druck) {
        teile.druck.remove();
      }
      teile.druck = druckansicht();
      teile.druckStand = JSON.stringify(zustand.angaben);
      inhalt.append(teile.druck);

      const hinweise = zustand.ergebnis.zusammenfassung.hinweise;
      let text = 'Alle verbindlichen Vorgaben sind erfüllt.';
      if (hinweise > 0) {
        text += hinweise === 1
          ? ' Bitte beachten Sie den Hinweis in der Prüfung.'
          : ' Bitte beachten Sie die ' + hinweise + ' Hinweise in der Prüfung.';
      }
      text += ' Wählen Sie im Druckdialog „Als PDF speichern“. Hat er sich nicht geöffnet, klicken Sie erneut ' +
        'auf „Exposé erzeugen“.';
      teile.absendenMeldung.textContent = text;
      ansagen(text);
      drucken();
    }

    /**
     * Öffnet den Druckdialog. Im Modus studierende schlägt der Seitentitel den
     * Namen der PDF-Datei vor; er gilt nur während des Druckens (afterprint,
     * spätestens die nächste Prüfung setzt ihn zurück).
     */
    function drucken() {
      if (typeof global.print !== 'function') {
        return;
      }
      if (modus === 'studierende') {
        document.title = pdfTitel();
        global.addEventListener('afterprint', aktualisiereTitel, { once: true });
      }
      global.print();
    }

    /** „Exposé – <Projekttitel>“, ohne Projekttitel mit den Namen */
    function pdfTitel() {
      const a = zustand.angaben;
      const namen = a.personen.map(function (p) { return p.name.trim(); }).filter(Boolean);
      return 'Exposé – ' + (a.projekttitel.trim() || namen.join(', ') || zustand.regelsatz.titel);
    }

    /* ---------------- Druckansicht ---------------- */

    /**
     * Das Exposé für den Druck, nur aus den Angaben, in einheitlichem Layout
     * (druck.css): Kopf mit Regelsatz und Projekttitel (falls vorhanden),
     * Eckdaten (Arbeitsform, bei Gruppen die Benotung, Datum), Tabelle der
     * Personen (Name, Matrikelnummer, Theorieschwerpunkt), dann Problem, Zweck
     * und die Zusatzfelder. Zeilenumbrüche bleiben erhalten (druckText).
     * Überschriften folgen der Ebene des Formulars (studierende h2/h3).
     */
    function druckansicht() {
      const a = zustand.angaben;
      const rs = zustand.regelsatz;
      const titel = a.projekttitel.trim();

      const artikel = el('article', {
        class: 'druckansicht',
        'aria-labelledby': 'druck-titel'
      }, [
        el('header', { class: 'druck-kopf' }, [
          el('p', { class: 'druck-rubrik', text: titel ? 'Exposé · ' + rs.titel : rs.titel }),
          ueberschrift(1, { id: 'druck-titel', class: 'druck-titel', text: titel || 'Exposé' })
        ]),
        druckEckdaten(),
        druckPersonen()
      ]);

      const abschnitte = [
        druckAbschnitt(beschriftung('problem'), a.problem),
        druckAbschnitt(beschriftung('zweck'), a.zweck)
      ];
      zusatzfelder().forEach(function (z) {
        abschnitte.push(druckAbschnitt(z.label, a.zusatzfelder[z.id] || ''));
      });
      abschnitte.filter(Boolean).forEach(function (abschnitt) { artikel.append(abschnitt); });
      return artikel;
    }

    /** Beschreibungsliste in einer Zeile: Arbeitsform, Benotung (nur Gruppe), Erstellt am */
    function druckEckdaten() {
      const a = zustand.angaben;
      const eintraege = [];
      const ARBEITSFORMEN = { einzel: 'Einzelarbeit', gruppe: 'Gruppenarbeit' };
      const NOTENFORMEN = { gruppennote: 'Gruppennote', einzelnoten: 'Einzelnoten' };
      if (ARBEITSFORMEN[a.arbeitsform]) {
        eintraege.push([beschriftung('arbeitsform'), ARBEITSFORMEN[a.arbeitsform]]);
      }
      // Benotung nur bei Gruppenarbeit (bei Einzelarbeit kann sie noch in den Angaben stehen)
      if (istGruppe() && NOTENFORMEN[a.notenform]) {
        eintraege.push([beschriftung('notenform'), NOTENFORMEN[a.notenform]]);
      }
      const heute = new Date();
      const zeit = el('time', {
        datetime: isoDatum(heute),
        text: zweistellig(heute.getDate()) + '.' + zweistellig(heute.getMonth() + 1) + '.' + heute.getFullYear()
      });
      eintraege.push(['Erstellt am', zeit]);

      return el('dl', { class: 'druck-eckdaten' }, eintraege.map(function (e) {
        return el('div', {}, [el('dt', { text: e[0] }), el('dd', {}, [e[1]])]);
      }));
    }

    /** Tabelle mit einer Zeile je Person; Spaltenköpfe mit scope="col" */
    function druckPersonen() {
      const personen = zustand.angaben.personen;
      const kopf = el('tr', {}, ['person.name', 'person.matrikelnummer', 'person.schwerpunkt'].map(function (feld) {
        return el('th', { scope: 'col', text: beschriftung(feld) });
      }));
      const zeilen = personen.map(function (p) {
        const schwerpunkt = zustand.regelsatz.schwerpunkte.filter(function (s) { return s.nr === p.schwerpunkt; })[0];
        return el('tr', {}, [
          el('td', { text: p.name.trim() || 'keine Angabe' }),
          el('td', { text: p.matrikelnummer.trim() || 'keine Angabe' }),
          el('td', { text: schwerpunkt ? schwerpunkt.nr + ': ' + schwerpunkt.titel : 'keine Angabe' })
        ]);
      });
      return el('table', { class: 'druck-personen' }, [
        el('caption', { text: personen.length === 1 ? 'Person' : 'Personen' }),
        el('thead', {}, [kopf]),
        el('tbody', {}, zeilen)
      ]);
    }

    /** Abschnitt mit Überschrift und Text; leere Texte (optionale Felder) fallen weg */
    function druckAbschnitt(titel, text) {
      const absaetze = druckText(text);
      if (absaetze.length === 0) {
        return null;
      }
      return el('section', { class: 'druck-abschnitt' }, [ueberschrift(2, { text: titel })].concat(absaetze));
    }

    /**
     * Text → Absätze: Leerzeilen trennen Absätze (eigenes p), einfache
     * Zeilenumbrüche bleiben im Absatz stehen (white-space: pre-line in druck.css).
     */
    function druckText(text) {
      return String(text).trim().split(/\n[ \t]*\n\s*/).filter(function (absatz) {
        return absatz.trim() !== '';
      }).map(function (absatz) {
        return el('p', { class: 'druck-text', text: absatz.replace(/[ \t]+$/gm, '') });
      });
    }

    /**
     * Link aus der Fehlerübersicht: Beschriftung sichtbar machen und den Fokus
     * direkt ins Feld setzen (ein Sprung zum Anker allein fokussiert nicht).
     */
    function springeZuFeld(id) {
      const feld = finde(id);
      if (!feld) {
        return;
      }
      let beschriftungElement = feld.labels && feld.labels[0];
      const gruppe = feld.type === 'radio' ? feld.closest('fieldset') : feld.closest('fieldset.person');
      if (gruppe) {
        beschriftungElement = gruppe.querySelector('legend');
      }
      (beschriftungElement || feld).scrollIntoView({ block: 'start' });
      feld.focus({ preventScroll: true });
    }

    /** Texteingaben: Angaben, Zähler und Prüfung sofort aktualisieren */
    function beiEingabe(ereignis) {
      const ziel = ereignis.target;
      if (!ziel.matches('input[type="text"], textarea')) {
        return;
      }
      const feld = ziel.getAttribute('data-feld');
      if (!feld) {
        return;
      }
      speichereWert(feld, ziel);
      const max = zeichengrenze(feld);
      if (max !== null) {
        zeigeZaehler(document.getElementById(ziel.id + '-zaehler'), ziel.value.length, max);
        planeZaehlerAnsage(ziel, feld, max);
      }
      pruefen();
    }

    /** Radiobuttons, Auswahllisten und die Dateiauswahl „Entwurf laden“ */
    function beiAuswahl(ereignis) {
      const ziel = ereignis.target;
      if (ziel === teile.entwurfDatei) {
        entwurfLaden(ziel);
        return;
      }
      if (!ziel.matches('input[type="radio"], select')) {
        return;
      }
      const feld = ziel.getAttribute('data-feld');
      speichereWert(feld, ziel);
      if (feld === 'arbeitsform') {
        arbeitsformGeaendert();
      }
      pruefen();
    }

    function speichereWert(feld, eingabe) {
      const angaben = zustand.angaben;
      if (feld.startsWith('person.')) {
        const person = angaben.personen[Number(eingabe.getAttribute('data-person'))];
        const schluessel = feld.slice('person.'.length);
        person[schluessel] = schluessel === 'schwerpunkt'
          ? (eingabe.value === '' ? null : Number(eingabe.value))
          : eingabe.value;
      } else if (feld.startsWith('zusatz.')) {
        angaben.zusatzfelder[feld.slice('zusatz.'.length)] = eingabe.value;
      } else {
        angaben[feld] = eingabe.value;
      }
    }

    /**
     * Bei Gruppenarbeit mindestens 2 Personen (Person 2 kommt automatisch dazu).
     * Zurück auf Einzelarbeit: nichts wird gelöscht, weder Personen noch Benotung.
     */
    function arbeitsformGeaendert() {
      if (istGruppe() && zustand.angaben.personen.length < 2) {
        while (zustand.angaben.personen.length < 2) {
          zustand.angaben.personen.push(leerePerson());
        }
        zeichnePersonen();
        ansagen('Person ' + zustand.angaben.personen.length + ' hinzugefügt.');
      }
      aktualisiereZustand();
    }

    function beiKlick(ereignis) {
      const link = ereignis.target.closest('a[data-ziel]');
      if (link && inhalt.contains(link)) {
        ereignis.preventDefault();
        springeZuFeld(link.getAttribute('data-ziel'));
        return;
      }
      const knopf = ereignis.target.closest('button[data-aktion]');
      if (!knopf || !wurzelElement.contains(knopf)) {
        return;
      }
      const aktion = knopf.getAttribute('data-aktion');
      if (aktion === 'person-hinzufuegen') {
        personHinzufuegen();
      } else if (aktion === 'person-entfernen') {
        personEntfernen(Number(knopf.getAttribute('data-person')));
      } else if (aktion === 'entwurf-speichern') {
        entwurfSpeichern();
      }
    }

    function personHinzufuegen() {
      const personen = zustand.angaben.personen;
      const max = hoechstanzahl();
      if (max !== null && personen.length >= max) {
        // Knopf bleibt aktiv (B13) und erklärt, warum nichts passiert
        const text = 'Höchstens ' + max + ' Personen möglich.';
        teile.meldung.textContent = text;
        ansagen(text);
        return;
      }
      personen.push(leerePerson());
      zeichnePersonen();
      aktualisiereZustand();
      document.getElementById(feldId('person.name', personen.length - 1)).focus();
      ansagen('Person ' + personen.length + ' hinzugefügt.');
      pruefen();
    }

    /**
     * Entfernt die Person; die übrigen werden neu durchnummeriert (Neuaufbau aus
     * den Angaben). Fokus auf „Person hinzufügen“; ist der Knopf versteckt
     * (Einzelarbeit), auf das Namensfeld der Person, die jetzt an derselben
     * Stelle steht, bzw. der neuen letzten Person (B18).
     */
    function personEntfernen(index) {
      const personen = zustand.angaben.personen;
      if (!(index >= 0 && index < personen.length) || personen.length <= 1) {
        return;
      }
      personen.splice(index, 1);
      zeichnePersonen();
      aktualisiereZustand();
      if (!teile.hinzufuegen.hidden) {
        document.getElementById('person-hinzufuegen').focus();
      } else {
        document.getElementById(feldId('person.name', Math.min(index, personen.length - 1))).focus();
      }
      ansagen('Person ' + (index + 1) + ' entfernt.');
      pruefen();
    }

    /** Zählerstand für den Screenreader erst nach einer Tipp-Pause ansagen */
    function planeZaehlerAnsage(eingabe, feld, max) {
      clearTimeout(ansageTimer.get(eingabe.id));
      ansageTimer.set(eingabe.id, setTimeout(function () {
        ansageTimer.delete(eingabe.id);
        let name = eingabe.labels && eingabe.labels[0]
          ? eingabe.labels[0].getAttribute('data-text')
          : beschriftung(feld);
        if (feld.startsWith('person.')) {
          name = 'Person ' + (Number(eingabe.getAttribute('data-person')) + 1) + ', ' + name;
        }
        ansagen(name + ': ' + zaehlerText(eingabe.value.length, max));
      }, ANSAGE_PAUSE_MS));
    }

    /** Wer das Feld verlässt, bekommt keine verspätete Ansage mehr in das nächste Feld. */
    function beiFokusVerlust(ereignis) {
      const id = ereignis.target.id;
      if (id && ansageTimer.has(id)) {
        clearTimeout(ansageTimer.get(id));
        ansageTimer.delete(id);
      }
    }
  }

  global.starteFormular = starteFormular;
})(globalThis);
