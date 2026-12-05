#!/bin/bash
# Nu Html Checker (vnu.jar) für HTML-Dateien.
#
# Zwei Aufrufarten:
#   1. Als PostToolUse-Hook von Claude Code (siehe .claude/settings.json):
#      liest das Hook-JSON von stdin und prüft tool_input.file_path,
#      wenn es eine .html/.htm-Datei ist.
#   2. Von Hand oder aus dem Skill barrierefreiheit-pruefen:
#      nu-html-check.sh datei1.html [datei2.html ...]
#
# Exit-Codes:
#   0  alles gültig (oder keine HTML-Datei betroffen)
#   2  Fehler/Warnungen gefunden oder Checker nicht verfügbar;
#      die Meldungen stehen auf stderr und gehen so an Claude zurück.
#
# Die vnu.jar liegt NICHT im Repo. Standardort: ~/.cache/vnu/vnu.jar,
# abweichend über die Umgebungsvariable VNU_JAR.
# Herunterladen: gh release download latest --repo validator/validator \
#                  --pattern vnu.jar --dir ~/.cache/vnu

VNU_JAR="${VNU_JAR:-$HOME/.cache/vnu/vnu.jar}"

dateien=()
if [ "$#" -gt 0 ]; then
  dateien=("$@")
else
  eingabe=$(cat)
  pfad=$(jq -r '.tool_input.file_path // empty' <<<"$eingabe" 2>/dev/null)
  [ -n "$pfad" ] && dateien=("$pfad")
fi

html=()
for d in "${dateien[@]}"; do
  case "$d" in
    *.html|*.htm) [ -f "$d" ] && html+=("$d") ;;
  esac
done
[ "${#html[@]}" -eq 0 ] && exit 0

# Die aktuelle vnu.jar braucht Java 17 oder neuer (mit Java 11 bricht sie mit
# UnsupportedClassVersionError ab). Reihenfolge: VNU_JAVA, dann unter macOS
# ein JDK >= 17 über java_home, sonst das java im PATH.
JAVA="${VNU_JAVA:-}"
if [ -z "$JAVA" ] && [ -x /usr/libexec/java_home ]; then
  home17=$(/usr/libexec/java_home -v 17+ 2>/dev/null) && JAVA="$home17/bin/java"
fi
JAVA="${JAVA:-java}"
if ! command -v "$JAVA" >/dev/null 2>&1; then
  echo "Nu Html Checker: Java 17+ wurde nicht gefunden, ${html[*]} wurde NICHT geprüft." >&2
  exit 2
fi
if [ ! -f "$VNU_JAR" ]; then
  echo "Nu Html Checker: $VNU_JAR fehlt, ${html[*]} wurde NICHT geprüft." >&2
  echo "Laden mit: gh release download latest --repo validator/validator --pattern vnu.jar --dir \"$(dirname "$VNU_JAR")\"" >&2
  exit 2
fi

# --format gnu: eine Zeile pro Meldung, "datei":zeile.spalte-zeile.spalte: typ: text
# Warnungen werden mit ausgegeben, weil sie für semantisches HTML relevant sind.
ausgabe=$("$JAVA" -jar "$VNU_JAR" --format gnu "${html[@]}" 2>&1)

if [ -n "$ausgabe" ]; then
  {
    echo "Nu Html Checker hat Probleme gefunden (bitte beheben, Regel B1):"
    echo "$ausgabe"
  } >&2
  exit 2
fi
exit 0
