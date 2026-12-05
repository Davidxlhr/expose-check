/*
 * export.js – baut aus dem Regelsatz des Editors eine einzige, eigenständige
 * HTML-Datei für die Studierenden und bietet sie zum Herunterladen an.
 * Nur App, steht selbst nicht in der Datei für die Studierenden.
 *
 * In der Datei steckt alles, was das Formular braucht, damit sie per
 * Doppelklick und ganz ohne Netzwerk läuft (file://):
 *   - css/formular.css als <style>, css/druck.css als <style media="print">
 *   - js/pruefung.js und js/formular.js als <script> (klassische Skripte, darum
 *     lassen sie sich einfach einbetten; Module bräuchten import und laden
 *     unter file:// nicht)
 *   - der Regelsatz als JSON-Datenblock <script type="application/json">
 *   - ein kleines Startskript (startDerStudierendenDatei unten), das den
 *     Regelsatz prüft und das Formular im Modus "studierende" startet
 *   - das Muster-Exposé (assets/muster-expose.pdf) als Base64-Datenblock; das
 *     Startskript macht daraus eine Blob-Adresse für das Formular
 * Von außen wird nichts geladen, in der Datei gibt es kein fetch (B20).
 *
 * Die Quelltexte holt export.js beim Klick per fetch vom Server der App,
 * genau die Dateien, die auch die App benutzt (kein Build, keine Kopie, die
 * veralten kann). Das geht nur über HTTP (GitHub Pages, lokaler Server), wie
 * schon das Laden von data/regeln.json. Unter file:// kommt eine verständliche
 * Meldung.
 *
 * Klassisches Skript (kein Modul). Nach außen sichtbar ist nur:
 *   erstelleStudierendenDatei(regelsatz) → Promise mit { name }
 *     holt die Quelltexte, baut die Datei und startet den Download. Bei einem
 *     Fehler ein Error mit verständlichem deutschem Text (message).
 *   baueStudierendenDatei(regelsatz, quellen, { musterPdf }) → HTML-Text
 *     ohne fetch und ohne Download (auch für Tests).
 *     quellen: { formularCss, druckCss, pruefungJs, formularJs } als Text
 *     musterPdf (optional): { base64, dateiname }; ohne gibt es kein Muster
 */
