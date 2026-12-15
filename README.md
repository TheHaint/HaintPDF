# HaintPDF

[Open HaintPDF](https://ko4smx.net/HaintPDF/) · Version 1.2.0

HaintPDF reads and creates PDFs in a browser. Add text, place a handwritten mark, or sign an unsigned PDF using a PFX or P12 digital ID. The editor can generate a password-protected self-signed ID. The web and offline editions process files locally.

## Run locally

Extract the Universal ZIP from `ko4smx-haintpdf/assets/downloads` and open HaintPDF.html in a current browser. The Mac and Windows archives launch the same offline editor in the default browser. The launchers have no verified publisher signature.

To preview the website, run the following from the repository root and open [the preview](http://127.0.0.1:8000/editor.html).

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory ko4smx-haintpdf
```

## Source and packaging

- `ko4smx-haintpdf/editor.html` and `assets/folio.css` define the interface. The editor logic lives in `assets/folio.js` inside that plugin directory.
- `cert/entry.js` implements key generation and signing. To rebuild the bundled signkit.js, run `(cd cert && npm ci && sh build.sh)` with Node.js 22 or newer. The existing bundle is included.
- `desktop/launch.c` contains the native launchers. To rebuild them, run `sh desktop/compile.sh` with Python 3 and Zig on PATH. The original builds used Zig 0.12.0-dev.1286. Set ZIG to select another compiler path.
- Run `python3 package.py` to refresh the three plugin downloads and generate dist/HaintPDF.html and dist/ko4smx-haintpdf.zip. The existing bundles and launcher binaries allow packaging without a compiler.
- `releases/ko4smx-haintpdf-1.2.0.zip` is the original deployed archive. The WordPress entry point targets published page 200 with slug haintpdf on KO4SMX. Adjust those checks for another installation.
- Third-party notices are in `ko4smx-haintpdf/assets/licenses.txt`.

## Test on Linux

Install Python 3, OpenSSL and Poppler's pdfsig, then run the following in a Python virtual environment.

```sh
python3 -m pip install playwright pymupdf
python3 -m playwright install chromium
python3 package.py
sh tests/run.sh
```

The tests use loopback port 9287 and temporary signing IDs. Set CHROMIUM to an existing executable if needed. Tests cover editing and drawing on a rotated page, signing offline and over HTTP, certificate generation and import, password errors, and modified content. They use OpenSSL and pdfsig for signature verification.

## Signing and privacy

Finish edits before choosing **Digitally sign**. **Save PDF** exports the unsigned working copy. A drawn mark alone does not authenticate a document. Keep private IDs and passwords out of version control. Send recipients only the signed PDF.

The editor uses SHA-256 and detached CMS signatures. It opens detected signed PDFs read-only. Verify incoming signatures, issuer trust and revocation in a dedicated PDF validator. Self-signed IDs require independent verification. Signing time comes from the device clock.
