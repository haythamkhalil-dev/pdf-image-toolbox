# CLAUDE.md

Guidance for working in this repo, and the plan for it. Read this first.

## Status

**2026-12-23: all three tools of the first version work (Merge, Split and Images to PDF), also offline.** The site
is live since the same day, earlier than planned, to test on a real phone. This is not the first release:
that is still step 7.

**Tested on 2026-12-23** on a Linux laptop, in Brave (Chromium 159) and Firefox 162:

- All 86 tests in `tests.html` pass in both.
- Merge works in both when `index.html` is opened from the folder.
- In Brave only: keyboard only, dragging with mouse and touch, dropping files, 320 px and 200% zoom.
- Merged pages looked exactly like the originals when 167 pages from 12 sample files were compared as
  images. Links, bookmarks, form fields and hidden layers were checked too.
- Passwords: files locked with RC4 (40 and 128 bit), AES-128 and AES-256 all open.
- Size: ten files of 30 MB (300 MB) merged in 1 second but used about 950 MB of memory. 15,000 pages took
  6 seconds, with the page frozen for up to 2 seconds.
- The maintainer merged two small PDFs of their own by hand, and the result was fine.
- On an older Android phone (4 GB of memory, Brave), from the live site: two PDFs with 1,252 pages and 31 MB
  merged, downloaded and looked fine. Switching between light and dark worked there and on the laptop.
- **Split**, in both browsers from the folder: one PDF, and one PDF per range in a ZIP. In Brave only: keyboard
  only, dropping files, 320 px and 200% zoom.
- Pages taken out of 10 PDFs looked exactly like the originals when compared as images. A PDF made for the
  purpose, with text, images, form fields, links, bookmarks and tags on every page, left nothing of the other
  pages in the result.
- Split and size: one page out of 150 MB took less than 0.1 seconds, and 100 pages as 100 PDFs 1 second. All
  of 15,000 pages took 8 seconds, with the page frozen for up to 0.3 seconds.
- The live site: its files match the repo, and all 86 tests pass there in both browsers on the laptop. Without internet,
  it opened and merged two PDFs in Brave. Opening it, splitting and making a PDF of images contacted no other site.
- Split on the maintainer's Android phone, from the live site: one PDF, a ZIP that was unpacked there with its
  PDFs opened, a page that doesn't exist, one page out of a big file (quick), typing on the phone's normal
  keyboard, and Arabic. All fine.
- **Images to PDF**, in both browsers from the folder: five photos and screenshots to one PDF. In Brave only:
  keyboard only, dragging with mouse and touch, dropping files, 320 px and 200% zoom.
- About 185 JPG and PNG images of all kinds (most from the PngSuite collection) looked the same in the PDF as the
  originals when compared as images. Ghostscript draws them the same way, and Firefox's PDF reader opened one.
  Damaged images are refused, except a JPG with its end missing: that one is kept, with a warning. None of the PDFs
  had the place, camera or other hidden data that was in the photos.
- Images and size: 60 photos of 12 megapixels (270 MB) opened in 9 seconds, and the PDF was made at once. It used
  about 440 MB of memory. A 12-megapixel PNG takes 1 to 3 seconds.
- Moving Merge's list to `file-list.js` changed nothing on the Merge and Split screens: screenshots are identical.
- Images to PDF on the maintainer's Android phone, from the live site: photos from the gallery and straight from the
  camera, rotating, moving by dragging and with the arrows, the page sizes, 40 photos at once, and opening the PDF
  there. All fine.
- **Offline**, in both browsers, with a local server that behaves like GitHub Pages: with the server switched off, the
  app opens in a new tab and all three tools work, also in Arabic. The first visit downloads nothing twice (about
  450 KB compressed, together with the copy).
- **New versions**, in both: offered in the footer, not while files are open, and other tabs keep their files. Closing
  the app everywhere is enough too. A half-finished release isn't saved. The copies of other projects stay.
