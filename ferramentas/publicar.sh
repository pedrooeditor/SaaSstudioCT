#!/bin/bash
# Publica o site: commit de tudo + push na main + espera o GitHub Pages publicar + confere o site no ar.
# Só rode com o OK do CEO.   Uso: bash ferramentas/publicar.sh "Mensagem do commit"
set -e
R="$(cd "$(dirname "$0")/.." && pwd)"; cd "$R"
[ -n "$1" ] || { echo 'Uso: bash ferramentas/publicar.sh "mensagem"'; exit 1; }
git add -A
git commit -q -m "$1" -m "Co-Authored-By: Claude <noreply@anthropic.com>" || echo "(nada novo para commitar)"
git push -q origin main
H=$(git rev-parse --short HEAD); echo "Publicando $H..."
for i in $(seq 1 40); do
  L=$(gh api 'repos/pedrooeditor/saasstudioct/actions/runs?per_page=1' 2>/dev/null | python3 -c 'import json,sys; r=json.load(sys.stdin)["workflow_runs"][0]; print(r["head_sha"][:7], r["status"], r["conclusion"])' 2>/dev/null || true)
  case "$L" in "$H completed success") echo "GitHub Pages: publicado"; break;; "$H completed"*) echo "GitHub Pages falhou: $L"; exit 1;; esac
  sleep 10
done
node "$R/ferramentas/conferir-site.js"
