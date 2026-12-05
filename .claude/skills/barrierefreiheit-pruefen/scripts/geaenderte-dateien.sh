#!/bin/bash
# Listet die Projektdateien, die in der aktuellen Stufe geändert wurden.
#
# Die Commits entstehen automatisch nach jeder Antwort; der Commit-Text
# enthält eine Zeile "Stufe: N". Die aktuelle Stufe ist die des neuesten
# Commits. Verglichen wird ab dem Elternteil des ersten Commits dieser Stufe,
# inklusive noch nicht committeter und neuer Dateien.
#
#   geaenderte-dateien.sh          Dateien der aktuellen Stufe
#   geaenderte-dateien.sh alle     alle prüfrelevanten Dateien des Projekts
#
# Ausgabe: erste Zeile "# Basis: ...", danach ein Pfad pro Zeile.
# Gelistet werden nur prüfrelevante Dateien (html, htm, css, js, json).

cd "$(git rev-parse --show-toplevel)" || exit 1
filter='\.(html?|css|js|json)$'
ausschluss='^\.claude/'

if [ "$1" = "alle" ]; then
  echo "# Basis: alle Dateien des Projekts"
  git ls-files --cached --others --exclude-standard | grep -E "$filter" | grep -vE "$ausschluss" | sort -u
  exit 0
fi

stufe=$(git log -1 --format=%B 2>/dev/null | sed -n 's/^Stufe: //p' | head -1)
basis=""
if [ -n "$stufe" ] && [ "$stufe" != "?" ]; then
  erster=$(git log --reverse --format=%H --grep="^Stufe: $stufe\$" | head -1)
  if [ -n "$erster" ]; then
    basis=$(git rev-parse -q --verify "$erster^" 2>/dev/null)
    [ -z "$basis" ] && basis=$(git hash-object -t tree /dev/null)  # erster Commit überhaupt
    echo "# Basis: Stufe $stufe, seit ${basis:0:7}"
  fi
fi
if [ -z "$basis" ]; then
  basis=$(git rev-parse -q --verify HEAD~1 2>/dev/null || git hash-object -t tree /dev/null)
  echo "# Basis: keine Stufe im Commit-Text gefunden, Vergleich mit dem vorletzten Commit (${basis:0:7})"
fi

{
  git diff --name-only --diff-filter=d "$basis"
  git ls-files --others --exclude-standard
} | grep -E "$filter" | grep -vE "$ausschluss" | sort -u