- With storage blocked (Brave), and opened from the folder (both), all three tools still work.
- Offline on the maintainer's Android phone, from the live site, in airplane mode: works.
- **Installing** doesn't work on that phone yet. Brave asks, says "Installing PDF Toolbox", and then no icon appears.
  Others report the same for other sites, where Android's "Home screen shortcuts" permission for Brave was off. Not
  confirmed here yet. On the laptop, Brave finds nothing missing in the app.
- Not tested: iPhone and Safari, screen readers, keyboard use in Firefox, much
  larger files on a phone. The Arabic looked fine to the maintainer before Images to PDF was added; the full wording
  review is still to do, before the first release.

**Next step:** find out why installing fails on the Android phone (the permission, another site, Chrome). Then the first
release (step 7 below), which starts with the review of the Arabic wording.

Keep this section current: what changed, what was tested and where, and the next step.

## What this is

**PDF Toolbox**: everyday PDF jobs in the browser, without uploading the file anywhere. It's for
people who would otherwise send contracts, IDs or certificates to an unknown website. It also
saves the upload, which matters on a slow connection.

## Features and limits

**First version**

- **Merge**: add several PDFs, put them in order, download one PDF.
- **Split**: keep page ranges such as `1-3, 5, 8-10`, as one PDF or as one PDF per range in a ZIP.
- **Images to PDF**: turn JPG and PNG images into one PDF, one image per page. Images can be put in order and
  rotated, and the page is A4, Letter or the shape of the image.

**Later, one at a time:** rotate pages, delete or reorder pages, PDF to images, page numbers,
watermark, metadata remover.

**Not for now:** PDF to Word, heavy compression.

**Limits to expect** (check each one while building, and tell the user in plain words):

- Files are held in memory, about three times their size (less than twice for images), so very large PDFs may
  fail, especially on phones.
