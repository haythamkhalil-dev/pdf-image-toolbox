# PDF Toolbox

Everyday PDF jobs in your browser, with no upload and no account.

> **Status: in progress.** [Merge works](https://haythamkhalil.dev/pdf-toolbox/), and was tested in Brave
> and Firefox on a Linux laptop and in Brave on an Android phone, not yet on iPhone or in Safari. The other
> tools aren't built yet.

## Features

- **Merge** several PDFs into one, in the order you choose. It keeps links, bookmarks and form fields, and
  opens locked PDFs if you know the password.

Planned next:

- **Split** a PDF by page ranges
- **Images to PDF**, from JPG and PNG

Later, one at a time: rotate, delete and reorder pages, PDF to images, page numbers, watermark, and a metadata remover.

## Good to know

- Files are held in memory, so very large PDFs may fail, especially on phones.
- A merged PDF has no password, even if a file in it had one.
- Digital signatures stay visible, but are no longer valid after merging.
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
