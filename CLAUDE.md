# CLAUDE.md

Guidance for working in this repo, and the plan for it. Read this first.

## Status

**2026-12-27, later: version 1.8.1** is on the live site. **Images to PDF takes WebP images**, without going through Resize images first. It's an improvement of a
tool, so it isn't 1.9, as the maintainer decided. They tested it on the phone and reviewed its Arabic (four texts, none changed): all fine. The tag is `v1.8.1`, on the
commit "docs: version 1.8.1". Also new: the buttons of a row, such as those for the page size, are equally wide, as the maintainer asked after that test. Also fixed: Resize images
refused a moving WebP that has to be turned, as damaged. And large PNGs with see-through parts freeze the page for less time.

**2026-12-27: version 1.8** is on the live site, with an eleventh tool: **Password**. It puts a password on a PDF (AES-256), and changes or removes one
that the user knows. The maintainer tested it on the phone and reviewed its Arabic (two texts changed): all fine, except that nobody could see the warning
about easy passwords there. It was only in the colored area, which is out of sight with the keyboard open. Now it's right under the field. The tag is
`v1.8.0`, on the commit "docs: version 1.8". Also fixed, in all PDF tools: locked PDFs from newer programs lost their title and author, and File details
didn't show them.

**2026-12-26, night: version 1.7** is on the live site. There is no new tool in it: the whole project was gone through and tested again, which gave some
fixes and two additions. The maintainer tested it on the phone and reviewed the six new Arabic texts: all fine, none changed. The tag is
`v1.7.0`, on the commit "docs: version 1.7".

- New: in **Split**, every page can become a PDF of its own, without typing anything ("Save the pages in"). A finished file has a
  **"Share"** button where the device can share it.
- Fixed: the buttons of Pages worked while the PDF was saved, so a page deleted in that moment was still in the file. Two page numbers on top of
  each other when a PDF uses one page twice. "Stop" did nothing while a single page was drawn. Pulling the page down on a phone reloads
  it, and all open files were gone: that's switched off while files are open, and the browser asks before unsaved work is lost. On a slow
  connection, the chosen link at the top could be cut off after switching to Arabic, because its font arrives later.
- Faster: merging 300 small files took 6.7 seconds, and now 0.3. 1,500 pages as 1,500 PDFs take 2 seconds instead of 33.

**2026-12-26: version 1.6** is on the live site, with a tenth tool, the last planned one: **Watermark**. It writes a text across the pages of a
PDF, once or repeated, in any language, and can turn the pages into images, so that it's harder to remove. The maintainer tested it on the
phone and reviewed its Arabic (one text changed, in both languages): all fine. The checkbox of Page numbers works on the phone too, and its
Arabic is fine. The tag is `v1.6.0`, on the commit "docs: version 1.6".

**2026-12-25, night: version 1.5** is on the live site, with a ninth tool: **Page numbers**. It puts numbers on the pages of a PDF, in six
styles, in English and Arabic. The maintainer tested it on the phone and reviewed its Arabic (two texts changed): all fine. After that, a
checkbox for the first page came in, as they asked, with two short new texts. The tag is `v1.5.0`, on the commit "docs: version 1.5".
Also new since version 1.4:

- The first visit is ready sooner. The buttons worked only after all 22 script files had loaded one after another, in Chromium
  browsers. Now they load side by side (`defer` in `index.html`).
- Compress PDF no longer freezes on a page that has a bracket too many in its drawing instructions.

**2026-12-25, evening: version 1.4** is on the live site, with an eighth tool: **Compress PDF**. It makes a PDF smaller in three
qualities, with the real size of each, and shows a piece of a page before and after. The maintainer tested it on the phone and reviewed
its Arabic: all fine, no text changed. The tag is `v1.4.0`, on the commit "docs: version 1.4". Also new: PDFs with very many objects are
saved much faster, in all tools.

**2026-12-25: version 1.3** is on the live site, with a seventh tool: **PDF to images**. Each page of a PDF becomes a JPG or PNG, in one
of three sizes, and several come as a ZIP. The maintainer tested it on the phone and reviewed its Arabic (one text changed): all fine.
The tag is `v1.3.0`, on the commit "docs: version 1.3". The new look below is also part of it.

**2026-12-24, late night: a new look**, after version 1.2. It's still "Page strip", in the brand's
colors, with a colored area for the title and the result, the icon at the top, a drawing for each tool on its first screen, and all
tool links in one line that can be swiped on phones. The tools work as before, and no text was changed. The maintainer uses it on the
phone, and all is fine.

**2026-12-24, night: version 1.2** is on the live site, with a sixth tool: **Pages** (rotate, delete and move the pages of a PDF, on
one screen). The maintainer tested it on the phone and reviewed its Arabic: all fine. The tag is `v1.2.0`, on the commit
"docs: version 1.2". Also new: Merge and Split leave out files that are attached to a single page.

**2026-12-24, evening: version 1.1**, with five tools: Merge, Split, Images to PDF, **Resize images** and
**File details** (for PDFs and photos), in English and Arabic, also offline. The maintainer tested all of it on the phone and
reviewed all the Arabic: all fine. The tag is `v1.1.0`, on the commit "docs: version 1.1".

**Version 1.0** came out the same day, with Merge, Split and Images to PDF, the new name and the new icon. Its tag is `v1.0.0`,
on the commit "docs: version 1.0" (`2f250ce`). New since then: Resize images, File details, and no leftovers of the old files in
the results of Merge and Split.

The app was called PDF Toolbox until that day. It's now **PDF & Image Toolbox**, because the tools planned for
`image-toolkit` are built here instead. That project had no tools yet, so there was nothing to move. The repo was renamed
from `pdf-toolbox` to `pdf-image-toolbox`, and the old site address no longer works.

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
  450 KB compressed, together with the copy; about 1.2 MB since Pages).
- **New versions**, in both: offered in the footer, not while files are open, and other tabs keep their files. Closing
  the app everywhere is enough too. A half-finished release isn't saved. The copies of other projects stay.
- With storage blocked (Brave), and opened from the folder (both), all three tools still work.
- Offline on the maintainer's Android phone, from the live site, in airplane mode: works.
- **Installing** on that phone, with Brave: works, after allowing "Home screen shortcuts" for Brave in the phone's
  settings. Without it, Brave says "Installing PDF Toolbox" and no icon appears. The page can't notice that, so the
  README has the tip. The installed app made an A4 PDF of two photos with the Wi-Fi off.
- **The new name** (2026-12-24): all 86 tests pass in both browsers. In Brave, the update from the version with the old
  name was offered and taken, removed the old copy, kept those of other projects, and works offline. The name fits at
  320 px in both languages.
- **The reviewed Arabic** (2026-12-24): all 86 tests pass in both browsers. The reviewed texts fit at 320 px in both languages
  (Brave), and the update from the version before was taken and works offline (Brave).
- The live site at the new address (2026-12-24): its files match the repo, and all 86 tests pass there in both browsers.
  In Brave, all three tools work there without internet, and opening it contacts no other site.
- **Version 1.0 on the maintainer's Android phone** (2026-12-24, Brave), at the new address: installing it with the new
  name and icon, all three tools, airplane mode, and the three screens in Arabic. All fine.
- **Hidden data in Merge and Split** (2026-12-24): all 89 tests pass in both browsers. Files from ReportLab, Ghostscript,
  LibreOffice, ImageMagick and qpdf with photos full of data (RGB, gray, CMYK, progressive, with a video behind the
  picture): ExifTool finds nothing in the photos of the result, and all pages look exactly the same. So do those of 13
  real PDFs with 436 pages. It costs 0.6 seconds more for 15,000 pages, and 0.2 for 150 MB of photos.
- **Locked files from LibreOffice** (RC4 and AES-256, 300 pages): the text of the result is the same as with qpdf.
- **File details** (2026-12-24): all 107 tests pass in both browsers, and it works in both when opened from the folder. In
  Brave only: keyboard only, dropping files, 320 px and 200% zoom, light and dark, and the update from the version before,
  which then works offline.
- 38 PDFs went through it in both browsers, once with a new title and author, and once with everything removed. They came
  from LibreOffice, Ghostscript, ReportLab, ImageMagick, qpdf and other programs, or were made for this: all kinds of
  details, an old version inside the file, broken dates, broken XMP, locked, signed, a portfolio, XFA forms, tags. ExifTool,
  qpdf, Poppler and pikepdf found nothing of what was removed. Pages and texts were the same as before, except for the
  paper clips of removed files. Tags, page labels, form fields, layers and files that weren't ticked were still there.
- File details and size: 155 MB opened in 0.6 seconds and was saved in 2, with about 640 MB of memory more. 15,000 pages took
  2 and 11 seconds, with the page frozen for up to 0.8 seconds.
