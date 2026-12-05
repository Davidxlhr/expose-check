/*
 * formular.js – Exposé-Formular: Felder aus dem Regelsatz aufbauen, Personen
 * hinzufügen und entfernen, jede Eingabe an pruefung.js geben.
 * Wird in der App (Vorschau) UND in der Datei für die Studierenden verwendet,
 * darf deshalb kein fetch enthalten (Regel B20). Braucht pruefung.js (vorher laden).
 *
 * Klassisches Skript (kein Modul). Nach außen sichtbar ist nur:
 *   starteFormular(wurzelElement, regelsatz, { modus, musterPdfUrl })
 *     modus: "vorschau" (im Regel-Editor, unter einer h2) oder "studierende" (ganze Seite)
 *     musterPdfUrl: kommt in einer späteren Stufe, wird noch nicht verwendet
 *   Rückgabe: { aktualisiereRegelsatz(regelsatz), gibAngaben(), gibErgebnis() }
 *
 * Grundsatz: Die Angaben liegen in einem Objekt (Form wie in pruefung.js).
 * Das HTML wird daraus erzeugt. Darum gehen beim Neuaufbau (andere Regeln,
 * Person entfernt) keine Eingaben verloren, und es wird nie etwas gelöscht,
 * das jemand eingetippt hat, außer beim ausdrücklichen „Person entfernen“.
 */
(function (global) {
  'use strict';

  const MODI = ['vorschau', 'studierende'];
  const ANSAGE_PAUSE_MS = 1000; // Zählerstand erst nach 1 s Tipp-Pause vorlesen
  const STATUS_ID = 'statusmeldung';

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
    // Vorschau steht im Editor unter der h2 „Vorschau …“, die Studierenden-Seite beginnt mit h1
    const ebene = modus === 'vorschau' ? 3 : 1;

    const zustand = {
      regelsatz: null,
      aktiveRegeln: [],
      angaben: global.leereAngaben(),
      abgesendet: false,
      ergebnis: null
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
    wurzelElement.addEventListener('submit', function (ereignis) {
      ereignis.preventDefault(); // Absenden folgt im zweiten Teil der Stufe 2
    });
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
      if (modus === 'studierende') {
        document.title = 'Exposé erstellen – ' + rs.titel;
      }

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
      formular.append(el('div', { class: 'absenden' }, [
        el('button', { type: 'submit', class: 'knopf-haupt', text: 'Exposé erzeugen' })
      ]));

      teile.benotung = formular.querySelector('[data-gruppe="notenform"]');
      inhalt.replaceChildren(kopf, formular);
      aktualisiereZustand();
    }

    /** Zusatzfelder erscheinen nur, wenn es eine aktive Pflichtangabe auf sie gibt. */
    function zusatzfelder() {
      return zustand.regelsatz.zusatzfelder.filter(function (z) {
        return regeln('pflichtangabe', 'zusatz.' + z.id).length > 0;
      });
    }

    /** Radiogruppe als fieldset mit legend; IDs <feld>-<wert> */
    function auswahlGruppe(feld, optionenListe) {
      const legende = el('legend', { 'data-beschriftung': feld, 'data-text': beschriftung(feld) });
      const gruppe = el('fieldset', { class: 'auswahlgruppe', 'data-gruppe': feld }, [legende]);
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
      const bereich = el('div', { class: 'personen' }, [
        ueberschrift(1, { text: 'Personen' }),
        hinweis ? el('p', { id: 'personen-hinweis', class: 'hinweis', text: hinweis }) : null,
        liste,
        el('div', { class: 'hinzufuegen' }, [knopf, meldung])
      ]);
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
      zustand.ergebnis = global.pruefeExpose(zustand.regelsatz, zustand.angaben, {
        heute: new Date(),
        abgesendet: zustand.abgesendet
      });
      zeigeErgebnis(zustand.ergebnis);
    }

    /** Anzeige von Fehlern, Prüfübersicht und Fortschritt: zweiter Teil der Stufe 2 */
    function zeigeErgebnis() {}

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

    /** Radiobuttons und Auswahllisten */
    function beiAuswahl(ereignis) {
      const ziel = ereignis.target;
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
      const knopf = ereignis.target.closest('button[data-aktion]');
      if (!knopf || !wurzelElement.contains(knopf)) {
        return;
      }
      if (knopf.getAttribute('data-aktion') === 'person-hinzufuegen') {
        personHinzufuegen();
      } else if (knopf.getAttribute('data-aktion') === 'person-entfernen') {
        personEntfernen(Number(knopf.getAttribute('data-person')));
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
