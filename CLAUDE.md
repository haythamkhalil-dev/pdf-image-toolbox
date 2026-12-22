# CLAUDE.md

Guidance for working in this repo. Read this first. It stands on its own: no earlier chat is needed.

## Status

**2026-12-23: the page shell exists, no tool works yet.** The maintainer chose the look, "Page strip"
(see Design). The shell has the header, tool links, language switch, light and dark mode, and the
test page. Each tool's screen says it isn't built yet. There is no GitHub repo or live site.

**Tested on 2026-12-23**, on a Linux laptop:

- `tests.html`: all 16 pass in Brave (Chromium) and Firefox.
- Looked at in both, in both languages, light and dark, from 320 to 1200 px wide.
- Keyboard only: works in Brave. **Not confirmed in Firefox**, because the automated check couldn't
  give the page focus. Try it by hand: Tab, then Enter.
- In Brave it also works with storage blocked, and when `index.html` is opened from the folder.
- Not tested: real phones, Safari, screen readers. The Arabic wording is not reviewed yet.

**Waiting for the maintainer** (ask about these at the start of the next session):

1. Firefox keyboard check: Tab through the header and look for the purple (dark mode: lilac) outline,
   then press Enter on the language button. Does the language switch?
2. Arabic wording: review the text table in `app.js`, including the names of the app and tools.
3. Light/dark: is following the device enough, or should there be a switch?
4. OK to start Merge? It needs the PDF library, a download of about 600 KB.

**Next step:** go through the list above, then Merge (step 3 below).

Keep this section current. At the end of a work session, note what changed, what was tested and
where, and the next step.

## What this is

**PDF Toolbox**: everyday PDF jobs in the browser, without uploading the file anywhere. It's for
people who would otherwise send contracts, IDs or certificates to an unknown website. It also
saves the upload, which matters on a slow connection.

## Features and limits

**First version**

- **Merge**: add several PDFs, put them in order, download one PDF.
- **Split**: take out page ranges such as `1-3, 5, 8-10`.
- **Images to PDF**: turn JPG and PNG images into one PDF, one image per page.

**Later, one at a time:** rotate pages, delete or reorder pages, PDF to images, page numbers,
watermark, metadata remover.

**Not for now:** PDF to Word, heavy compression.

**Limits to expect** (check each one while building, and tell the user in plain words):

- Files are held in memory, so very large PDFs may fail, especially on phones.
- Password-protected PDFs need the password. At minimum, detect them and say so.
- Changing a signed PDF breaks its digital signature.
- Merging may lose bookmarks, and may break form fields and links between pages.
- Phone photos often store their rotation as metadata, which PDF viewers ignore. Apply the
  rotation first, or photos come out sideways.
- iPhone HEIC photos only open in some browsers.

## Planned order

1. **Visual directions**: done, "Page strip" chosen.
2. **Page shell**: layout, language switch, light and dark mode, test page. Done.
3. **Merge**
4. **Split**
5. **Images to PDF**
6. **Offline and install**
7. **First release**: update the README, ask to publish, then test the live site on a real phone.
8. **Later tools**, one at a time, in the order listed above.

## Technical notes

