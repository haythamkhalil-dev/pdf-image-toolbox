# Libraries and fonts

Everything here is committed on purpose, so the app needs no CDN and no `npm install`. Don't edit
these files by hand. To update one, download the new version and change this table.

| File | Name and version | License | Size | Source |
|---|---|---|---|---|
| `ibm-plex-sans-latin-400.woff2`, `ibm-plex-sans-latin-600.woff2` | IBM Plex Sans, Latin subset, from `@fontsource/ibm-plex-sans` 5.3.1 | SIL OFL 1.1, `ibm-plex-sans-OFL.txt` | 23 KB, 24 KB | <https://cdn.jsdelivr.net/npm/@fontsource/ibm-plex-sans@5.3.1/files/> |
| `ibm-plex-sans-arabic-400.woff2`, `ibm-plex-sans-arabic-600.woff2` | IBM Plex Sans Arabic, Arabic subset, from `@fontsource/ibm-plex-sans-arabic` 5.3.1 | SIL OFL 1.1, `ibm-plex-sans-arabic-OFL.txt` | 43 KB, 46 KB | <https://cdn.jsdelivr.net/npm/@fontsource/ibm-plex-sans-arabic@5.3.1/files/> |
| `pdf-lib.min.js` | `@cantoo/pdf-lib` 2.11.1, the file `dist/pdf-lib.min.js` | MIT, `pdf-lib-LICENSE.md` (with the licenses of the smaller libraries inside it) | 617 KB | <https://cdn.jsdelivr.net/npm/@cantoo/pdf-lib@2.11.1/dist/> |
| `page-numbers-font.js` | 35 letters and digits of the two IBM Plex fonts above, which Page numbers writes into PDFs. Made with `page-numbers-font.py` | SIL OFL 1.1, as above | 6 KB | the two `400` files above |
| `fflate.js` | `fflate` 0.8.4, the file `umd/index.js` | MIT, `fflate-LICENSE.txt` | 34 KB | <https://cdn.jsdelivr.net/npm/fflate@0.8.4/umd/> |
| `pdfjs.js` | `pdfjs-dist` 6.5.438 (Mozilla's pdf.js), six of its files in one: `pdf.min.mjs` and `pdf.worker.min.mjs` from `legacy/build/`, which also run in older browsers, `jbig2.wasm` and `openjpeg.wasm` from `wasm/`, which read scanned pages, and `FoxitSymbol.pfb` and `FoxitDingbats.pfb` from `standard_fonts/`, the fonts for symbols such as check marks | Apache 2.0, `pdfjs-LICENSES.txt` (with the licenses of what is inside it) | 2.4 MB, about 0.8 MB to download | <https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/> |

`pdf-work.js` and `password-work.js` use internal parts of pdf-lib, so run the tests after updating it.

pdf.js only comes as modules, and Chromium doesn't load modules from a folder. So `pdfjs.js` is a plain script that has
the six files as texts, unchanged, and `pdf-pictures.js` starts them. To make it again from another version, put the
six files in one folder and run this there with Node, then run the tests:

```js
const fs = require("fs");
const text = (file) => JSON.stringify(file) + ": " + JSON.stringify(fs.readFileSync(file, "utf8"));
const bytes = (file) => JSON.stringify(file) + ": " + JSON.stringify(fs.readFileSync(file).toString("base64"));
fs.writeFileSync("pdfjs.js", "window.PdfJsFiles = {\n" + [
  text("pdf.min.mjs"), text("pdf.worker.min.mjs"), bytes("jbig2.wasm"), bytes("openjpeg.wasm"),
  bytes("FoxitSymbol.pfb"), bytes("FoxitDingbats.pfb"),
].join(",\n") + ",\n};\n");
```

The browser downloads the Arabic files only when Arabic text is on the page (`unicode-range` in
`style.css`).
