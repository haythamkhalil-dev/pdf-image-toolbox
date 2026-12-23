# PDF Toolbox

Everyday PDF jobs in your browser, with no upload and no account.

> **Status: in progress.** [Merge and Split work](https://haythamkhalil.dev/pdf-toolbox/). Both were tested in
> Brave and Firefox on a Linux laptop, and Merge also in Brave on an Android phone. Neither was tested on iPhone
> or in Safari yet. Images to PDF isn't built yet.

## Features

- **Merge** several PDFs into one, in the order you choose. It keeps links, bookmarks and form fields, and
  opens locked PDFs if you know the password.
- **Split** a PDF: type the pages to keep, such as `1-3, 5, 8-10`, and get one PDF, or one for each range in a
  ZIP file. It also removes what the other pages would leave hidden in the new file, such as images.

Planned next:

- **Images to PDF**, from JPG and PNG

Later, one at a time: rotate, delete and reorder pages, PDF to images, page numbers, watermark, and a metadata remover.

## Good to know

- Files are held in memory, so very large PDFs may fail, especially on phones.
- The new PDF has no password, even if the original had one.
- Digital signatures stay visible, but are no longer valid in the new PDF.
- Attached files, page labels, scripts and accessibility tags are not kept.

## How it works

- Everything runs in the browser. Files and input never leave your device.
- No sign-up, tracking, analytics or ads.
- In English and Arabic.
- Plain HTML, CSS and JavaScript, with no build step. It also runs from downloaded files: open
  `index.html`.
- Planned: offline use after the first visit, and installing it as an app.

It lives at <https://haythamkhalil.dev/pdf-toolbox/>. The full plan is in
[CLAUDE.md](CLAUDE.md).

## License

[MIT](LICENSE) © 2026 Haytham M. R. Khalil. The included library and fonts have their own licenses, listed in
[lib/README.md](lib/README.md).
