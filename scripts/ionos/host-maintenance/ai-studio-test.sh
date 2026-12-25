#!/usr/bin/env bash
# Studio-Anbindungstest fuer blackwaterleaf.com (laeuft auf dem Produktionshost).
# Ablauf: Healthcheck -> Status -> Login (QA-Konto) -> Kontingent ->
# neutraler Texttest -> neutrales Testbild. Keine Provider-Schluessel, keine
# E2E-Aktivierung der Natur-App. Das QA-Passwort wird per stdin gelesen und
# niemals ausgegeben.
set -uo pipefail
umask 077

# BWL_BASE nur für lokale Tests mit Attrappe; auf dem Host ungesetzt.
BASE="${BWL_BASE:-https://blackwaterleaf.com}"
RES=()
if [ "$BASE" = "https://blackwaterleaf.com" ]; then
  RES=(--resolve blackwaterleaf.com:443:127.0.0.1 --resolve www.blackwaterleaf.com:443:127.0.0.1)
fi
JAR=$(mktemp)
FAIL=0

EMAIL="${QA_TEST_EMAIL:-}"
PASSWORD=""
IFS= read -r -t 15 PASSWORD || true
trap 'rm -f "$JAR"; unset PASSWORD' EXIT

say() { printf '\n=== %s ===\n' "$*"; }
ok()  { echo "OK: $*"; }
bad() { echo "FEHLER: $*"; FAIL=1; }
clip() { cut -c1-400; }

# JSON-Feld per Punkt-Pfad lesen (python3 ist auf dem Host vorhanden).
jx() {
  python3 -c '
import sys, json
try:
    d = json.load(sys.stdin)
    for k in sys.argv[1].split("."):
        d = d[int(k)] if isinstance(d, list) else d[k]
    print(d if not isinstance(d, (dict, list)) else json.dumps(d, ensure_ascii=False))
except Exception:
    print("")' "$1" 2>/dev/null
}

trpc_get() {
  curl -sS -m 60 "${RES[@]}" -b "$JAR" -c "$JAR" \
    -H "Origin: $BASE" "$BASE/api/trpc/$1"
}
trpc_post() {
  # $1 = Prozedur, $2 = JSON-Body (ohne superjson-Wrapper)
  curl -sS -m 120 "${RES[@]}" -b "$JAR" -c "$JAR" \
    -H "Origin: $BASE" -H "Content-Type: application/json" \
    -X POST --data-binary @- -w '\n__HTTP__%{http_code}' \
    "$BASE/api/trpc/$1" <<<"$2"
}
split_http() { # setzt BODY und CODE aus "$antwort\n__HTTP__xxx"
  CODE="${1##*__HTTP__}"
  BODY="${1%$'\n'__HTTP__*}"
}

uuid() { cat /proc/sys/kernel/random/uuid; }

say "1) HEALTHCHECK"
H=$(curl -sS -m 30 "${RES[@]}" -w '\n__HTTP__%{http_code}' "$BASE/healthz"); split_http "$H"
echo "healthz [$CODE] $(echo "$BODY" | clip)"
R=$(curl -sS -m 30 "${RES[@]}" -w '\n__HTTP__%{http_code}' "$BASE/readyz"); split_http "$R"
echo "readyz  [$CODE] $(echo "$BODY" | clip)"
[ "$CODE" = "200" ] && ok "Host und Datenbank erreichbar" || bad "readyz nicht 200"

say "2) STATUS (plattform.verfuegbarkeit)"
S=$(trpc_get platform.availability)
AI=$(echo "$S" | jx result.data.json.aiAssistant); AIR=$(echo "$S" | jx result.data.json.aiReason)
DB=$(echo "$S" | jx result.data.json.database)
echo "database=$DB aiAssistant=$AI aiReason=$AIR"
if [ "$AI" = "available" ]; then ok "KI freigeschaltet"; else bad "KI nicht verfügbar ($AI/$AIR)"; fi

if [ -z "$EMAIL" ] || [ -z "$PASSWORD" ]; then
  bad "QA_TEST_EMAIL/QA_TEST_PASSWORD fehlen - Login-Tests übersprungen"
