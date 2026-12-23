# Libraries and fonts

Everything here is committed on purpose, so the app needs no CDN and no `npm install`. Don't edit
these files by hand. To update one, download the new version and change this table.

| File | Name and version | License | Size | Source |
|---|---|---|---|---|
| `ibm-plex-sans-latin-400.woff2`, `ibm-plex-sans-latin-600.woff2` | IBM Plex Sans, Latin subset, from `@fontsource/ibm-plex-sans` 5.3.1 | SIL OFL 1.1, `ibm-plex-sans-OFL.txt` | 23 KB, 24 KB | <https://cdn.jsdelivr.net/npm/@fontsource/ibm-plex-sans@5.3.1/files/> |
| `ibm-plex-sans-arabic-400.woff2`, `ibm-plex-sans-arabic-600.woff2` | IBM Plex Sans Arabic, Arabic subset, from `@fontsource/ibm-plex-sans-arabic` 5.3.1 | SIL OFL 1.1, `ibm-plex-sans-arabic-OFL.txt` | 43 KB, 46 KB | <https://cdn.jsdelivr.net/npm/@fontsource/ibm-plex-sans-arabic@5.3.1/files/> |
| `pdf-lib.min.js` | `@cantoo/pdf-lib` 2.11.1, the file `dist/pdf-lib.min.js` | MIT, `pdf-lib-LICENSE.md` (with the licenses of the smaller libraries inside it) | 617 KB | <https://cdn.jsdelivr.net/npm/@cantoo/pdf-lib@2.11.1/dist/> |
| `fflate.js` | `fflate` 0.8.4, the file `umd/index.js` | MIT, `fflate-LICENSE.txt` | 34 KB | <https://cdn.jsdelivr.net/npm/fflate@0.8.4/umd/> |

`pdf-work.js` uses an internal part of pdf-lib, so run the tests after updating it.

The browser downloads the Arabic files only when Arabic text is on the page (`unicode-range` in
`style.css`).
