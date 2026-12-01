#!/bin/bash
# Prepara os testes: banco PostgreSQL local com o schema do projeto, servidor que imita o Supabase (porta 8803)
# e o site servido como no GitHub Pages (porta 8793). Rode da raiz do projeto: bash testes/preparar.sh
# Depois: node testes/ponta-a-ponta.js   (o banco é recriado do zero toda vez que este script roda)
set -e
R="$(cd "$(dirname "$0")/.." && pwd)"; T="$R/testes"
D=/var/lib/postgresql/nexo-teste
PGBIN=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)
if [ ! -d "$D/data" ]; then
  mkdir -p "$D" && chown postgres:postgres "$D"
  su postgres -c "$PGBIN/initdb -D $D/data -A trust -U postgres" >/dev/null
fi
if ! psql -h "$D" -p 5544 -U postgres -tAc 'select 1' >/dev/null 2>&1; then
  rm -f "$D/data/postmaster.pid"
  su postgres -c "$PGBIN/pg_ctl -D $D/data -l $D/log -o '-p 5544 -k $D' start" >/dev/null; sleep 2
fi
[ -d "$T/node_modules/pg" ] || (cd "$T" && npm install --silent --no-audit --no-fund >/dev/null)
pkill -f 'servidor-falso.js' || true; pkill -f 'estatico.js' || true; sleep 1
P="psql -h $D -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists ct3" -c "create database ct3"
$P -d ct3 -f "$T/stub.sql"
$P -d ct3 -c "create schema extensions; create extension pgcrypto schema extensions; grant usage on schema extensions to anon, authenticated;"
$P -d ct3 -f "$R/supabase/studioct.sql" 2>&1 | grep -v NOTICE || true
SITE="$T/.site"; mkdir -p "$SITE/SaaSstudioCT"
cp -r "$R/index.html" "$R/404.html" "$R/admin.html" "$R/assets" "$R/administrador" "$R/entrar" "$R/manifest.webmanifest" "$R/sw-painel.js" "$SITE/SaaSstudioCT/"
cp "$T/config-teste.js" "$SITE/SaaSstudioCT/config.js"; cp "$R/404.html" "$SITE/404.html"
# A política de segurança (CSP) das páginas só deixa falar com o Supabase de verdade; no teste, com o falso.
sed -i "s#https://rdpraovrcfiiryklybiy.supabase.co#http://127.0.0.1:8803#g" "$SITE/SaaSstudioCT/index.html" "$SITE/SaaSstudioCT/404.html" "$SITE/SaaSstudioCT/admin.html" "$SITE/404.html"
cd "$T"
PGHOST="$D" CTDB=ct3 nohup node servidor-falso.js > .servidor.log 2>&1 &
nohup node estatico.js "$SITE" 8793 > .estatico.log 2>&1 &
sleep 1
echo "Pronto: site em http://localhost:8793/SaaSstudioCT/ e Supabase falso em http://127.0.0.1:8803"