else
  say "3) LOGIN (QA-Konto)"
  BODY_JSON=$(EMAIL="$EMAIL" PASSWORD="$PASSWORD" python3 -c 'import json,os;print(json.dumps({"json":{"email":os.environ["EMAIL"],"password":os.environ["PASSWORD"]}}))')
  L=$(trpc_post auth.login "$BODY_JSON"); split_http "$L"
  unset BODY_JSON
  [ "$CODE" = "200" ] && ok "Login [$CODE]" || bad "Login [$CODE] $(echo "$BODY" | clip)"

  ME=$(trpc_get auth.me); echo "auth.me id=$(echo "$ME" | jx result.data.json.id) email=$(echo "$ME" | jx result.data.json.email)"
  [ -n "$(echo "$ME" | jx result.data.json.id)" ] && ok "Sitzung aktiv" || bad "keine Sitzung"

  say "4) KONTINGENT"
  Q=$(trpc_get assistant.quota); echo "$(echo "$Q" | clip)"

  say "5) TEXTTEST (assistant.chat, neutral)"
  C=$(trpc_post assistant.chat "{\"json\":{\"clientRequestId\":\"$(uuid)\",\"message\":\"Neutraler Techniktest. Bitte antworte nur mit dem Wort: TEST.\",\"history\":[]}}")
  split_http "$C"
  T=$(echo "$BODY" | python3 -c '
import sys,json
try:
    d=json.load(sys.stdin)
    e = d.get("error") if isinstance(d, dict) else None
    if e is not None:
        msg = e.get("json", {}).get("message") if isinstance(e, dict) else e
        print("Fehler: %s" % msg); raise SystemExit
    r=d["result"]["data"]["json"]
    t=r.get("answer") or r.get("content") or r.get("text") or ""
    print("chars=%d | %s" % (len(t), t[:200].replace("\n"," ")))
except Exception as e:
    print("unlesbar: "+str(e))' 2>&1)
  echo "chat [$CODE] $T"
  if [ "$CODE" = "200" ]; then ok "Studio-Textantwort erhalten"; else bad "Texttest fehlgeschlagen [$CODE] $(echo "$BODY" | clip)"; fi

  say "6) BILDTEST (assistant.plantIdentify, neutrales Testbild)"
  IMG_B64=$(python3 -c '
import zlib, struct, base64
w = h = 64
raw = b"".join(b"\x00" + bytes([200, 200, 200]) * w for _ in range(h))
def chunk(t, d):
    return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
print(base64.b64encode(png).decode())')
  I=$(IMG_B64="$IMG_B64" ID=$(uuid) python3 -c 'import json,os;print(json.dumps({"json":{"clientRequestId":os.environ["ID"],"imageBase64":os.environ["IMG_B64"],"mimeType":"image/png","note":"Neutrales Testbild, keine echte Pflanze."}}))')
  unset IMG_B64
  P=$(trpc_post assistant.plantIdentify "$I"); split_http "$P"
  unset I
  PT=$(echo "$BODY" | python3 -c '
import sys,json
try:
    d=json.load(sys.stdin)
    e = d.get("error") if isinstance(d, dict) else None
    if e is not None:
        msg = e.get("json", {}).get("message") if isinstance(e, dict) else e
        print("Fehler: %s" % msg); raise SystemExit
    r=d["result"]["data"]["json"]
    t=r.get("answer") or r.get("content") or r.get("text") or ""
    print("chars=%d | %s" % (len(t), t[:200].replace("\n"," ")))
except Exception as e:
    print("unlesbar: "+str(e))' 2>&1)
  echo "plantIdentify [$CODE] $PT"
  if [ "$CODE" = "200" ]; then ok "Studio-Bildantwort erhalten"; else bad "Bildtest fehlgeschlagen [$CODE] $(echo "$BODY" | clip)"; fi
fi

say "ERGEBNIS"
if [ "$FAIL" = "0" ]; then echo "ALLE TESTS OK"; else echo "MINDESTENS EIN TEST FEHLGESCHLAGEN"; fi
echo "Hinweis: Keine E2E-Aktivierung der Natur-App, keine Provider-Schluessel verwendet."
exit "$FAIL"
