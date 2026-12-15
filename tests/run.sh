#!/bin/sh
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
cd "$work"
trap 'if [ -n "${pid:-}" ]; then kill "$pid" || true; fi; rm -rf "$work"' EXIT
mkdir -m 700 private
mkdir site
cp -R "$root/ko4smx-haintpdf/assets" site/
cp "$root/ko4smx-haintpdf/editor.html" site/index.html
export TEST_URL=http://127.0.0.1:9287/
python3 -m http.server 9287 --bind 127.0.0.1 -d site >http.log 2>&1 &
pid=$!
openssl req -new -newkey rsa:2048 -nodes -x509 -days 3 -keyout private/k.pem -out private/c.pem -subj '/CN=External Test' -addext 'basicConstraints=CA:FALSE' -sha256 2>/dev/null
openssl pkcs12 -export -in private/c.pem -inkey private/k.pem -out private/external.pfx -passout pass:sample
openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -x509 -days 3 -keyout private/ek.pem -out private/ec.pem -subj '/CN=EC Test' -addext 'basicConstraints=CA:FALSE' -sha256 2>/dev/null
openssl pkcs12 -export -in private/ec.pem -inkey private/ek.pem -out private/ec.p12 -passout pass:sample
kill -0 "$pid"
python3 "$root/tests/editor.py"
python3 "$root/tests/signing.py"
python3 "$root/tests/signing.py" "$root/dist/HaintPDF.html"