(function (global) {
  'use strict';

  /* Was in die Datei eingebettet wird, Pfade relativ zur index.html */
  const QUELLEN = [
    { schluessel: 'formularCss', pfad: 'css/formular.css' },
    { schluessel: 'druckCss', pfad: 'css/druck.css' },
    { schluessel: 'pruefungJs', pfad: 'js/pruefung.js' },
    { schluessel: 'formularJs', pfad: 'js/formular.js' }
  ];

  /* Muster-Exposé (Stufe 6): wird binär geholt und als Base64 eingebettet */
  const MUSTER_PDF = { pfad: 'assets/muster-expose.pdf', dateiname: 'muster-expose.pdf' };

  const WURZEL_ID = 'formular-wurzel';
  const REGELSATZ_ID = 'regelsatz-daten';
  const MUSTER_PDF_ID = 'muster-pdf-daten';

  /* ------------------------------------------------------------------ */
  /* Hilfsfunktionen                                                     */
  /* ------------------------------------------------------------------ */

  function zweistellig(zahl) {
    return String(zahl).padStart(2, '0');
  }

  /** Date → "2026-12-05" (Ortszeit, für den Dateinamen) */
  function isoDatum(datum) {
    return datum.getFullYear() + '-' + zweistellig(datum.getMonth() + 1) + '-' + zweistellig(datum.getDate());
  }

  /** Date → "05.12.2026" */
  function datumDeutsch(datum) {
    return zweistellig(datum.getDate()) + '.' + zweistellig(datum.getMonth() + 1) + '.' + datum.getFullYear();
  }

  /** „Web Technologie – WS 2026“ → „web-technologie-ws-2026“ (wie im Editor) */
  function kennung(text) {
    return text.toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/, '');
  }

  /** Text für HTML-Inhalt und Attribute */
  function html(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /*
   * Eingebetteter Code darf das umgebende Element nicht vorzeitig beenden.
   * „</script“ wird zu „<\/script“ und „<!--“ zu „<\x21--“: In Zeichenketten,
   * Template-Strings und regulären Ausdrücken bedeutet das dasselbe, in
   * Kommentaren ist es egal.
   */
  function sichererCode(text) {
    return text.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\x21--');
  }

  /* In CSS ist „\/“ dasselbe wie „/“. */
  function sichereresCss(text) {
    return text.replace(/<\/(style)/gi, '<\\/$1');
  }

  /* In JSON kommt „<“ nur in Zeichenketten vor; < liest JSON.parse wieder als „<“. */
  function sichereDaten(wert) {
    return JSON.stringify(wert, null, 2).replace(/</g, '\\u003c');
  }

  /* ------------------------------------------------------------------ */
  /* Startskript der Datei für die Studierenden                          */
  /* ------------------------------------------------------------------ */

  /*
   * Läuft in der Datei für die Studierenden, nicht in der App: wird mit
   * toString() als Text eingebettet und darf deshalb nichts von außerhalb
   * dieser Funktion benutzen. Kein fetch (B20).
   * Fehlt der Regelsatz, ist er kaputt oder fehlt ein Programmteil, sehen die
   * Studierenden statt des Formulars eine verständliche Meldung.
   */
  function startDerStudierendenDatei() {
    'use strict';
    var wurzel = document.getElementById('formular-wurzel');
    var status = document.getElementById('statusmeldung');

    function element(tag, text) {
      var e = document.createElement(tag);
      if (text) {
        e.textContent = text;
      }
      return e;
    }

    function zeigeBeschaedigt() {
      var hinweis = element('p');
      hinweis.append(element('strong', 'Fehler:'), ' Das Exposé-Formular kann nicht angezeigt werden, ' +
        'weil diese Datei beschädigt oder unvollständig ist.');
      var box = element('div');
      box.className = 'expose';
      box.append(
        element('h1', 'Die Datei ist beschädigt'),
        hinweis,
        element('p', 'Bitten Sie Ihre Lehrperson um eine neue Datei und öffnen Sie diese per Doppelklick.')
      );
      Array.from(wurzel.childNodes).forEach(function (kind) {
        if (kind !== status) {
          kind.remove();
        }
      });
      wurzel.prepend(box);
      document.title = 'Fehler: Datei beschädigt – Exposé-Check';
    }

    var regelsatz = null;
    try {
      var daten = document.getElementById('regelsatz-daten');
      if (daten && typeof pruefeRegelsatz === 'function' && typeof starteFormular === 'function') {
        regelsatz = JSON.parse(daten.textContent);
        if (!pruefeRegelsatz(regelsatz).gueltig) {
          regelsatz = null;
        }
      }
    } catch (fehler) {
      regelsatz = null;
    }
    if (!wurzel) {
      return;
    }
    if (!regelsatz) {
      zeigeBeschaedigt();
      return;
    }

    // Muster-PDF: Base64-Datenblock → Blob-Adresse für das Formular
    var musterPdfUrl = null;
    var pdf = document.getElementById('muster-pdf-daten');
    if (pdf) {
      try {
        var roh = atob(pdf.textContent.replace(/\s+/g, ''));
        var bytes = new Uint8Array(roh.length);
        for (var i = 0; i < roh.length; i += 1) {
          bytes[i] = roh.charCodeAt(i);
        }
        musterPdfUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      } catch (fehler) {
        musterPdfUrl = null; // das Formular geht auch ohne Muster
      }
    }

    try {
      starteFormular(wurzel, regelsatz, { modus: 'studierende', musterPdfUrl: musterPdfUrl });
    } catch (fehler) {
      zeigeBeschaedigt();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Datei bauen                                                         */
  /* ------------------------------------------------------------------ */

  /**
   * Baut den HTML-Text der Datei für die Studierenden. Der Regelsatz muss
   * gültig sein (laut pruefeRegelsatz), sonst TypeError.
   */
  function baueStudierendenDatei(regelsatz, quellen, optionen) {
    const opt = optionen || {};
    const pruefung = global.pruefeRegelsatz(regelsatz);
    if (!pruefung.gueltig) {
      throw new TypeError('baueStudierendenDatei: Der Regelsatz ist ungültig. ' + pruefung.fehler.join(' '));
    }
    QUELLEN.forEach(function (q) {
      if (!quellen || typeof quellen[q.schluessel] !== 'string') {
        throw new TypeError('baueStudierendenDatei: quellen.' + q.schluessel + ' fehlt.');
      }
    });
    let musterPdf = '';
    if (opt.musterPdf) {
      const base64 = String(opt.musterPdf.base64 || '').replace(/\s+/g, '');
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64) || base64 === '') {
        throw new TypeError('baueStudierendenDatei: musterPdf.base64 ist kein Base64-Text.');
      }
      // 76 Zeichen pro Zeile, damit die Datei in einem Editor lesbar bleibt
      musterPdf = '<script type="text/plain" id="' + MUSTER_PDF_ID + '" data-dateiname="' +
        html(opt.musterPdf.dateiname || 'muster.pdf') + '">\n' + base64.replace(/.{1,76}/g, '$&\n') + '</script>\n';
    }

    const titel = 'Exposé erstellen – ' + regelsatz.titel;
    const erstellt = datumDeutsch(new Date());

    return '<!DOCTYPE html>\n' +
      '<html lang="de">\n' +
      '<head>\n' +
      '<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<title>' + html(titel) + '</title>\n' +
      '<!-- Exposé-Check: Formular für Studierende, erstellt am ' + erstellt + '. Öffnen Sie diese Datei per ' +
      'Doppelklick im Browser. Sie funktioniert ohne Internet und speichert nichts. -->\n' +
      '<style data-quelle="css/formular.css">\n' + sichereresCss(quellen.formularCss) + '\n</style>\n' +
      '<style media="print" data-quelle="css/druck.css">\n' + sichereresCss(quellen.druckCss) + '\n</style>\n' +
      '</head>\n' +
      '<body class="studierenden-seite">\n' +
      '<main id="' + WURZEL_ID + '">\n' +
      '<noscript>\n' +
      '<div class="expose">\n' +
      '<h1>' + html(titel) + '</h1>\n' +
      '<p><strong>Fehler:</strong> Dieses Formular braucht JavaScript. Schalten Sie JavaScript in Ihrem Browser ' +
      'ein und öffnen Sie die Datei dann erneut.</p>\n' +
      '</div>\n' +
      '</noscript>\n' +
      // B12: Statusbereich steht schon beim Laden im DOM
      '<div id="statusmeldung" role="status" class="visuell-versteckt"></div>\n' +
      '</main>\n' +
      '<script type="application/json" id="' + REGELSATZ_ID + '">\n' + sichereDaten(regelsatz) + '\n</script>\n' +
      musterPdf +
      '<script data-quelle="js/pruefung.js">\n' + sichererCode(quellen.pruefungJs) + '\n</script>\n' +
      '<script data-quelle="js/formular.js">\n' + sichererCode(quellen.formularJs) + '\n</script>\n' +
      '<script>\n(' + sichererCode(startDerStudierendenDatei.toString()) + ')();\n</script>\n' +
      '</body>\n' +
      '</html>\n';
  }

  /* ------------------------------------------------------------------ */
  /* Quelltexte holen und herunterladen                                  */
  /* ------------------------------------------------------------------ */

  /** Holt eine Datei der App (Antwort-Objekt); Fehler mit verständlichem Text */
  function hole(pfad) {
    return fetch(pfad, { cache: 'no-cache' }).then(function (antwort) {
      if (!antwort.ok) {
        throw new Error(antwort.status === 404
          ? 'Die Datei ' + pfad + ' fehlt (Fehler 404). Laden Sie die App neu.'
          : 'Der Server hat ' + pfad + ' nicht geliefert (Fehler ' + antwort.status + '). Versuchen Sie es erneut.');
      }
      return antwort;
    }, function () {
      throw new Error(global.location.protocol === 'file:'
        ? 'Die App wurde direkt als Datei geöffnet. So darf der Browser die Teile nicht lesen, die in die Datei ' +
          'gehören. Öffnen Sie die App unter https://davidxlhr.github.io/expose-check/ oder über einen Webserver.'
        : 'Die App ist nicht erreichbar. Prüfen Sie die Verbindung und versuchen Sie es erneut.');
    });
  }

  /** Holt eine Datei der App als Text */
  function holeQuelle(pfad) {
    return hole(pfad).then(function (antwort) {
      return antwort.text();
    }).then(function (text) {
      // manche Server liefern statt einer fehlenden Datei eine HTML-Seite
      if (/^\s*</.test(text)) {
        throw new Error('Die Datei ' + pfad + ' fehlt. Laden Sie die App neu.');
      }
      return text;
    });
  }

  /** Bytes → Base64 (in Stücken, damit String.fromCharCode nicht zu viele Argumente bekommt) */
  function base64AusBytes(bytes) {
    let roh = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      roh += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(roh);
  }

  /** Holt das Muster-Exposé als Base64; prüft, dass es wirklich ein PDF ist (beginnt mit „%PDF-“). */
  function holeMusterPdf() {
    return hole(MUSTER_PDF.pfad).then(function (antwort) {
      return antwort.arrayBuffer();
    }).then(function (puffer) {
      const bytes = new Uint8Array(puffer);
      if (String.fromCharCode.apply(null, bytes.subarray(0, 5)) !== '%PDF-') {
        throw new Error('Die Datei ' + MUSTER_PDF.pfad + ' fehlt. Laden Sie die App neu.');
      }
      return { base64: base64AusBytes(bytes), dateiname: MUSTER_PDF.dateiname };
    });
  }

  function herunterladen(name, text) {
    const blob = new Blob([text], { type: 'text/html;charset=utf-8' });
    const adresse = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = adresse;
    link.download = name;
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(adresse); }, 5000); // Firefox braucht sie kurz danach noch
  }

  function erstelleStudierendenDatei(regelsatz) {
    const auftraege = QUELLEN.map(function (q) { return holeQuelle(q.pfad); }).concat(holeMusterPdf());
    return Promise.all(auftraege).then(function (ergebnisse) {
      const quellen = {};
      QUELLEN.forEach(function (q, index) {
        quellen[q.schluessel] = ergebnisse[index];
      });
      const text = baueStudierendenDatei(regelsatz, quellen, { musterPdf: ergebnisse[QUELLEN.length] });
      const name = 'expose-formular_' + (kennung(regelsatz.titel) || 'ohne-titel') + '_' + isoDatum(new Date()) + '.html';
      herunterladen(name, text);
      return { name: name };
    });
  }

  global.erstelleStudierendenDatei = erstelleStudierendenDatei;
  global.baueStudierendenDatei = baueStudierendenDatei;
})(globalThis);