- The live site with File details (2026-12-24): its files match the repo, and all tests pass there in both browsers.
- Moving Split's screen to `one-file.js` changed nothing: screenshots of Merge, Split and Images to PDF are identical.
- **File details on the maintainer's Android phone** (2026-12-24), from the live site: all fine. Merge and Split, whose code
  changed too, were part of the same round.
- **File details for photos** (2026-12-24, on the laptop): all 126 tests pass in both browsers, and it works in both when
  opened from the folder. In Brave only: keyboard only, dropping files, 320 px and 200% zoom, light and dark, and the update
  from the version before, which then works offline.
- 136 photos went through it in both browsers, which made identical files. 100 are samples from two projects on GitHub
  (`ianare/exif-samples` and Skia), with photos from 47 cameras and phones (1998 to 2023). The others were filled with hidden
  data by ExifTool. In the new ones, ExifTool found nothing but colors, the way to turn them and the HDR layer. Pillow and
  ImageMagick saw the same pixels, and both browsers showed them exactly as before. The places were the same as ExifTool says.
- The ZIP with 126 photos opens in unzip, 7-Zip, BusyBox and Python. 60 photos of 12 megapixels (146 MB) opened in 7 seconds
  and were saved in 1, without freezing the page. It used about 470 MB of memory more, over half of it in the browser itself.
- The shared code changed: screenshots of Merge, Split and Images to PDF are identical, and 24 PDFs gave the same results in
  File details as with the version before. Photos inside PDFs now show names, texts and places from XMP and IPTC too.
- The live site with photos in File details (2026-12-24): its files match the repo, and all 126 tests pass there in both
  browsers. In Brave, photos also work there without internet, and it contacts no other site.
- **File details for photos on the maintainer's Android phone** (2026-12-24), from the live site: the button offers the camera
  or "Files", and through "Files" the place was shown. The new photos, from a ZIP unpacked there, were the right way up, and
  the gallery showed no place in them. PDFs and photos chosen together, a PDF alone, Split with a ZIP, Arabic, and airplane mode:
  all fine.
- **Resize images** (2026-12-24, on the laptop): all 143 tests pass in both browsers, and it works in both when opened from the
  folder. In Brave only: keyboard only, dropping files, 320 px and 200% zoom, light and dark, changing the choices while images
  are being made, and the update from the version before, which then works offline.
- 150 images went through it: the photos used for File details, and WebP, GIF, BMP, AVIF and moving ones. Once in both
  browsers with the usual choices, and once each as PNG, WebP and small JPG in one of them. ExifTool found nothing hidden in
  the new ones, all were the right way up, and as PNG their colors were within 1.3 of 255 of a careful resize with Pillow.
- Resize and size: 60 photos of 12 megapixels (146 MB) took 12 seconds, with the page frozen for up to 0.1 seconds and about
  270 MB of memory more. One of 50 megapixels took less than a second. A PNG of 289 megapixels can be made smaller in both,
  and is too large for Brave in its full size, which it says.
- Firefox with `privacy.resistFingerprinting` on, which spoils all pictures: noticed, and no image is given out.
- The links at the top take two lines on all screens from 320 to 430 px, in both languages. Between 760 and 900 px the
  language switch would have moved below them, so they now get their own line up to 900 px.
- The shared code changed: screenshots of Merge, Split and Images to PDF are identical, except that sizes under 1 MB now show
  as KB everywhere ("814 KB" instead of "0.8 MB").
- The live site with Resize images (2026-12-24): its files match the repo, and all 143 tests pass there in both browsers. In
  Brave, the tool also works there without internet, and it contacts no other site.
- **Resize images on the maintainer's Android phone** (2026-12-24), from the live site: photos from the gallery and the camera, all
  the choices, a typed size, one image and a ZIP, screenshots, about 20 photos at once, Arabic, airplane mode, and the links at
  the top. All fine.
- **Pages** (2026-12-24, on the laptop): all 160 tests pass in both browsers, and it works in both when opened from the folder. In
  Brave only: keyboard only, dragging with mouse and touch, dropping a file, 320 px and 200% zoom, light and dark, and the update
  from version 1.1, which then works offline.
- 38 PDFs went through it in both browsers, with pages turned, deleted and moved at random: real manuals and forms, scans, locked,
  signed, with layers and forms, and files made for this. Every page looks exactly like the original with Poppler, and every angle is
  right. Its pictures of the pages were compared with Poppler too.
- Pages and size: 1,252 pages opened in 0.4 seconds, and 40 color scans (50 MB) in 0.3, with pictures after 0.5 seconds. Going
  through all of them took about 350 MB of memory more. With the processor slowed down 4 times: 1 second. 15,000 pages work, but use about 1.4 GB more, and the
  page is frozen for up to 1 second.
- The live site with Pages (2026-12-24): its files match the repo, and all 160 tests pass there in both browsers. In Brave, the tool also
  works there without internet, and it contacts no other site.
- Merge and Split copied files that are attached to a single page, although they say that attached files are left out. Fixed.
- The shared code changed: screenshots of Merge, Split and Images to PDF are identical, except for the links at the top. Those are
  closer together on phones, so that six of them still fit in two lines from 320 px on.
- **Pages on the maintainer's Android phone** (2026-12-24), from the live site: the pictures, also when scrolling quickly, selecting,
  rotating, deleting and undoing, dragging a page by holding it, also to the bottom edge, typing a place, saving and opening the new
  PDF, a PDF with 1,252 pages, Arabic, and airplane mode. All fine.
- **The new look** (2026-12-24, on the laptop): all 162 tests pass in both browsers, and it works in both when opened from the folder. In
  Brave only: keyboard only, dragging with mouse and touch, dropping files, 320 px and 200% zoom, light and dark, both languages, and the
  update from version 1.2, which then works offline. Also looked at: locked files, a wrong password, 13 files, mistakes in the fields.
- The live site with the new look (2026-12-24): its files match the repo, and all 162 tests pass there in both browsers. In Brave, merging
  also works there without internet, and it contacts no other site.
- **The new look on the maintainer's Android phone** (2026-12-25), from the live site: everything works well.
- **PDF to images** (2026-12-25, on the laptop): all 178 tests pass in both browsers, and it works in both when opened from the folder.
  In Brave only: keyboard only, dropping a file, stopping, 320 px and 200% zoom, light and dark, both languages, and the update from
  the version before, which then works offline.
- 47 PDFs went through it in both browsers, up to 10 pages each: real manuals and forms, scans with 35 million pixels, locked, signed,
  with layers, and files made for this. The images look like the pages that Poppler draws, except for shades in CMYK photos and
  letters of fonts that aren't in the PDF. ExifTool found nothing hidden in them.
- PDF to images and size: 300 pages of text took 33 seconds in the usual size, about 0.11 seconds each, with the page frozen for less
  than 0.1 seconds and about 450 MB of memory more. A PDF with 15,000 pages opened in 2 seconds. In a tab in the background it goes on,
  but takes about twice as long.
- The shared code changed: screenshots of Merge, Split, Images to PDF and File details are identical. In Pages, the text on the small
  pictures is smoothed in gray now, not in colors.
- The live site with PDF to images (2026-12-25): its files match the repo, and all 178 tests pass there in both browsers. In Brave, the
  tool also works there without internet, and it contacts no other site.
- **PDF to images on the maintainer's Android phone** (2026-12-25), from the live site: everything works well.
- **How much smaller PDFs get** (2026-12-25), measured on about 90 files before Compress PDF was designed. At the medium level: scans in
  color and gray with 300 dots per inch keep 15 to 20% of their size, those with 200 dots about half, phone photos of paper 6%, a report
  with photos 2%. PDFs that are mostly text keep 80 to 100%, and a few 40 to 60%, because their fonts weren't packed. Fax and JBIG2 scans
  stay as they are.
- **Compress PDF** (2026-12-25, on the laptop): all 199 tests pass in both browsers, and it works in both when opened from the folder.
  In Brave only: keyboard only, dropping a file, choosing another file during the work, 320 px and 200% zoom, light and dark, both
  languages, and the update from version 1.3, which then works offline. 27 mistakes were put into the code on purpose, and the tests
  noticed all of them.
- 135 PDFs went through it in both browsers, at all three levels: real scans, manuals and forms, locked, signed, with tags, layers and
  attached files, and files made for this, with images turned, mirrored, see-through and in unusual colors. qpdf finds no mistakes in
  the new ones that weren't in the old ones. They have the same pages and the same text, and look the same with Poppler, only less
  sharp at the low level. ExifTool found nothing hidden in the photos.
- Compress PDF and size, all three levels together: 40 phone photos (164 MB) took 13 to 17 seconds and about 730 MB of memory more, and
  60 gray scans (83 MB) 20 seconds. A real manual with 342 screenshots (47 MB) took 40 seconds and became 15 MB. 15,000 pages of text took 2
  seconds. The page was frozen for up to 0.7 seconds, and for 1.2 with a single image of 81 million pixels.
