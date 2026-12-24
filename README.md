# PDF & Image Toolbox

Everyday jobs with PDFs and images in your browser, with no upload and no account.

**[Open the app](https://haythamkhalil.dev/pdf-image-toolbox/)**

> **Status: almost ready for the first release.** Three tools work: Merge, Split and Images to PDF. They were tested in
> Brave and Firefox on a Linux laptop, and in Brave on an Android phone. **Not tested yet:** iPhone and Safari, and screen readers. The app has labels
> and announcements for screen readers, but nobody has tried it with one.

## Features

- **Merge** several PDFs into one, in the order you choose. It keeps links, bookmarks and form fields, and
  opens locked PDFs if you know the password.
- **Split** a PDF: type the pages to keep, such as `1-3, 5, 8-10`, and get one PDF, or one for each range in a
  ZIP file. It also removes what the other pages would leave hidden in the new file, such as images.
- **Images to PDF**: turn JPG and PNG images into one PDF, in the order you choose, on A4, Letter or pages with the
  shape of the image. Photos keep their full quality, but not their hidden data, such as where they were taken.

Planned next: see, change or remove what a file says about itself, such as the author of a PDF or the location of a
photo. After that: change the size, quality or format of images.

Later, one at a time: rotate, delete and reorder pages, PDF to images, page numbers and watermark.

## Good to know

- Files are held in memory, so very large PDFs may fail, especially on phones.
- The new PDF has no password, even if the original had one.
- Digital signatures stay visible, but are no longer valid in the new PDF.
- Attached files, page labels, scripts and accessibility tags are not kept.
- The title, author and dates of the original PDFs are not kept either. Names on comments are, and so is hidden data
  inside photos that are already in a PDF.
- iPhone photos in the HEIC format, WebP and other kinds of images have to be saved as JPG or PNG first.

## How it works

- Everything runs in the browser. Files and input never leave your device.
- No sign-up, tracking, analytics or ads.
- In English and Arabic.
- Plain HTML, CSS and JavaScript, with no build step. It also runs from downloaded files: open
  `index.html`.
- After the first visit it also works without internet. When there is a new version, it says so at the bottom of the
  page.
- It can be installed: press "Install as an app" at the bottom of the page, if your browser shows it. This was tested in
  Brave on an Android phone. If no icon appears there, allow "Home screen shortcuts" for Brave in the phone's settings.

The full plan is in [CLAUDE.md](CLAUDE.md).

## License

[MIT](LICENSE) © 2026 Haytham M. R. Khalil. The included library and fonts have their own licenses, listed in
[lib/README.md](lib/README.md).
