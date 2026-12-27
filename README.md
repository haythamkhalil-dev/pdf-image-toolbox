# PDF & Image Toolbox

Everyday jobs with PDFs and images in your browser, with no upload and no account.

**[Open the app](https://haythamkhalil.dev/pdf-image-toolbox/)**

> **Status: version 1.8.** All eleven tools were tested in Brave and Firefox on a Linux laptop, and in Brave on an Android
> phone. **Not tested yet:** iPhone and Safari, and screen readers. The app has labels and announcements for screen
> readers, but nobody has tried it with one.

## Features

- **Merge** several PDFs into one, in the order you choose. It keeps links, bookmarks and form fields, and
  opens locked PDFs if you know the password.
- **Split** a PDF: type the pages to keep, such as `1-3, 5, 8-10`, and get one PDF, or one for each range in a
  ZIP file. Or make every page a PDF of its own. It also removes what the other pages would leave hidden in the new file, such as images.
- **Pages**: see all pages of a PDF, and rotate, delete or move them, one or many at once. Drag them, or type the place
  they should go to. Every step can be undone. Nothing of a deleted page stays hidden in the new file.
- **Page numbers**: put a number on every page of a PDF, or only on some, such as all but the cover. Choose the place, the text
  size, the first number and one of six styles, in English or Arabic: "3", "3 / 12", "Page 3 of 12", "صفحة 3 من 12", "٣" and
  "صفحة ٣ من ١٢". See it on a piece of a real page, with a warning when something is in that place already.
- **Watermark**: write a text across the pages of a PDF, such as "DRAFT", or who a copy of your ID is for. In any language, once from corner
  to corner or repeated all over the page, in three sizes, colors and strengths, on all pages or only some. See it on a real page while you
  type. If you want, the pages become images, which makes the text harder to remove.
- **Password**: lock a PDF with real encryption: AES-256, the strongest that PDFs support. Without the password, it doesn't open at all. That's
  more than the other kind of PDF password, which only asks programs not to print or copy, and which many of them ignore. Type a password, or let
  the app suggest one. The new PDF is checked before you get it: it must be closed without the password, and open with it. If a PDF has a password that you
  know, you can also change or remove it.
- **Compress PDF**: make a PDF smaller, for example to send it by email. Scans and photos often become 80 to 95% smaller. Choose
  from three qualities, see the real size of each, and compare a piece of a page before and after. Text stays as sharp as it is.
- **Images to PDF**: turn JPG, PNG and WebP images into one PDF, in the order you choose, on A4, Letter or pages with the
  shape of the image. JPG and PNG photos keep their full quality. The hidden data of photos, such as where they were taken, is left out.
- **PDF to images**: turn the pages of a PDF into JPG or PNG images, all of them or only some, in three sizes up to one for
  printing. One page comes as an image, several in a ZIP file. Long work can be stopped.
- **Resize images**: make JPG, PNG, WebP, GIF, BMP and AVIF images smaller, or save them as JPG, PNG or WebP. Choose the size,
  the quality and the format, and see each file size before and after. Several at once come in a ZIP file. The new images are
  the right way up and have no hidden data.
- **File details**: see what a PDF says about itself: title, author, subject, keywords, programs and dates. Change them
  one by one, or remove them all at once. It also finds names on comments, the place and camera in photos, attached
  files and data that programs left behind, and removes what you tick. The new PDF is read again before you get it.
- **File details for photos** (JPG and PNG), on the same screen: see where and when a photo was taken, with which camera,
  and which names and texts are in it. Get the same photo without any of it, or several at once in a ZIP file. The picture
  isn't changed at all, and it still shows the right way up.

## Good to know

- A finished file is saved on your device. Where the browser can do it, there is also a "Share" button, for sending it with an app that you
  choose, such as your email. Nothing is sent before you do that.
- Files are held in memory, so very large PDFs may fail, especially on phones.
- The new PDF has no password, even if the original had one. Only Password can give it one.
- Nobody can open a locked PDF without its password, and this app can't find a forgotten one. A short password, or one made of a
  name and a year, can be guessed by a program, though. The app warns about most of those, but not about all, so its own suggestions are the safest. The name of the file can still be read. PDF programs from before about 2010 may not open
  such files. The mark for archives (PDF/A) is lost, because those PDFs must not be locked.
- Digital signatures stay visible, but are no longer valid in the new PDF.
- Merge, Split and Pages don't keep attached files, page labels, scripts and accessibility tags. The other tools for PDFs keep them all.
- In Merge, Split and Pages, the title, author and dates of the original PDFs are not kept either, and neither is the place, time
  and camera in photos that are already in a PDF. Names on comments are kept.
- Compress PDF only makes photos and scans a lot smaller. A PDF that is mostly text gets 0 to 20% smaller, sometimes more, and the
  app says why. Black and white scans are small already, and images in the colors for printing (CMYK) or in the JPEG 2000 format
  stay as they are. Attached files, tags, page labels, the title and the author stay too. The mark for archives (PDF/A) is lost.
- Page numbers looks for something in the same place only on the pages it shows, not on all of them. It can't change or remove
  numbers that are on the pages already. The mark for archives (PDF/A) is lost.
- A watermark makes a copy harder to misuse, but nothing makes that impossible. A PDF program can take the text off again, unless the pages
  become images. Then it takes a lot of work, but their text can't be selected or searched anymore, links stop working, and the file
  can get larger. The mark for archives (PDF/A) is lost either way.
- File details can't change names in the text of the pages, the name of the file or its dates on your device. The mark for
  archives (PDF/A) is lost. Someone may still be able to tell that the PDF was changed.
- In photos, the color profile stays, because the colors would look different without it. It can have the name of a screen
  or a program in it. The name of the file stays too, and often has the date in it.
- Newer phones save photos with extra brightness for HDR screens. File details keeps that, unless it's written in a way the
  app doesn't know. Then it says so. This was checked in a browser, but not yet on an HDR screen.
- Android can hide the place in a photo from web pages. Choose the photo through "Files" to see it. If you see a note that the
  place was wiped, the photo on your phone may still have it, so share the new one.
- Images to PDF takes JPG, PNG and WebP images, and File details takes JPG and PNG. Resize images can turn WebP, GIF, BMP and AVIF into
  JPG. iPhone photos in the HEIC format have to be saved as JPG or PNG first.
- A PDF can't hold WebP images as they are. WebP photos become JPGs of high quality in it, where a difference is hard to see, but which are
  often two to three times as large. Small images, and WebPs that were saved without loss, keep every pixel. Of a moving WebP, the PDF shows
  the first picture. This is new, and was tested in Brave and Firefox on a laptop, but not on a phone yet.
- PDF to images draws the pages the way they look on the screen. Text in fonts that aren't in the PDF can look a bit different.
  Some Chinese, Japanese and Korean text can't be drawn, and the app says so when it finds any.
- Resize images never makes an image larger, and keeps the old picture when a new one wouldn't be a smaller file. Moving images
  keep only their first picture. Extra brightness for HDR screens is lost, and very strong colors become a bit weaker.
- Some browsers can be set to spoil pictures that web pages make, as a protection against tracking. Resize images, PDF to
  images, Compress PDF, Watermark and, for WebP, Images to PDF notice that and say so. Allow it for the page, or use another browser.

## How it works

- Everything runs in the browser. Files and input never leave your device.
- No sign-up, tracking, analytics or ads.
- In English and Arabic.
- Plain HTML, CSS and JavaScript, with no build step. It also runs from downloaded files: open
  `index.html`.
- After the first visit it also works without internet. When there is a new version, it says so at the bottom of the
  page.
- It can be installed: press "Install as an app" at the bottom of the page, if your browser shows it. This was tested in
  Brave on an Android phone. If no icon appears there, allow "Home screen shortcuts" for Brave in the phone's settings. It also installs in Firefox 162 on Linux, after setting `browser.taskbarTabs.enabled` to `true` in `about:config`
  and pressing "Add tab to taskbar" in the address bar. Firefox's support for this on Linux is still experimental.

The full plan is in [CLAUDE.md](CLAUDE.md).

## License

[MIT](LICENSE) © 2026 Haytham Khalil. The included library and fonts have their own licenses, listed in
[lib/README.md](lib/README.md).