- **PDF library, recommended: [`@cantoo/pdf-lib`](https://www.npmjs.com/package/@cantoo/pdf-lib)**
  2.11.1 (MIT, 602 KB minified, released 2026-09-15). It's a maintained fork of `pdf-lib`, whose
  last release (1.17.1, 513 KB) was in November 2021. The fork's README says it can open
  password-protected PDFs when given the password. Not tested here yet; confirm it in step 3.
- **Showing pages** (thumbnails, PDF to images) needs Mozilla's `pdfjs-dist` (6.5.438, Apache-2.0).
  It's about 1.7 MB in two files and only ships as ES modules. Leave it out until a tool needs it,
  and load it only when that tool opens.
- **Suggested structure:** one page, with a link per tool such as `#merge`. Load the PDF library
  when a tool first needs it, so the first screen stays fast.
- **Arabic page numbers and watermarks** need care: the built-in PDF fonts have no Arabic, and a
  font alone doesn't join or order the letters. Drawing the text as an image is the simple way.
- **Metadata remover:** the library writes its own metadata when saving, so check the saved file.

## Open questions

- Should Split give one PDF, one PDF per range, or both? Several files at once would need a small
  ZIP library (`fflate`, MIT, 33 KB) or separate downloads.
- Do Merge and Split need page thumbnails in the first version? They're friendlier, but add 1.7 MB.
- Images to PDF: is A4 the right default, with Letter and "same size as the image" as options?
- Should light/dark only follow the device, or also have a switch? (This decides it for the family.)
  Built for now: it follows the device, with no switch.
- What are the Arabic names of the app and its tools? Drafts in `app.js`: أدوات PDF، دمج، تقسيم، صور إلى PDF.

## Rules

Set by the maintainer. They apply to every project in the family. Don't bend one without asking.

- **Open source**, MIT license (Haytham M. R. Khalil).
- **No sign-ups, tracking, analytics or ads.**
- **Everything runs in the browser.** User files and input never leave the device.
- **Plain HTML, CSS and JavaScript. No build step**, no framework, no `npm install`.
- **No CDNs or external requests.** Libraries and fonts live in the repo with their
  licenses. Check each license before adding anything, and prefer small libraries.
- **Works offline after the first visit and can be installed** (PWA), as long as that
  makes sense and stays simple.
- **English and Arabic**, with a language switch and a proper right-to-left layout.
- **Works well in phone and laptop browsers.**
- **Hosted on GitHub Pages** at `https://haythamkhalil.dev/pdf-toolbox/`. Use relative paths.
  Don't add a `CNAME` file: the domain is set once, in the main site's repo.
- **All these sites share one origin.** Prefix every cache and storage name with
  `pdf-toolbox-`, and never clear another project's data.
- **Never claim a feature works before it has been tested.** This covers the README, the
  interface, commit messages and chat.
- **Ask before** creating a GitHub repo, pushing, or turning on GitHub Pages.
- **Work only in this folder.** Don't change sibling projects unless asked.

## The family

| Order | Repo | What it is |
|---|---|---|
| 1 | `pdf-toolbox` | Merge, split and build PDFs |
| 2 | `image-toolkit` | Resize, compress and convert images; remove location data |
| 3 | `qr-generator` | Offline QR codes |
| 4 | `hash-password-tools` | File hash checker and password generator |
| 5 | `rtl-text-tools` | Fix broken Arabic and right-to-left text |
| 6 | `dev-tools` | chmod, cron, subnet, JSON and YAML helpers |

The tools should feel like one family, but each repo works alone. Shared pieces (colors,
fonts, language switch, service worker) are **copied** into each repo, never loaded from
another one. `pdf-toolbox` is built first, so its versions are the ones to copy.

`contact-card-builder` is an older, finished project on the same origin, with its own look.
It's a good example of the maintainer's setup. Its storage keys start with `ccb-`.

## Design

**Before any interface work, load the `frontend-design` skill** (Anthropic's plugin, listed as
`frontend-design:frontend-design`). If it's missing, stop and ask the maintainer to run this
in Claude Code, then `/reload-plugins`:

```
/plugin install frontend-design@claude-plugins-official
```

If the marketplace isn't found, run `/plugin marketplace add anthropics/claude-plugins-official`
first. The rules in this file win over the skill's advice.

**The family look is "Page strip"**, chosen by the maintainer on 2026-12-23 from three directions.

- **Main idea: show the result before the download.** Merge draws every page of the finished PDF as a
  small sheet at the top, grouped by file. Under each group is a line with the file's number and its
  page range ("2 pages 7–8"). The file list and the buttons come below. Other tools do the same with
  their own result: the result first, then the controls.
- **The strip is the only decoration.** Everything around it stays quiet: no gradients or shadows.
- **Colors** are the tokens at the top of `style.css`. Purple (light) or lilac (dark) is the only
  accent. Files alternate between solid sheets and soft ones with an outline, and always have a
  number, so color is never the only sign.
- **Type:** IBM Plex Sans and IBM Plex Sans Arabic, which are made to match. Weights 400 and 600 only.
- **Shapes:** white (or dark gray) list on the page background, 6 px corners, a dashed outline for
  empty areas. The main button is filled, the second one is outlined. With no files yet, "Add PDFs"
  is the filled one.
- **Long PDFs:** the strip must be shortened, for example by drawing the first and last pages with a
  count between them. Not designed yet; do it as part of Merge.

**Brand colors**, used by the chosen look. Contrast was calculated on 2026-12-22:

| Color | Hex | On paper `#F2F2F2` | On ink `#141414` |
|---|---|---|---|
| Ink | `#141414` | 16.5:1 | – |
| Paper | `#F2F2F2` | – | 16.5:1 |
| Purple | `#6A35C9` | 6.3:1, fine for text | 2.6:1, **too low** |
| Lilac | `#AE91E8` | 2.3:1, **too low** | 7.0:1, fine for text |

So purple is the light-mode accent and lilac the dark-mode one, as on haythamkhalil.dev.

**Accessibility: WCAG 2.2 AA**, in both languages and in both light and dark mode:

- Text contrast is at least 4.5:1; large text, icons and control borders at least 3:1.
- Everything works by keyboard, focus is always visible, and nothing sticky covers it.
- Tap targets are at least 24×24 CSS px. Aim for 44×44 for main controls on phones.
- Anything done by dragging also has a button (choose a file, move up, move down).
- Every field has a visible label. Errors say in plain words what to do next.
- Never use color alone to show a state. Announce results and errors to screen readers.
- The layout holds at 320 px wide and at 200% zoom. Respect `prefers-reduced-motion`.

**Arabic and right-to-left:**

- Set `lang` and `dir` on `<html>`. Use logical CSS (`margin-inline-start`), never left/right.
- Keep all interface text in one table in `app.js`, always in both languages.
- Mirror arrows that mean back or forward. Don't mirror logos, checkmarks or media icons.
- Keep file names, links, code and hashes left-to-right inside Arabic text (`<bdi>` or
  `dir="ltr"`). Give the user's own text `dir="auto"`.
- No letter-spacing on Arabic: it breaks the joined letters.
- Ask the maintainer to review the Arabic wording before a release.

## Technical defaults

Suggested by Claude on 2026-12-22, mostly from how `contact-card-builder` works. Change one if
there's a good reason, and note why here.

**Planned files** (`sw.js` and `manifest.webmanifest` don't exist yet):

```
index.html            # markup
style.css             # styles, with the color and size tokens at the top
app.js                # logic and the English/Arabic text table
sw.js                 # service worker, for offline use
manifest.webmanifest  # name, icons and colors for installing
tests.html, tests.js  # tests that run in the browser
favicon.svg           # the tab icon
lib/                  # libraries and fonts, their licenses, and a README
```

**Code**

- 2-space indentation. Clear, readable code over clever code.
- Classic `<script>` tags, not ES modules, so opening `index.html` directly mostly works. The
  published site is what must work, so never pick an outdated library just for this.
- Pin each library to an exact version. Record its version, source, license and size in
  `lib/README.md`, and don't edit library files by hand.
- Add a `Content-Security-Policy` meta tag that allows only this site, so the browser itself
  blocks external requests. Test that nothing breaks.
- One commit per small, tested step, with a short message such as `feat: add the language switch`.

**Storage and caches on the shared origin**

- Use names like `pdf-toolbox-lang` and `pdf-toolbox-v3`. Never call `localStorage.clear()`.
- When the service worker cleans up, it deletes only old caches that start with `pdf-toolbox-`.
- Read with `caches.open(name)` and then `match()`. A plain `caches.match()` searches every
  project's caches.
- Other pages on haythamkhalil.dev can read this storage, so never save anything sensitive.
- Everything must still work when storage is blocked.

**Offline and install**

- A small hand-written service worker, with no library, added once the first tools work.
- Risk: a service worker can keep serving an old version after an update. Change the cache name
  on every release and offer a "new version, reload" message. Never reload while someone is
  in the middle of something.
- In the manifest, use `"start_url": "./"` and `"scope": "./"`.

**Running and testing**

- Run `python3 -m http.server 8001` here and open `http://localhost:8001/`. Each project
  has its own port, so one project's service worker can't take over another's page.
- Before a commit, `tests.html` must be all green. Add tests along with new logic.
- Check interface changes in a Chromium browser and in Firefox: both languages, light and dark,
  phone and laptop widths, keyboard only.
- A phone opening the laptop's `http://` address gets no service worker and no `crypto.subtle`,
  because those need HTTPS or localhost. Test them on the published site.
- Safari and iPhone count as untested until someone tries them on a real device.