- Password-protected PDFs need the password. Both tools ask for it, and the result has no password.
- Changing a signed PDF breaks its digital signature. Both tools say so, and keep only the signature's look.
- Merge and Split keep bookmarks, links between pages, form fields and layers. They drop attached files (and
  say so), and also page labels, scripts and accessibility tags (they don't say so).
- A damaged PDF may open with pages missing. Both tools warn when they can tell.
- In one PDF, Split has each page once, even if it was typed twice (and says so).
- Images to PDF keeps the images as they are, so the PDF is about as large as they are together.
- Images to PDF takes JPG and PNG only. For HEIC (iPhone), WebP and others it names the kind and says to save it as
  JPG or PNG first. iPhones should turn HEIC into JPG by themselves when a page asks for JPG: not tested.

## Planned order

1. **Visual directions**: done, "Page strip" chosen.
2. **Page shell**: layout, language switch, light and dark mode, test page. Done.
3. **Merge**: done.
4. **Split**: done.
5. **Images to PDF**: done.
6. **Offline and install**: built. Installing on a phone still has to be tried.
7. **First release**: update the README, publish, then test the live site on a real phone.
8. **Later tools**, one at a time, in the order listed above.

## Technical notes

- **PDF library, recommended: [`@cantoo/pdf-lib`](https://www.npmjs.com/package/@cantoo/pdf-lib)**
  2.11.1 (MIT, 602 KB minified, released 2026-09-15). It's a maintained fork of `pdf-lib`, whose
  last release (1.17.1, 513 KB) was in November 2021. It opens password-protected PDFs when given the
  password.
- **Don't use its `copyPages()`**: it breaks links between pages and leaves hidden copies of pages in the
  file. `buildPdf()` in `pdf-work.js` does it right, using one internal part of the library
  (`traversedObjects`). Run the tests after any update of the library.
- **Split must leave nothing behind.** Many programs give all pages one shared list of images, and links or
  form fields can lead to any page, so a plain copy of one page can hide the whole file in it. `buildPdf()`
  marks what to leave out and gives each page its own list. The test "nothing of the other pages is left in
  the file" checks it. Two exceptions, so don't promise more: the names of all layers stay, and a page whose
  drawing instructions can't be read keeps its whole list, to be safe.
- **Images to PDF doesn't use the PDF library.** `image-work.js` writes the PDF itself: it's simple when every page
  is one picture, saves loading 617 KB, and uses far less memory. JPG data goes in as it is, and so does that of
  most PNGs. The file is a `Blob` made of the pictures' own Blobs, so nothing is copied.
- **Photos hide data**: place, time, camera, a small preview (which can show what was cut off), even a video after the
  picture. `openJpg()` keeps only what is needed to draw the picture, and the color profile. Phones also store how to
  turn the photo there, which PDF viewers ignore, so the PDF turns it itself.
- **See-through PNGs are put on white**, so that what they hide isn't in the PDF.
- **Never read pixels from a canvas** for a result: Brave changes them slightly, and Firefox can too, against tracking.
  Showing a canvas is fine.
- Firefox can't decode a JPG from a `Blob` of several parts with `createImageBitmap()`. `join()` makes it one.
- **ZIP:** `fflate` 0.8.4, loaded only when Split makes several PDFs.
- When saving, pass `updateFieldAppearances: false`, or the library redraws form fields in a font
  without Arabic.
- **Showing pages** (thumbnails, PDF to images) needs Mozilla's `pdfjs-dist` (6.5.438, Apache-2.0).
  It's about 1.7 MB in two files and only ships as ES modules, so it needs the `Blob` URL method
  described below to work from disk. Its worker is a module too, which Chromium blocks there, so test
  that part first. Leave it out until a tool needs it, and load it only when that tool opens.
- **Structure:** one page, with a link per tool such as `#merge`. The PDF library loads when a tool
  first needs it, so the first screen stays fast. Beside the files all family projects have:
  `pdf-work.js` opens, joins and splits PDFs and `image-work.js` reads images and makes a PDF of them, both without
  interface code. Each tool's screen has its own file (`merge.js`, `split.js`, `images.js`), `shared.js` has what
  the screens have in common (sheets, file, password, messages), `file-list.js` is the list of files that Merge and
  Images to PDF share, and `test-files/` holds small samples for the tests. `offline.js` is the page's side of
  `sw.js`: the new version message and the install button.
- **Arabic page numbers and watermarks** need care: the built-in PDF fonts have no Arabic, and a
  font alone doesn't join or order the letters. Drawing the text as an image is the simple way.
- **Metadata remover:** the library writes its own metadata when saving, so check the saved file.

## Open questions

- Arabic wording: drafts are in `app.js`. They need a review before the first release.

**Decided:**

- No page thumbnails in the first version (1.7 MB). The page strip is enough.
- Split gives one PDF by default, and one PDF per range in a ZIP as an option.
- Images to PDF makes A4 pages by default, with Letter and "same shape as the image" as options. Wide images get a
  wide page. Small images aren't blown up. "Same shape" is about as wide as A4, so long screenshots stay readable.

## Rules

These hold for every feature, and win over any other advice, including the rest of this file.

- **Plain HTML, CSS and JavaScript, with no build step.** No framework, no `npm install`.
- **No backend, external APIs or CDNs.** The page makes no requests to other sites.
- **Libraries and fonts are included in `lib/`, with their licenses.** Check the license before
  adding one, and prefer small libraries.
- **Files and data never leave the device.**
- **No sign-ups, tracking, analytics or ads.**
- **Open source**, MIT license.
- **Works in modern browsers, on phones and laptops.**
- **Works offline**, both after the first visit to the site and from downloaded files by opening
  `index.html`. The site can also be installed (PWA).
- **English and Arabic**, with a language switch and a proper right-to-left layout.
- **Clean, attractive and easy for most people to use.** Follow good UI/UX practice and WCAG 2.2 AA
  accessibility, in light and dark mode.
- **Hosted on GitHub Pages** at `https://haythamkhalil.dev/pdf-toolbox/`. Use relative paths, and don't
  add a `CNAME` file: the domain is set elsewhere.
- **The origin is shared** with the other sites on haythamkhalil.dev. Prefix every cache and storage
  name with `pdf-toolbox-`, and never clear another project's data.
- **Never claim a feature works before it has been tested**, in the README, the interface or a
  commit message.

## The family

Six small tools that should feel like one: `pdf-toolbox`, `image-toolkit`, `qr-generator`,
`hash-password-tools`, `rtl-text-tools` and `dev-tools`. Each repo works alone and never loads
anything from another. All six started from the same page shell, fonts and colors, copied into each
repo. Keep those shared parts as they are, so the tools stay alike.

[Contact Card Builder](https://github.com/haythamkhalil-dev/contact-card-builder) is an older sibling
on the same origin, with its own look. Its storage keys start with `ccb-`.

## Design

Load the `frontend-design` skill before any interface work (Anthropic's plugin for Claude Code). To
install it: `/plugin install frontend-design@claude-plugins-official`, then `/reload-plugins`.

**The family look is "Page strip"**, chosen on 2026-12-23 from three directions.

- **Main idea: show the result first, then the controls.** Merge draws every page of
  the finished PDF as a small sheet at the top, grouped by file. Under each group is a line with the
  file's number and its page range ("2 pages 7–8"). The file list and buttons come below. Files alternate
  between solid and soft sheets, and always have a number. Long PDFs are
  shortened: the first pages, a count such as "+109", and the last page. One file gets up to 12 sheets and
  all files together about 48 (`planStrip` in `shared.js`). A locked file is one dashed sheet.
- **In Split** the strip shows the pages being kept, with their page numbers in the original, and follows the
  typing. Before anything is typed, the whole file shows as empty outlines. One PDF is all solid. Separate PDFs
  alternate and have numbers, like files in Merge. Up to 8 groups are drawn, so the field stays in place on phones.
- **In Images to PDF** the sheets are larger and white, with the picture on them as in the PDF, also in dark mode.
  Each has its page number, and there is no soft color. Up to 12 are drawn. The page size is right below them,
  because it changes them.
- **The result is the only decoration.** Everything around it stays quiet: no gradients or shadows.
- **Colors** are the tokens at the top of `style.css`. Purple (light mode) or lilac (dark mode) is the
  only accent. Don't swap them: purple on dark (2.6:1) and lilac on light (2.3:1) are too faint.
- **Light and dark** follow the device. There is no switch.
- **Type:** IBM Plex Sans and IBM Plex Sans Arabic, which are made to match. Weights 400 and 600 only.
- **Shapes:** white (or dark gray) lists on the page background, 6 px corners, a dashed outline for
  empty areas. The main button is filled, the second one is outlined.

**Easy to use**

- The first screen is the tool itself, ready to use. Sensible defaults, so most people can ignore the
  options.
- One main button per screen, named for what it does ("Merge PDFs", not "Submit").
- Errors say what happened and what to do next. Empty areas say how to start.
- Show progress for anything longer than about a second. Motion only answers a user's action.

**Accessibility**, in both languages and in both light and dark mode

- Text contrast is at least 4.5:1; large text, icons and control borders at least 3:1.
- Everything works by keyboard, focus is always visible, and nothing covers it.
- Tap targets are at least 24×24 CSS px; aim for 44×44 for main controls on phones.
- Anything done by dragging also has a button (choose a file, move up, move down).
- Every field has a visible label. Never use color alone to show a state.
- Announce results and errors to screen readers.
- The layout holds at 320 px wide and at 200% zoom. Respect `prefers-reduced-motion`.

**Arabic and right-to-left**

- Use logical CSS (`margin-inline-start`), never left/right.
- Keep all interface text in the `TEXT` table in `app.js`, always in both languages.
- Mirror arrows that mean back or forward. Don't mirror logos, checkmarks or media icons.
- Keep file names, links, code and hashes left-to-right inside Arabic text (`<bdi>` or `dir="ltr"`).
  Give the user's own text `dir="auto"`. Use the digits 0–9 in both languages.
- No letter-spacing on Arabic: it breaks the joined letters.

## Technical notes for the whole family

```
index.html            # markup
style.css             # styles, with the color and size tokens at the top
app.js                # logic and the English/Arabic text table
tests.html, tests.js  # tests that run in the browser
favicon.svg           # the tab icon
lib/                  # libraries and fonts, their licenses, and a README
sw.js, offline.js     # offline use: the service worker, and the page's side of it
manifest.webmanifest  # name, icons and colors for installing
icons/                # the icons for installing, made from icon.svg
```

**Code**

- 2-space indentation. Clear, readable code over clever code.
- Pin each library to an exact version, and record it in `lib/README.md`. Don't edit library files.
- One commit per small, tested step, with a short message such as `feat: add the language switch`.

**The security policy** in `index.html` makes the browser block all outside requests. It is strict, so
some features need one more source. Add only what is needed: `img-src blob:` to preview a user's
image, `manifest-src 'self'` for the manifest, `worker-src` for workers. Keep `connect-src 'none'`
unless the page must fetch its own files.

**Opening `index.html` directly.** Checked on 2026-12-23 in Brave (Chromium 159) and Firefox 162:

- These work in both: classic `<script>` files, local fonts, `localStorage`, `crypto.subtle`.
- Chromium **blocks** ES module files and normal worker files, so use classic scripts.
- If a library only ships as a module, keep its code as text in a classic script, make a `Blob` URL
  from it and `import()` that (needs `script-src blob:`). This worked in both. So did a classic worker
  from a `Blob` URL, but Chromium blocks a *module* worker from one.
- Service workers don't run from disk, so register one only when the address starts with `http`.

**Storage and caches on the shared origin**

- Use names like `pdf-toolbox-lang`, and `pdf-toolbox-` with the version for the offline copy. Never call `localStorage.clear()`.
- The service worker deletes only old caches that start with `pdf-toolbox-`.
- Read with `caches.open(name)` and then `match()`. A plain `caches.match()` searches every
  project's caches.
- Other pages on the origin can read this storage, so never save anything sensitive.
- Everything must still work when storage is blocked.

**Offline and install**

- A small hand-written service worker, with no library. It saves all files in `FILES` and answers from that copy
  first, so a page opens with files of one version. One exception: a tab that is still open when another tab takes
  the new version gets its PDF library from the new copy.
- **After changing any file of the app, change `VERSION` in `sw.js`**, or people keep the old version. It's a
  fingerprint of the files: `tests.html` fails when it's wrong, and says what to write. The service worker checks it
  too, because GitHub Pages can give old files for some minutes after a push. Then it tries again on the next visit.
- A new file of the app goes into `FILES` too. A test checks that.
- A new version is offered in the footer ("Reload"), but never while a tool has files open: every tool reports that with
  `App.setInUse()`. Otherwise the new version starts once the app was closed everywhere.
- **`http://localhost:8001` has no offline copy**, so that changes show at once. `http://127.0.0.1:8001` has one, like
  the live site. Use that to test this part. `tests.html` turns the copy off first.
- In the manifest, use `"start_url": "./"` and `"scope": "./"`. Arabic names are in it as `name_localized` (Chromium
  148 and later). They follow the language of the browser, not the switch on the page.
- The install button only shows in Chromium browsers, which tell the page that it can be installed.
- From disk, Chromium's console says that the manifest was blocked. That changes nothing.

**Running and testing**

- To use the app, open `index.html`. To run the tests, serve the folder with
  `python3 -m http.server 8001` and open `http://localhost:8001/tests.html`. Each family project
  has its own port, so one project's service worker can't take over another's page.
- Before a commit, all tests must pass. Add tests along with new logic.
- Check interface changes in a Chromium browser and in Firefox: both languages, light and dark,
  phone and laptop widths, keyboard only, and opened from disk.
- A phone opening a laptop's `http://` address gets no service worker and no `crypto.subtle`,
  because those need HTTPS or localhost. Test them on the published site.
- Safari and iPhone count as untested until someone tries them on a real device.