- Saving a PDF with 65,000 objects took 30 seconds in every PDF tool, and now takes 0.6.
- The shared code changed: screenshots of Merge, Split, Images to PDF, Pages, Resize images and File details are identical, except for
  the links at the top, which now always have a line of their own.
- The live site with Compress PDF (2026-12-25): its files match the repo, and all 199 tests pass there in both browsers. In Brave, the
  tool also works there without internet, and it contacts no other site.
- **Compress PDF on the maintainer's Android phone** (2026-12-25), from the live site: everything works. A PDF with a password wasn't tried
  there, only on the laptop.
- **Loading side by side** (2026-12-25, on the laptop): all 200 tests pass in both browsers, it works in both when opened from the folder,
  and the update from version 1.4 was taken and works offline (Brave). On a slow line (120 KB/s, made by a slow local server), the buttons
  work after 1.6 seconds in Brave instead of 5.2. The page itself appears after 1.3 instead of 0.5. Firefox was at 1.6 all along.
- **Page numbers** (2026-12-25, on the laptop): all 221 tests pass in both browsers, and it works in both when opened from the folder. In
  Brave only: keyboard only, dropping a file, another file during the work, 320 px and 200% zoom, light and dark, both languages, and the
  update from version 1.4, which then works offline. 28 mistakes were put into the code on purpose, and the tests noticed all of them.
- 202 PDFs went through it in both browsers, which made identical files, with choices made at random: about 150 from the test collections of
  pdf.js and pypdf, locked, signed, with layers, forms and tags, and files made for this. 326 of their pages were compared with Poppler:
  each looks exactly as before, except for its number, which is in the right place, upright, and can be found as text. qpdf finds no
  mistakes in the new ones that weren't in the old ones.
- Page numbers and size: 1,252 pages took 1.5 seconds, 15,000 pages 8, with the page frozen for up to 0.5. 40 scans (145 MB) took 2 seconds,
  with the page frozen for up to 1 second and about 900 MB of memory more.
- The new reader of drawing instructions, which Compress PDF uses too, gives the same as the library's for 200 PDFs, up to 40 pages
  each. On two others, the library's never ended.
- The shared code changed: screenshots of Merge, Split, Images to PDF, Pages, Resize images and File details are identical.
- The live site with Page numbers (2026-12-25): its files match the repo, and all 221 tests pass there in both browsers. In Brave, the
  tool also works there without internet, and it contacts no other site. The buttons work after about 1 second on a first visit. Before
  the scripts loaded side by side, two such visits took 16 and 26 seconds on the same slow connection.
- **Page numbers on the maintainer's Android phone** (2026-12-25), from the live site: everything works. The checkbox came later.
- **The checkbox for the first page** (2026-12-25, on the laptop): all 222 tests pass in both browsers, and it works in both when opened from
  the folder. In Brave only: keyboard only, 320 px and 200% zoom, light and dark, both languages, and the update from the version before.
- The live site with version 1.5 (2026-12-25): its files match the repo, and all 222 tests pass there in both browsers. In Brave, Page numbers
  also works there without internet, and it contacts no other site.
- **The checkbox for the first page on the maintainer's Android phone** (2026-12-26), from the live site: works.
- **Watermark** (2026-12-26, on the laptop): all 239 tests pass in both browsers, and it works in both when opened from the folder. In Brave
  only: keyboard only, dropping a file, another file during the work, stopping, widths from 320 to 800 px and 200% zoom, light and dark, both
  languages, and the update from version 1.5, which then works offline. 36 mistakes were put into the code on purpose, and the tests
  noticed all of them, after 5 more checks.
- 222 PDFs went through it in both browsers, with choices made at random: about 150 from the test collections of pdf.js and pypdf, locked,
  signed, with layers, forms and tags, and files made for this. 306 of their pages were compared with Poppler: each looks as before, with the text
  where the app shows it, in the right color and strength. qpdf finds no mistakes in the new ones that weren't in the old ones.
- About 105 PDFs were also turned into images. The images look like the pages, except where pdf.js and Poppler draw a page differently
  anyway. In one PDF, made to do that (`issue22630` of pdf.js), the library that draws pages never ends, also in PDF to images.
- Watermark and size: 1,252 pages took 1.5 seconds, 15,000 pages 12, with the page frozen for up to 0.4. 40 scans (117 MB) took 2 seconds, with
  the page frozen for up to 0.8 seconds and about 690 MB of memory more. A page as an image has 300 to 600 KB.
- The shared code changed: screenshots of all other tools are identical, except for the links at the top and Brave's noise in new images.
- The live site with Watermark (2026-12-26): its files match the repo, and all 239 tests pass there in both browsers. In Brave, the tool also works
  there without internet, and it contacts no other site.
- **Watermark on the maintainer's Android phone** (2026-12-26), from the live site: everything works.
- The live site with version 1.6 (2026-12-26): its files match the repo, and all 239 tests pass there in both browsers. In Brave, Watermark also
  works there without internet, and it contacts no other site.
- **After version 1.6** (2026-12-26, on the laptop): all 247 tests pass in both browsers, and Split works in both when opened from the folder. In
  Brave only: keyboard only, 320 to 1100 px, light and dark, both languages, and the update from version 1.6, which then works offline. The
  new tests for the mistakes fail with the code of version 1.6.
- 159 PDFs, most of them from the test collections of pdf.js and pypdf, went through opening, splitting, merging and page numbers with the old and
  the new code: the results are the same bytes, except for the PDF that uses a page twice.
- Passwords in Arabic and with accents, and the owner's password, open files. Empty, cut off and wrong files are refused with the right words.
- axe, a program that checks accessibility, went through all ten tools, empty and with files, in both languages, light and dark. It found
  one small mistake, which is fixed: the lists of errors had a role that lists can't have.
- The shared code changed: screenshots of all other tools are identical.
- On the laptop, "Share" was only tested with a made-up sharing function, because there is no real one.
- The live site with all of this (2026-12-26): its files match the repo, and all 247 tests pass there in both browsers. In Brave, Split also works there
  without internet, and it contacts no other site.
- **Version 1.7 on the maintainer's Android phone** (2026-12-26), from the live site: sharing a finished PDF, a PDF of every page in Split, and pulling the
  page down while a file is open. All works.
- **Password** (2026-12-26, on the laptop): all 265 tests pass in both browsers, and it works in both when opened from the folder. In Brave only:
  keyboard only, dropping a file, another file during the work, widths from 320 to 1100 px and 200% zoom, light and dark, both languages, and the
  update from version 1.7, which then works offline. 50 mistakes were put into the code on purpose, and the tests noticed all of them, after
  5 more checks.
- 174 PDFs were locked with six different passwords, also in Arabic, and unlocked again, in both browsers. About 150 are from the test collections
  of pdf.js and pypdf, the others were locked in other ways, signed, with attached files, or made for this. qpdf, Poppler, Ghostscript and pikepdf
  open them with the password only, and find the same contents. Up to three pages of each look exactly as before. Nothing in the files
  can be read without the password. qpdf can't open two of them, and it can't open the originals either.
- Password and size: 15,000 pages took 2.4 seconds, and 163 MB of photos 2.6, with the page frozen for up to 0.9 and about 860 MB of memory more.
- Not tested: the new PDFs in Adobe Reader, on iPhone and in the viewers of phones.
- **Locked files are read right** (2026-12-26): files that qpdf locked in seven ways keep their title and author now, and four of them didn't before.
  Opening, splitting, merging and page numbers give the same bytes as version 1.7 for 158 of 159 PDFs. The other one is locked, and keeps its title now.
- The shared code changed: screenshots of all other tools are identical, except for the links at the top. axe found no mistakes in the eleven tools,
  only false alarms about links that are scrolled out of sight.
- The live site with Password (2026-12-26): its files match the repo, and all 265 tests pass there in both browsers. In Brave, the tool also works there
  without internet, and it contacts no other site.
- **Password on the maintainer's Android phone** (2026-12-26), from the live site: locking a PDF and opening it in another app, a suggested password, two
  different passwords, removing and changing a password, sharing, Arabic, and airplane mode. All fine, apart from the warning about easy passwords.
- **The warning under the field** (2026-12-27, on the laptop): all 266 tests pass in both browsers. In Brave, with a screen as small as a phone leaves it when
  the keyboard is open, it's in sight for "meow", "meow2026" and "Ramadan2026", typed once, twice or shown. "Remove it" and "Change it" are equally wide now.
- The live site with version 1.8 (2026-12-27): its files match the repo, and all 266 tests pass there in both browsers. In Brave, Password also works there
  without internet, and it contacts no other site.
- **The warning under the field on the maintainer's Android phone and laptop** (2026-12-27), from the live site: it shows as it should, and its Arabic is fine.
- **WebP images in Images to PDF** (2026-12-27, on the laptop): all 274 tests pass in both browsers, and it works in both when opened from the folder. In
  Brave only: keyboard only, dropping files, pressing the button while images are still opening, 320 px and 200% zoom, light and dark, both languages, and the update from
  version 1.8, which then works offline. 29 mistakes were put into the code on purpose, and the tests noticed all of them, after 2 more checks.
- 217 WebPs went through it in both browsers: 155 from the test collections of Google (libwebp) and Skia, and the others made for this, with color profiles, places,
  moving, see-through, turned, 1 pixel large and 16,383 pixels long. Compared with Pillow and Poppler, the pages have the right pixels, colors and angle.
  Pictures saved without loss are exact. ExifTool found nothing hidden, and qpdf no mistakes. Four damaged files are refused. One file, broken on purpose
  (`bad_palette_index`), has white pixels in Brave where Pillow has black ones.
- WebP and size: 40 photos of 12 megapixels (89 MB) took 51 seconds in Brave, 1.3 each, with the page frozen for up to 0.3 seconds and about 450 MB of memory more. The
  PDF had 205 MB. One of 12 megapixels that was saved without loss took 5.6 seconds.
- Firefox with `privacy.resistFingerprinting` on: noticed, and no WebP is added.
- The shared code changed: screenshots of all other tools are identical, and JPG and PNG images give the same bytes as in version 1.8.
- The live site with WebP in Images to PDF (2026-12-27): its files match the repo, and all 274 tests pass there in both browsers. In Brave, it also works there
  without internet, and it contacts no other site.
- **WebP in Images to PDF on the maintainer's Android phone** (2026-12-27), from the live site: works.
- **Buttons of the same width** (2026-12-27, on the laptop): all 275 tests pass in both browsers. In Brave, the rows in Images to PDF, Split and Password were measured in both languages
  from 320 to 1100 px: equal, no text cut off, and on the usual widths of phones nothing moves when another one is chosen. Screenshots of the other tools are identical to version 1.8. The update
  from version 1.8 was taken and works offline.
- The live site with version 1.8.1 (2026-12-27): its files match the repo, and all 275 tests pass there in both browsers. In Brave, WebP in Images to PDF also works
  there without internet, and it contacts no other site.
- **The buttons of the same width on the maintainer's Android phone** (2026-12-27), from the live site: fine.
- Not tested: the new look with the high contrast colors of Windows, iPhone and Safari, screen readers, keyboard
  use in Firefox, much larger files on a phone, HDR photos on an HDR screen, the note about a wiped place on a phone.

**Next step:** nothing is open. Idea: testing with a screen reader. "Open with" was looked at and skipped (see Decided).

Keep this section current: what changed, what was tested and where, and the next step.

## What this is

**PDF & Image Toolbox**: everyday jobs with PDFs and images in the browser, without uploading the file anywhere. It's
for people who would otherwise send contracts, IDs, certificates or photos to an unknown website. It also
saves the upload, which matters on a slow connection.

## Features and limits

**First version**

- **Merge**: add several PDFs, put them in order, download one PDF.
- **Split**: keep page ranges such as `1-3, 5, 8-10`, as one PDF, or as one PDF per range or per page in a ZIP.
- **Images to PDF**: turn JPG, PNG and WebP images into one PDF, one image per page. Images can be put in order and
  rotated, and the page is A4, Letter or the shape of the image.

- **File details**: see what a file says about itself, change it, or remove it (after version 1.0).
  For PDFs: title, author, subject, keywords, the program it was written with, the program that made the PDF, and the dates. All of
  them can be changed, one by one or removed all at once. Below that, what else is in the file: extra entries from
  programs such as Word, names on comments, hidden data in photos, attached files, data that programs left on pages.
- **File details for photos**, on the same screen: JPG and PNG. It shows the place, time, camera, names and texts, and
  removes them all. The picture itself stays exactly the same. Several at once, as a ZIP.

- **Resize images** (planned for `image-toolkit` before): change the size, the quality and the format (JPG, PNG, WebP)
  on one screen, and see the size before and after. Several at once, as a ZIP. It opens JPG, PNG, WebP, GIF, BMP and AVIF.

- **Pages**: see the pages of a PDF, and rotate, delete or move them, one or many at once, with "Undo" for every step.

- **PDF to images**: turn all pages or some of them into JPG or PNG, small, medium or large enough for printing. One page comes as an
  image, several as a ZIP.

- **Compress PDF**: make a PDF smaller. All three qualities are made at once, with their real sizes, and a piece of a page shows
  before and after.

- **Page numbers**: put a number on every page of a PDF or only on some, in one of six places, three sizes and six styles, in English and
  Arabic, starting with any number. It warns when something is in that place already.

- **Watermark**: write a text across all pages of a PDF or only some, once from corner to corner or repeated, in three sizes, colors and
  strengths, in any language. A real page shows it while typing. If wanted, the pages become images, so that it's harder to remove.

- **Password**: lock a PDF with a password, typed twice, shown or suggested by the app. A PDF that has one can also lose it or get another one.

**Not for now:** PDF to Word.

**Limits to expect** (check each one while building, and tell the user in plain words):

- Files are held in memory, about three times their size (four in File details, less than twice for images), so very
  large PDFs may fail, especially on phones.
- Password-protected PDFs need the password. All PDF tools ask for it, and the result has no password, unless Password gives it a new one.
- Password uses AES-256, which programs know since about 2010. A weak password can be guessed, so it says so, but never says that one is
  safe. It keeps and drops the same as Page numbers. A PDF can also ask not to be printed or copied, but many programs ignore
  that, so it isn't offered.
- Changing a signed PDF breaks its digital signature. All PDF tools say so, and keep only the signature's look.
- Merge, Split and Pages keep bookmarks, links between pages, form fields and layers. They drop attached files (and
  say so), and also page labels, scripts and accessibility tags (they don't say so). A paper clip on a page stays, with its file.
- Pages shows small pictures. Text in fonts that aren't in the PDF can look different there, and Chinese, Japanese or Korean text in
  such fonts can be missing. In the new PDF nothing changes. In PDF to images the same is true for the result, so it says when such
  text is missing. When a PDF can't be drawn, or the browser is too old for it, each
  sheet has its number instead, and it says so.
- A damaged PDF may open with pages missing. All PDF tools warn when they can tell.
- Compress PDF only makes photos and scans a lot smaller. Images in the colors for printing (CMYK), JPEG 2000 images, images with a
  see-through color or in a pattern, and black and white scans stay as they are. It says why a PDF doesn't get much smaller, and offers
  no download when nothing is gained. Attached files, tags, page labels, scripts, title and author stay.
- File details always drops the second list of details (XMP), and with it the marks for archives (PDF/A) and accessibility
  (PDF/UA). So does Compress PDF. Both say so. The accessibility tags themselves stay.
- Photos in File details keep their color profile, which can name a screen or a program. An HDR layer that is written in an
  unknown way, or doesn't fit the photo, is dropped, and it says so. Photos to look around in (360°) become flat, and it
  doesn't say so.
- Page numbers looks for something in the same place only on the pages that the strip shows. It can't remove numbers that are there already.
  Like Compress PDF, it keeps the title, author, attached files and tags, and drops XMP with the marks for archives.
- A PDF program can take a watermark off again. Turning the pages into images makes that hard, not impossible, so never promise more. Such a PDF
  has no text to select, no links, bookmarks, fields or attached files, and it says so. Otherwise, Watermark keeps and drops the same as Page numbers.
- In a watermark, colored emoji become plain shapes, which the preview shows. A gray one is hard to see on gray photos.
- PDF to images gives at most 16 million pixels for a page, because some phones can't draw more. That only matters for very long pages.
- In one PDF, Split has each page once, even if it was typed twice (and says so).
- Images to PDF keeps the images as they are, so the PDF is about as large as they are together.
- A WebP can't go into a PDF as it is. Photos become JPGs of high quality, often two to three times as large as the WebP, and more if it was packed
  strongly. Moving ones show their first picture. It says only the last one on the screen, and all of it in the README.
- Images to PDF takes JPG, PNG and WebP only. For HEIC (iPhone) and others it names the kind and says to save it as
  JPG or PNG first, for GIF, BMP and AVIF with Resize images. iPhones should turn HEIC into JPG by themselves when a page asks for JPG: not tested.

- Resize images makes new pixels, so a photo loses a little quality each time. It never makes an image larger. Moving
  images keep only their first picture, see-through parts become white in JPG, and extra brightness for HDR screens is lost.
  It says all of this.
- Resize images turns all colors into sRGB, which every screen knows. Very strong colors of newer phones become a bit weaker,
  and it doesn't say so.

## Planned order

1. **Visual directions**: done, "Page strip" chosen.
2. **Page shell**: layout, language switch, light and dark mode, test page. Done.
3. **Merge**: done.
4. **Split**: done.
5. **Images to PDF**: done.
6. **Offline and install**: done.
7. **Arabic wording review**: done.
8. **New name**: done.
9. **Release 1.0**: done (for the tag, see Status).
10. **File details for PDFs**: done.
11. **File details for photos**: done.
12. **Resize images**: done.
13. **Release 1.1**: done.
14. **Pages** (rotate, delete and move) and **release 1.2**: done.
15. **PDF to images** and **release 1.3**: done.
16. **Compress PDF** and **release 1.4**: done.
17. **Page numbers** and **release 1.5**: done.
18. **Watermark** and **release 1.6**: done.
19. **A check of the whole project** and **release 1.7**: done.
20. **Password** and **release 1.8**: done.
21. **WebP images in Images to PDF** and **release 1.8.1**: done.

Each finished tool is a release (1.9 and so on), once the maintainer tested it on the phone and reviewed its Arabic. A fix, or an improvement of a
tool that is there already, only changes the last number (1.8.1 and so on). For a release: update the README and the Status section, commit "docs: version 1.9",
push, and put the tag `v1.9.0` on that commit.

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
- **A PDF can use one page in several places.** `separateTwins()` in `pdf-work.js` gives each place a page of its own when a PDF is opened, or a
  change to one would show in the others.
- **Stopping long work:** `onStep()` fails when the user pressed "Stop". So it must be called now and then, also while one page is drawn
  (`stepWhile()` in `pdf-pictures.js`): a broken PDF can make the library that draws pages go on forever.
- **Waiting costs more than it seems:** a pause for the browser takes 4 to 20 milliseconds, and up to a second in a tab in the background. So only
  pause when 100 milliseconds have passed since the last one, never once per file or page.
- **Leaving the page:** `App.setInUse()` in `offline.js` also gets whether there is unsaved work (`hasWork` of a tool): changed pages or details, or
  an order of files. Then the browser asks first. It doesn't ask once the result was made.
- **Sharing** uses the browser's own `navigator.share()`. The file goes to the app that the user chooses, and nowhere else. The button isn't there when
  the browser says no, such as for most ZIPs and from the folder, and it goes away when sharing fails.
- **Images to PDF doesn't use the PDF library.** `image-work.js` writes the PDF itself: it's simple when every page
  is one picture, saves loading 617 KB, and uses far less memory. JPG data goes in as it is, and so does that of
  most PNGs. The file is a `Blob` made of the pictures' own Blobs, so nothing is copied.
- **Photos hide data**: place, time, camera, a small preview (which can show what was cut off), even a video after the
  picture. `openJpg()` keeps only what is needed to draw the picture, and the color profile. Phones also store how to
  turn the photo there, which PDF viewers ignore, so the PDF turns it itself.
- **See-through PNGs are put on white**, so that what they hide isn't in the PDF.
- **Never read pixels from a canvas** for a result: Brave changes them slightly, and Firefox can too, against tracking.
  Showing a canvas is fine. **Resize images uses one**, because it makes new pixels anyway. Measured on 2026-12-24:
  Brave changes about 0.2% of the pixels, by 1 of 255, which nobody can see. Firefox's strict mode changes nothing. With
  `privacy.resistFingerprinting` it gives pure noise.
- **Resize images** is in `resize-work.js` and needs no library.
  - **Every new file is opened again and compared with the old picture** before it's given out, and a few known colors are drawn
    and read back. So spoiled pictures ("blocked") and empty ones, which phones give when a canvas is too large ("tooLarge"),
    are never saved.
  - Shrinking uses `createImageBitmap()` with a new size, not `drawImage()`: Firefox skips pixels there, which breaks small
    text. Between 1.5 and 2 times smaller, Chromium does it too, so it goes through twice the new size.
  - **PNG screenshots often become larger files when they are shrunk** (417 KB became 920 KB), because smooth edges need more
    colors. So with the ready sizes, an image keeps its old picture when the new file wouldn't be at least 5% smaller, only
    without its hidden data. A typed size is always followed.
  - Very long images, such as screenshots of a whole chat, are kept larger, or their text couldn't be read (`SHORT_SIDE`).
  - Browsers ignore how a WebP wants to be turned, but photo programs don't. So the app turns it.
  - Photos that say "Adobe RGB" only in the camera's data look as in browsers, which don't know that: a bit paler.
- **What the results say about themselves**, checked with files made for it: Images to PDF leaves nothing. Merge and
  Split leave out the title, author, subject, keywords, programs, dates and XMP of the documents. Since 2026-12-24 they
  also leave out what is on single pages and pictures: `/Metadata`, `/PieceInfo`, `/LastModified`, and the place, time,
  camera, comments and videos inside JPG photos (`cleanJpg()` in `image-work.js`; the picture, its color profile and the
  JFIF mark stay byte for byte). Names on comments stay: they are part of the comments. Not cleaned: JPEG 2000 images,
  and the program name that layers can have.
- **The library saves every object**, also those that nothing mentions anymore, such as the details of an earlier version
  of the file. So `removeUnused()` runs before every save.
- **The library can lose the last byte of a stream** when its length is written after it, as LibreOffice does. In files
  locked with AES that cost the last words of about 1 page in 150, also in version 1.0. `fixStreamEnds()` in `pdf-work.js`
  corrects it from outside, using an internal part (`findEndOfStreamFallback`). Check it when updating the library.
- **File details for PDFs** is in `pdf-details.js` and needs no new library.
  - It opens and saves the whole document, instead of copying its pages like Merge does. So tags, attached files and
    page labels stay.
  - The same details are often in two places, the Info list and XMP, and programs read either. The new PDF only has Info,
    so they can't say different things. What was only in XMP is taken over. When the two differ, the screen shows both.
  - The file is opened again for every save, so "Undo all changes" always works, and the first open copy is dropped to
    save memory.
  - `changeDetails()` reads the new PDF again before giving it out, and fails with "notClean" when it isn't as wished.
  - Attached files are emptied, not only taken off the list: accessibility tags can mention them too.
  - The number in every PDF (`ID`) is replaced, because it shows that two files belong together.
  - Dates keep their time zone, and the screen shows it. A date that is none stays as it is until it's changed.
  - It says what it can't do: names in the text of the pages stay, and so do the file's name and its dates on the device.
    Don't promise that nobody could find out that a file was changed.
- **File details for photos** is in `photo-details.js` and needs no library.
  - It keeps a list of what belongs to the picture, and leaves out everything else, also what nobody has thought of. The
    new photo is made and checked when a photo is opened, and the strip shows that one, not the old one.
  - The check: reading the new photo finds nothing, cleaning it again changes nothing, and all parts of the picture are the
    same bytes. Otherwise it's refused ("notClean").
  - Three things stay on purpose: the color profile, how to turn the photo, and "Adobe RGB", which some cameras only write
    in the Exif data. The last two go into new Exif data with nothing else in it.
  - **HDR layer:** newer phones put a second, gray picture after the photo, for brighter lights on HDR screens. It's kept,
    cleaned like a photo, and its settings are written again (only known names and numbers). The photo mentions it in the
    same ways as before (Google's XMP, the ISO segment, the list "MPF"), because adding one changes what browsers show. For
    iPhones, Chromium also needs two numbers from the camera's notes (`readGains()`).
  - **Brave can show whether a layer works**, also without an HDR screen: take a photo whose layer says
    `BaseRenditionIsHDR="True"`, or `gainmap_iso21496_1.jpg` from Skia, and compare screenshots with and without the layer.
  - **Android wipes the place** (overwrites it with zeros) when a page gets a photo from its photo picker. Its source code says
    so (`RedactionUtils.java`). The "Files" screen doesn't do it, which the maintainer's phone confirmed. Browsers open the photo
    picker when a button only takes images, so both file buttons in File details take PDFs too: don't change that. A note shows
    when a place was wiped.
  - Very old cameras write the time where only ExifTool looks. So the screen never says that a photo has no time or place.
- **ZIP:** `makeZip()` makes a ZIP of each file and puts them together, so that not all of them are in memory at once. A test
  checks that the result is the same as when the library makes it from all files.
- **Saving WebP:** some browsers (Safari, by its documentation) quietly give a PNG instead. `canSaveWebp()` finds out, and WebP isn't offered then.
- Firefox can't decode a JPG from a `Blob` of several parts with `createImageBitmap()`. `join()` makes it one.
- **ZIP library:** `fflate` 0.8.4, loaded only when Split or File details gives several files.
- When saving, pass `updateFieldAppearances: false`, or the library redraws form fields in a font
  without Arabic.
- **It also decrypts what isn't encrypted** in a locked file: the list of objects, and XMP when the file says so. The list says where the title and author
  are, so they were lost up to version 1.7. `readOpenParts()` in `pdf-work.js` corrects that from outside, using internal parts
  (`parseDictOrStream`, `cryptoFactory`). Check it when updating the library.
- **Password** is in `password-work.js`. It opens the whole document, like Page numbers, and writes the locked file itself.
  - **Don't use the library's own way to save a locked PDF** (`encrypt()` and then `save()`): it doesn't encrypt the texts in the description of a stream. An
    image with a small list of colors then disappears, because programs try to decrypt that list. It also takes 1.6 seconds and 500 MB of memory for a
    file of 20 MB. The browser's own encryption (`crypto.subtle`) takes 0.05 seconds. So the library only makes the keys (`doc.context.security`).
  - The password is also the owner's password, so whoever knows it may do everything.
  - `plainPassword()` brings a password into the form that the PDF rules ask for, so that a letter with an accent is the same however it's
    typed, and invisible marks from copied text don't count. Opening a file tries the password as it was typed first, because not all programs do this.
  - The result is opened twice by pdf.js before it's given out, without the password and with it (`checkLock()`). A mistake there would lock everybody out.
  - **The warning about easy passwords** (`isWeak()`) has no list of words, because that would be large and miss most names, above all Arabic ones.
    Four or more letters in a row count as a word, unless they have a letter pair that hardly any word has. Then a year adds little, and "P@ssw0rd" is
    read as a word too. Measured on 2026-12-26: it notices 95% of the common passwords with 10 or more characters (73% before), 99% of the "Word2026"
    kind (24% before) and 90% of two words and a year (none before). It never warned about suggested passwords or 4 to 5 random words, but about
    1 to 8% of random ones from password managers. That's fine: it only suggests a longer one, and stops nobody.
  - AES-256 is the largest key that PDFs know. PDF 2.0 got a newer way to use it in 2023 (AES-GCM, ISO/TS 32003), which would also show if someone
    changed the file. Few programs may open that yet, so it isn't used. The usual way can't show it, so never promise that a locked PDF wasn't changed.
  - Without `crypto.subtle`, such as on a phone that opens a laptop's `http://` address, the library encrypts, slowly.
- **WebP in Images to PDF** is `openWebp()` in `resize-work.js`, because it needs the same parts as Resize images. A PDF can't hold WebP data, so there are two ways:
  - **Every pixel, packed like a PNG**, for WebPs that were saved without loss ("VP8L"), and for small ones when that takes at most 300 KB. Chromium's JPGs have only half
    of the color details, which nobody sees in photos, but it blurs the edges of logos, icons and stickers.
  - **A JPG with quality 0.95** for all others, made and checked by `savePage()`. Every pixel of a photo would take about eight times as much as the WebP.
  - `ImageDecoder` gives the exact pixels in both browsers, but only for pictures without loss and without see-through parts. For the others, Chromium takes a short cut with the
    colors, up to 56 of 255 away from what it shows, and Firefox stores see-through pixels in another way. There a canvas is right: Brave changes about 250 pixels by 1, however large the picture is.
  - The numbers stay as they are, and the PDF gets the color profile of the WebP. So the small picture on the screen comes from the WebP when there is a profile, and
    otherwise from the JPG, which opens much faster.
- **Showing pages** is in `pdf-pictures.js`, with Mozilla's `pdfjs-dist` (6.5.438, Apache-2.0). `lib/pdfjs.js` has six of its files as
  texts (2.4 MB, 0.8 MB to download). It loads when a PDF is opened in Pages or PDF to images.
  - Its worker is a module, which Chromium blocks from disk. The file needs only two small changes to run as a plain script, and
    `asPlainScript()` makes them when it starts. Check that when updating the library.
  - The "legacy" files are used: 5% larger, and they run in older browsers too.
  - Scanners pack pages as fax (CCITT), JBIG2 or JPEG 2000. The library reads those with two WebAssembly files, so they are included,
    and the security policy has `wasm-unsafe-eval`. So are two small fonts for symbols, or check marks of forms become empty boxes on
    phones. Tables for Chinese, Japanese and Korean are not (1.2 MB more). `lacksText()` tells when they were needed.
  - **Other fonts that aren't in the PDF come from the device.** The library also has its own for that, but with those, Cyrillic letters
    went missing and Arabic ones came out wrong. Its Liberation Sans is also under the GPL.
  - **Filled-in form fields without a drawing of their own** are drawn too (`fillFields()`). The library only does that when asked.
  - It waits for the next frame of the screen between its steps, and a tab in the background gets none. `nextFrame()` helps there. It
    gets into the library with one more small change when it starts. A test notices when that stops working.
  - **Large images are made smaller before drawing** (`MOST_PIXELS`). Without it, scans took three times the memory and time.
  - It reads the file in parts, so a large PDF isn't in memory once more.
  - For a damaged PDF, it may find other pages than the PDF library. Then no pictures are shown, because a wrong one is worse.
- **PDF to images** is in `export.js`, and saves the pages with `savePage()` in `resize-work.js`, which checks every file like Resize
  images does.
  - The file is opened twice: once for the strip, with images made small, and once for the result, with up to 16 million pixels for
    each image on a page. With fewer, scans are blurry, and with more they take twice as long and look the same.
  - Two pages are saved while the next one is drawn. That made it 1.7 times as fast.
  - When the two PDF libraries find a different number of pages, the one that draws them counts.
- **Pages** makes the new PDF with `takePages()`, like Split, so nothing of deleted pages stays. Turning a page only changes the angle in
  its description.
- **Structure:** one page, with a link per tool such as `#merge`. The PDF library loads when a tool first needs it, so the
  first screen stays fast. Beside the files all family projects have:
  - The work, without interface code (`resize-work.js` also opens WebP for Images to PDF): `numbers-work.js` writes page numbers, `watermark-work.js` a text across the pages, `password-work.js` locks PDFs, `pdf-work.js` opens, joins and splits PDFs, `pdf-details.js` reads and changes what
    a PDF says about itself, `pdf-pictures.js` draws pages, `image-work.js` reads images and makes a PDF of them, `photo-details.js` reads and removes
    what a photo says about itself, `resize-work.js` makes images smaller, `compress-work.js` makes PDFs smaller, and
    `shrink-work.js` makes the images in them smaller.
  - The screens: each tool has its own file (`merge.js`, `split.js`, `pages.js`, `numbers.js`, `watermark.js`, `password.js`, `compress.js`, `images.js`, `export.js`, `resize.js`, `details.js`).
    `shared.js` has what they have in common (sheets, pictures, file, password, the field for pages, messages). `file-list.js` is the list of files that Merge, Images
    to PDF, Resize images and photos in File details share, and `one-file.js` the screen for one file that Split, Pages, Page numbers,
    Watermark, Password, Compress PDF, PDF to images and PDFs in File details share.
  - File details has two screens in one place, one for a PDF (`details.js`) and one for photos (`photos.js`). `photos.js` looks
    inside the chosen files and shows the right one (`sortDetails()`).
  - `offline.js` is the page's side of `sw.js`: the new version message and the install button. `test-files/` holds small
    samples for the tests.
- **Compress PDF** opens and saves the whole document, like File details. `compress-work.js` finds the images, packs the rest and puts
  the PDF together, and `shrink-work.js` makes the new images.
  - **Pixels for each inch count, not pixels**: `findPlaces()` reads the drawing instructions of all pages, to know how large each image
    is on paper. The levels are 200, 150 and 100 pixels for an inch, with JPG quality 0.8, 0.7 and 0.5. Many phone apps make pages as
    large as the photo has pixels, so such a page counts as A4.
  - **All three levels are made in one go**, because opening an image takes most of the time. So the sizes on the screen are real.
  - **The images are made in workers**, or the page would freeze, and Chromium saves a JPG only when the page has nothing else to do, or
    after a whole second. From the folder, a worker can only start from text. So `shrinkWork()` is one function that uses nothing from
    outside, apart from `unfilter`, `nearest` and `isAlike`, whose text is handed over too. Without workers, it runs on the page.
  - **Gray stays gray**: a canvas only saves color, and a printer would count such a page as a color page. So `makeGrayJpg()` writes gray
    JPGs itself. It's as exact as the browser's, and the files are 2 to 4% larger than the best possible.
  - **No color profile is used** when an image is opened, and the new one keeps the color space of the old one. So the numbers mean the same.
  - **See-through images** are shrunk with `average()`, where pixels that can't be seen don't count. Otherwise logos get a dark edge.
  - A new image is only used when it's worth it: at least 15% smaller, or half as large for images that were packed without loss, such
    as screenshots.
  - Without any loss: fonts and other data that aren't packed (or badly) are packed, streams that are there twice are kept once, and
    long lists become objects of their own. It checks the 40 largest streams first, and stops when packing them again gains nothing.
  - What could still be done: CMYK and JPEG 2000 images need a decoder that gives all colors. Fonts could be cut down to the
    letters that are used, which is difficult.
- **The library was slow at saving many objects**: it looked through its whole list for each one. `saveQuickly()` in `pdf-work.js`
  corrects that from outside, using an internal part (`appendEntry`). Check it when updating the library.
- **Page numbers** opens and saves the whole document, like File details and Compress PDF.
  - **The numbers are real text**, not images: sharp in print, small, and they can be searched. The built-in PDF fonts have no Arabic, and a
    font alone doesn't join or order the letters. So `lib/page-numbers-font.js` has a tiny font (4 KB) with only the letters that are needed,
    in the shapes they have in these words. `lib/page-numbers-font.py` makes it, and is the place to add a word.
  - The Arabic letters are written from left to right, the way they are seen. Programs put them in order again themselves. A second text for
    that (`ActualText`) made Poppler read them backwards.
  - **A page can leave anything behind**: another size, a color, a cut-out part, a hidden layer. `closeSteps()` closes all of it. A "Q" that
    nothing belongs to, or a ")", is taken out: the first would undo too much, and Firefox draws nothing after the second.
  - A white edge around the letters keeps them readable on dark pages. It's the same text once more, in a font whose letters count as
    spaces, so each number is only once in the text of the page.
  - Sizes are in proportion to the page, because many phone apps make pages more than a meter wide.
  - The strip draws the number with the same font in the browser. `isTaken()` looks at the picture of the page, to see if the place is free.
- **Reading drawing instructions:** use `readSteps()` in `pdf-work.js`, not the library's `parseContentStream()`. That one never ends when a
  page has a bracket that nothing belongs to, which froze Compress PDF up to version 1.4.
- **Watermark** opens and saves the whole document, like Page numbers, and closes what a page leaves open in the same way.
  - **The text is an outline**, not a font and not an image. The browser draws it once on a canvas, and `followEdges()` finds the line between ink
    and paper, more exact than a pixel. So every language works, Arabic letters are joined, and it's sharp in print. Canvas noise from
    Brave can't be seen in it. With `privacy.resistFingerprinting` it would be nonsense, so the tool says "errorBlocked" then.
  - The screen draws the same outline as the PDF (`paintText()`), so both always look the same.
  - **Firefox gives a wrong `actualBoundingBoxRight`** for a text with Arabic and English in one line. `trace()` uses the width of the line too.
  - The outline is in the PDF once, and pages of the same size share the steps that draw it. So a PDF only grows by 2 to 20 KB.
  - It lies on top of the page, because a scan would cover it otherwise. **Stamps and pictures that someone put on a page later** ("annotations")
    lie on top of that again. On such pages (`isCovered()`), the text is an annotation too, the last one.
  - A page with something see-through gets a `Group` with `DeviceRGB`, or Acrobat may show its photos paler. Other PDF tools do the same for
    that reason. It wasn't tested in Acrobat.
  - The images are JPGs with 200 pixels for an inch, made by `savePages()` in `pdf-pictures.js`, which PDF to images uses too.

## Open questions

- None at the moment.

**Decided:**

- **No "Open with"** (2026-12-27): files can't be sent to the app from other apps. It was tried on a copy, and the maintainer decided to skip it.
  - Laptops: it works in Brave on Linux (`file_handlers` and `launchQueue`), and nothing is uploaded.
  - Android, "Open with": Chromium has it switched off. The share menu (`share_target`) only lists real apps, and Brave only makes a shortcut on the home screen.
  - **The share menu can upload the file.** It's sent like a form, and the service worker has to catch it. After the site data was cleared, a test server got the
    whole file. So don't add `share_target`, or files could leave the device.
  - Think again when Chromium switches on "Open with" for Android.
- The buttons of a row are equally wide (2026-12-27), whatever their text is: a third of the width each on phones, and 232 px on laptops. That's room for the longest text in bold, so nothing
  moves when it's chosen. On phones they have only 2 px at the sides, because with 3 the Arabic row for the page size got a second line at 411 to 414 px, the most common width.
- Password (2026-12-26): it's typed twice, because nobody could open the file after a typing mistake. When it's shown, once is enough.
  It's hidden at first, so that nobody beside the user sees it and phone keyboards don't learn it. "Suggest a password" shows it right away.
- A PDF that has a password can also lose it here. People look for that in the same place, and it's the first choice then, because it's the most
  common wish. The other tools remove it too, but nobody would guess that.
- The warning about an easy password is right under the field, and waits for a pause of 0.6 seconds (2026-12-27). **On phones, the colored area is out of sight
  while typing**, so whatever someone must know in that moment belongs beside the field.
- The typed password stays for the next file, because people often send several files to the same person. It's gone when the page is closed.
- There is no choice of encryption, and no "don't print" or "don't copy": see the limits.
- The text under the title says "real encryption: AES-256", as the maintainer asked. Many people know only the other kind of PDF password, where the file
  opens for everyone and only asks not to be printed or copied.
- The tool links are a bit closer together on laptops (9 px instead of 12), so that all eleven fit.
- Split (2026-12-26) has three choices for the result, as one row of buttons, instead of a checkbox for ranges. Before, somebody who wanted every page
  as a PDF had to type 1, 2, 3 and so on. For that choice, an empty field means all pages, as in PDF to images.
- Watermark (2026-12-26): only text, no logos. The first text is "COPY", so that people see a result right away, and three common words are
  buttons. The hint is about copies of an ID, because that's what this app is for: the text can say who the copy is for.
- It's repeated or once, with two small sheets to choose from. There is no free angle or place: once goes from corner to corner, and
  repeated is over everything, so that nobody can cut it off.
- "Make the watermark harder to remove" is a checkbox, and off at first, because the pages lose their text. Without it, people would need
  three steps with two other tools.
- Page numbers (2026-12-25): the place is chosen on a small sheet with six spots, because that needs no words, and left is left in both
  languages. The styles are shown as they will look, also in the list, and all six are there in both languages, because an Arabic document
  can be numbered in the English interface.
- "First number" is for the first page that gets one, so without the cover, the page after it is page 1. Pages in between that get no
  number are counted, because readers count them.
- Leaving out the cover is a checkbox ("Don't number the first page"). At first, people had to type `2-` for it, and the maintainer found
  that hard to use. It also counts when pages are typed, and it isn't there for a PDF with one page.
- There is no choice of color or font. Black with a thin white edge works everywhere.
- Compress PDF (2026-12-25) has one choice, the quality, with the real size beside each. People often have a limit, such as 5 MB for an
  email, so they can see which one fits. "Medium" is the usual one: in a scan, letters of 6 points can still be read well.
- It shows a piece of a page before and after, because the question is always whether a scan can still be read. It takes the place with
  the most detail in the heaviest image. Small pictures of whole pages wouldn't show any difference.
- When nothing gets smaller, there is no download button, only the reason.
- With eight links, the line of tools doesn't fit beside the name anymore, so it's always below it.
- PDF to images (2026-12-25) has only two choices besides the pages, size and format. The usual size is "Medium", 1920 pixels on the
  longest side, sharp on a full screen. "Large" has 3500, which is 300 dots per inch on A4. The names are those of Resize images.
- It gives JPG unless PNG is chosen, always with high quality (0.9), because text gets smudges with less. For smaller files there is
  "Small", and Resize images.
- All pages are used unless some are typed, with the same field as in Split. Long work can be stopped, because a PDF with
  thousands of pages takes minutes.
- The tool links are one line that can be swiped on phones (2026-12-24), instead of two lines or a menu. It has room for all planned
  tools, saves space, and nothing is hidden behind a button. The chosen link moves to the middle, and the line fades out where more
  links are.
- Rotating, deleting and moving pages are one screen, "Pages" (2026-12-24). All three work on the same pages, people often need two of
  them for one scan, and it's one link at the top instead of three.
- Pages has real pictures, although the library for them is large: without them, nobody can see which page is sideways or blank.
- Pages are selected first, and then a button changes all of them. That works the same for one page and for a hundred, by mouse,
  finger and keyboard. "Move to" has arrows for one step and a field for far away, so dragging is never needed.

- Resize images (2026-12-24): the usual size is "Medium", up to 1920 pixels on the longest side, with medium quality (0.8) and
  the same format. That's sharp on a full screen, and a photo of 2.2 MB became 0.3 MB. Three lists instead of a slider,
  because words are easier to choose than numbers. Another size is typed as the largest width, height or both. Images are
  never made larger, because that only makes them blurry.
- The new images are made right away and after every change, so the sizes on the screen are real and not guesses.
- In File details, photos have no options: everything goes (2026-12-24). A PDF often needs its title, but a photo shows the
  same without its data, and one button is easier. When PDFs and photos are chosen together, the photos are opened.
- New photos get "-new" in their name, so that nobody shares the old one by mistake.
- Metadata of PDFs and hidden data of photos are one tool, "File details" (in Arabic "تفاصيل الملف"),
  and PDFs come first (2026-12-24). It's the same question for both, and it saves a link at the top.
- The image tools are part of this app, on two screens instead of four (2026-12-24). They share the file list and the
  code that reads images, and smaller images make smaller PDFs.
- The name is "PDF & Image Toolbox", in Arabic "أدوات PDF والصور". Under the icon, where there is little room, it's
  "PDF & Images" and "PDF والصور".
- The icon is a page and a picture on a line, chosen on 2026-12-24 from four options. It shows what the app works with,
  not a single tool, so new tools don't need a new icon. `icon.svg` says how the PNG files are made from it.
- No page thumbnails in the first version (1.7 MB). The page strip is enough.
- Split gives one PDF by default.
- Images to PDF makes A4 pages by default, with Letter and "same shape as the image" as options. Wide images get a
  wide page. Small images aren't blown up. "Same shape" is about as wide as A4, so long screenshots stay readable.

- **No TypeScript and no Vite** (2026-12-25). The maintainer asked, because the code is written by Claude, so extra work is no reason
  against it. It was tried on a copy, and the rules below stay, because the app would gain almost nothing:
  - Mistakes: the TypeScript checker had 170 complaints about the code, and none was a real mistake. The tests do this job.
  - Speed: all scripts in one file were ready after 1.8 seconds on a slow line, and `defer` alone gives 1.6.
  - It would cost: opening `index.html` from the folder (Chromium blocks the module files that Vite makes), about 17 outside packages in
    an app for contracts and IDs, a build on GitHub for every push, and the workers of Compress PDF, which are made from the text of
    functions and break without an error when a build renames them.
  - Think again when other developers join, or when a tool needs a library that only works with a build step.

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
- **Hosted on GitHub Pages** at `https://haythamkhalil.dev/pdf-image-toolbox/`. Use relative paths, and don't
  add a `CNAME` file: the domain is set elsewhere.
- **The origin is shared** with the other sites on haythamkhalil.dev. Prefix every cache and storage
  name with `pdf-image-toolbox-`, and never clear another project's data.
- **Never claim a feature works before it has been tested**, in the README, the interface or a
  commit message.

## The family

Five small projects that should feel like one: `pdf-image-toolbox`, `qr-generator`, `hash-password-tools`,
`rtl-text-tools` and `dev-tools`. A sixth, `image-toolkit`, became part of this one before it had any tools. Each repo
works alone and never loads anything from another. All of them started from the same page shell, fonts and colors,
copied into each repo. Keep those shared parts as they are, so the tools stay alike.

[Contact Card Builder](https://github.com/haythamkhalil-dev/contact-card-builder) is an older sibling
on the same origin, with its own look. Its storage keys start with `ccb-`.

## Design

Load the `frontend-design` skill before any interface work (Anthropic's plugin for Claude Code). To
install it: `/plugin install frontend-design@claude-plugins-official`, then `/reload-plugins`.

**The family look is "Page strip"**, chosen on 2026-12-23 from three directions, and refreshed on 2026-12-24. The refresh is only in this
project so far: the other tools of the family need it too (colors, colored area, icon at the top, controls).

- **Main idea: show the result first, then the controls.** Merge draws every page of
  the finished PDF as a small sheet at the top, grouped by file. Under each group is a line with the
  file's number and its page range ("2 pages 7–8"). The file list and buttons come below. Files alternate
  between solid and white sheets, and always have a number, which is a small sheet of the same kind in the list. Long PDFs are
  shortened: the first pages, a count such as "+109", and the last page. One file gets up to 12 sheets and
  all files together about 48 (`planStrip` in `shared.js`). A locked file is one dashed sheet.
- **In Split** the strip shows the pages being kept, with their page numbers in the original, and follows the
  typing. Before anything is typed, the whole file shows as empty outlines. One PDF is all solid. Separate PDFs
  alternate and have numbers, like files in Merge. Up to 8 groups are drawn, so the field stays in place on phones.
- **In Images to PDF** the sheets are larger and white, with the picture on them as in the PDF, also in dark mode.
  Each has its page number, and there is no soft color. Up to 12 are drawn. The page size is right below them,
  because it changes them.
- **In File details** the strip shows all pages, and the caption under them is the title and author, as PDF programs show
  them. It follows the typing. The sentence below says what the new PDF will still have, not what changes. "Remove all
  details" comes first in the list, because most people come for that.
- **In Pages** the strip is what the user works on, so it's a grid of all pages, with gray edges. Purple marks what is selected, with a
  check mark. The file's name comes before it, and the buttons stay at the bottom of the screen, because the grid can be very long.
- **For photos in File details** the strip shows the new photos, turned the right way. The list below says what is in the old ones,
  with the place first and in bold. More than six photos are listed after a click, so that the button isn't far down.
- **In PDF to images** the strip shows small pictures of the new images, with the page numbers of the PDF. It follows the typed pages.
- **In Compress PDF** the strip shows the same piece of a page twice, before and after, side by side or one above the other on phones.
  The thick line under each is the size of the file. A PDF without photos or scans shows its pages as sheets, as in Split.
- **In Page numbers** the strip starts with a real piece of a page, enlarged, with its number. If something is in that place already, it's that
  page. Then come the pages as small pictures, with a purple mark where the number goes, and the number itself as the caption.
- **In Watermark** the strip starts with a large page, the first one that gets the text, and it follows the typing. On phones, the other pages are in one
  line beside it, so that the page and the field for the text fit on the screen together.
- **In Password** the strip shows what people see: all pages with the password, and one dashed sheet with a lock without it. Before there is a password, the
  pages are only outlines, as in Split.
- **In Resize images** the strip shows the new images. The line above each number stands for the old file, and its thick part
  for the new one, with the new size beside the number. The sentence below says how much smaller all are together. Then come the
  choices, and the list with "Before" and "After".
- **The colored area** (`.stage`) has the title and the result, from edge to edge, and the chosen link at the top is its tab. The work
  is below it. In Pages it has everything, because there the result is what people work on.
- **The first screen** of a tool has a drawing of what it does, made of the same sheets and line as the strip. A new tool needs one
  too. The button is in the drop area. In the page it comes later, because the files go between them, and `style.css` moves it.
- **The result is the only decoration**, with the drawing that stands for it. Everything around it stays quiet: no gradients or shadows.
- **Colors** are the tokens at the top of `style.css`. They are the maintainer's brand colors, the same as on haythamkhalil.dev:
  ink `#141414`, paper `#F2F2F2`, white, purple `#6A35C9` (the most important one) and, for dark mode, lilac `#AE91E8`. The other
  tones are mixed from these, so don't tint the grays. Purple (light mode) or lilac (dark mode) is the
  only accent. Don't swap them: purple on dark (2.6:1) and lilac on light (2.3:1) are too faint.
- **Light and dark** follow the device. There is no switch.
- **Type:** IBM Plex Sans and IBM Plex Sans Arabic, which are made to match. Weights 400 and 600 only.
- **Shapes:** white (or dark gray) lists on the page background, 10 px corners (2 px for sheets), a dashed outline for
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
- Keep all interface text in the `TEXT` table in `app.js`, always in both languages. The maintainer reviewed the Arabic
  on 2026-12-24, so ask before changing it. New texts follow its wording: messages about something finished say
  "تم" or "تمت" ("تمت إضافة", "تم تدوير").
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

**Scripts in `index.html` need `defer`.** Because the security policy is in the page, Chromium doesn't look ahead for files, and loads
plain scripts one after another. A test checks it. The other tools of the family started from the same page, so check it there too.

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

- Use names like `pdf-image-toolbox-lang`, and `pdf-image-toolbox-` with the version for the offline copy. Never call `localStorage.clear()`.
- The service worker deletes only old caches that start with `pdf-image-toolbox-`, or with the old name
  `pdf-toolbox-`.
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
  `python3 -m http.server 8001` and open `http://localhost:8001/tests.html`. With `?part=2/4` it runs the second quarter of
  them, so several windows can share the work. Each family project
  has its own port, so one project's service worker can't take over another's page.
- Before a commit, all tests must pass. Add tests along with new logic.
- Check interface changes in a Chromium browser and in Firefox: both languages, light and dark,
  phone and laptop widths, keyboard only, and opened from disk.
- A phone opening a laptop's `http://` address gets no service worker and no `crypto.subtle`,
  because those need HTTPS or localhost. Test them on the published site.
- Safari and iPhone count as untested until someone tries them on a real device.
