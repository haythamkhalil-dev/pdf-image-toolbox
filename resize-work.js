// PDF & Image Toolbox: making images smaller, and saving them in another format. No interface code here.
// image-work.js has the parts that read JPGs and PNGs, and photo-details.js those that clean them.
//
// 1. Reading   what kind of image a file is, and what to know about it
// 2. Planning  how large the new one will be, and its format
// 3. Making    shrinking and saving it
// 4. Checking  whether the new file shows the same picture
// 5. WebP      its parts, and leaving out what isn't the picture
// 6. For a PDF turning a WebP into data that a PDF can hold
//
// The browser does the main work: it opens the image, draws it smaller on a canvas and saves that. So the
// new image has new pixels, the right way up, in the colors that all screens know (sRGB), and nothing
// of what was hidden in the old file.
//
// Some browsers change what a page reads from a canvas, so that sites can't recognize the user by it.
// Brave changes a few pixels by a hair, which nobody can see. Firefox can be set to spoil all of it, and
// then the check finds out.

(function () {
  "use strict";

  const {
    problem, textAt, findKind, readSegments, readChunks, findOrientation, turnsFor, deflate, filter, checkProfile, END_OF_IMAGE,
  } = window.ImageWork.tools;

  // ---------------------------------------------------------------------------
  // 1. Reading
  // ---------------------------------------------------------------------------

  const TYPES = { JPG: "image/jpeg", PNG: "image/png", WebP: "image/webp" };

  // Opens an image. Gives what makeImage() needs, and what to tell the user:
  //   source         the file, as a Blob
  //   kind           "JPG", "PNG", "WebP", "GIF" and so on
  //   width, height  in pixels, the right way up
  //   moves          it's animated, and only its first picture will be used
  //   seeThrough     parts of it are see-through
  //   hasLayer       it has extra brightness for HDR screens, which a new image can't have
  //   cut            the end of the file is missing
  //   weight         how many bytes the picture takes, without a video after it
  //   sample         a few colors, to compare the new image with
  //   picture        the open picture, for the first makeImage(). Large ones shouldn't stay open for long
  // Fails with "notImage", "otherImage" (with its kind) when the browser can't open this kind, "damaged",
  // or "tooLarge".
  async function openImage(source) {
    const bytes = new Uint8Array(await source.arrayBuffer());
    const kind = findKind(bytes);
    if (!kind) throw problem("notImage");
    const image = { source, kind, moves: false, hasLayer: false, cut: false, turns: 0, mirrored: false, weight: bytes.length };
    try {
      READERS[kind]?.(bytes, image);
    } catch (error) { /* damaged. The browser may still open it */ }
    if (image.isBroken) throw problem("damaged"); // some browsers would show an empty picture

    const picture = await decode(image).catch(function () {
      // Not every browser opens these.
      if (["HEIC", "TIFF", "AVIF"].includes(kind)) throw problem("otherImage", kind);
      throw problem(image.stored && image.stored.width * image.stored.height > 5e7 ? "tooLarge" : "damaged");
    });
    Object.assign(image, { width: picture.width, height: picture.height });
    const small = await makeSmall(picture);
    image.picture = picture;
    image.seeThrough = !["JPG", "BMP"].includes(kind) && isSeeThrough(small);
    image.sample = takeSample(small);
    return image;
  }

  const READERS = {
    JPG: function (bytes, image) {
      image.cut = true;
      for (const segment of readSegments(bytes)) {
        image.stored = image.stored || window.PhotoDetails.readSize(bytes, segment);
        if (segment.marker !== END_OF_IMAGE) continue;
        image.cut = false;
        image.weight = segment.end;
      }
      image.hasLayer = window.PhotoDetails.hasLayer(bytes);
    },
    PNG: function (bytes, image) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
      image.stored = { width: view.getUint32(16), height: view.getUint32(20) };
      image.isBroken = true;
      for (const { name, end } of readChunks(bytes)) {
        if (name === "acTL") image.moves = true;
        if (name === "IEND") image.isBroken = end > bytes.length;
      }
    },
    WebP: function (bytes, image) {
      image.isBroken = 8 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true) > bytes.length;
      for (const { name, start, end } of readParts(bytes)) {
        if (name === "VP8X") image.moves = (bytes[start] & MOVES) > 0;
        // Browsers ignore how a WebP wants to be turned, but photo programs don't.
        if (name === "EXIF") Object.assign(image, turnsFor(findOrientation(bytes.subarray(textAt(bytes, start, 4) === "Exif" ? start + 6 : start, end))));
      }
    },
    GIF: function (bytes, image) { image.moves = countPictures(bytes) > 1; },
    AVIF: function (bytes, image) { image.moves = textAt(bytes, 8, 4) === "avis"; },
  };

  // Counts the pictures of a GIF. It's a row of blocks, and each has its data in small pieces.
  function countPictures(bytes) {
    const colors = function (flags) { return flags & 128 ? 3 * 2 ** ((flags & 7) + 1) : 0; }; // bytes
    let count = 0;
    for (let at = 13 + colors(bytes[10]); at < bytes.length;) {
      if (bytes[at] === 0x2c) {
        count++;
        at += 11 + colors(bytes[at + 9]);
      } else if (bytes[at] === 0x21) at += 2;
      else break; // the end
      while (bytes[at]) at += bytes[at] + 1;
      at++;
    }
    return count;
  }

  // The picture, the right way up. The browser turns a JPG or PNG by itself.
  async function decode({ source, kind, cut, turns, mirrored }) {
    if (cut) source = new Blob([await new Blob([source, new Uint8Array([0xff, END_OF_IMAGE])]).arrayBuffer()]); // some browsers need the end mark
    if (kind !== "WebP" || !turns && !mirrored) return createImageBitmap(source);

    // Without its mark, so that a browser that knows it one day doesn't turn it too.
    const picture = await createImageBitmap(new Blob([cleanWebp(new Uint8Array(await source.arrayBuffer()))]));
    const { width, height } = picture;
    const [canvas, pen] = turns % 2 ? makeCanvas(height, width) : makeCanvas(width, height);
    pen.translate(canvas.width / 2, canvas.height / 2);
    pen.rotate(turns * Math.PI / 2);
    if (mirrored) pen.scale(-1, 1);
    pen.drawImage(picture, -width / 2, -height / 2);
    picture.close();
    const turned = await createImageBitmap(canvas);
    free(canvas);
    return turned;
  }

  // ---------------------------------------------------------------------------
  // 2. Planning
  // ---------------------------------------------------------------------------

  // An image that is many times as long as wide, such as a screenshot of a whole chat, would be
  // unreadable with the usual limit. So its short side keeps at least this part of the limit. Nothing
  // changes for photos and for screenshots of one phone screen.
  const SHORT_SIDE = 0.4;

  // Gives the new size: { width, height, isLong }. "limits" is { most } for the longest side, or
  // { width, height } for a size that the user typed, where 0 means no limit. The shape stays the same,
  // and no image is made larger.
  function planSize({ width, height }, limits) {
    const longest = Math.max(width, height), shortest = Math.min(width, height);
    let scale = 1, isLong = false;
    if (limits.most) {
      const usual = limits.most / longest, readable = limits.most * SHORT_SIDE / shortest;
      isLong = usual < 1 && readable > usual;
      scale = Math.min(1, Math.max(usual, readable));
    } else {
      if (limits.width) scale = Math.min(scale, limits.width / width);
      if (limits.height) scale = Math.min(scale, limits.height / height);
    }
    const fit = function (side) { return Math.max(1, Math.round(side * scale)); };
    return { width: fit(width), height: fit(height), isLong };
  }

  // "wanted" is "JPG", "PNG", "WebP", or "" to keep the format. Browsers can't save the others.
  function planKind({ kind, seeThrough }, wanted, canWebp) {
    if (wanted) return wanted;
    if (kind === "WebP" ? canWebp : TYPES[kind]) return kind;
    return seeThrough || kind === "GIF" ? "PNG" : "JPG";
  }

  // Can this browser save WebP? Those that can't give a PNG instead, without a word.
  let webp = null;
  function canSaveWebp() {
    webp = webp || toBlob(makeCanvas(1, 1)[0], TYPES.WebP).then(function (blob) { return Boolean(blob) && blob.type === TYPES.WebP; });
    return webp;
  }

  // ---------------------------------------------------------------------------
  // 3. Making
  // ---------------------------------------------------------------------------

  // Gives { blob, kind, width, height, kept, small }: the new file, and a small canvas that shows it.
  //   wish: { width, height, kind, quality (0 to 1), exact }, from the plans above. "exact" means that the
  //         user typed this size, and gets it even if the file becomes larger
  //   kept  the old picture was already as good: it's the same, only without its hidden data
  // Fails with "tooLarge" when the device can't make it, or "blocked" when the browser spoils it.
  async function makeImage(image, wish) {
    const isSmaller = wish.width < image.width || wish.height < image.height;
    const canKeep = wish.kind === image.kind && !image.cut && !(isSmaller && wish.exact);
    // A PNG keeps every pixel, so making it again changes nothing.
    if (canKeep && !isSmaller && image.kind === "PNG") {
      const kept = await keep(image);
      if (kept) return kept;
    }

    const picture = image.picture || await decode(image).catch(function () { throw problem("tooLarge"); });
    image.picture = null; // draw() closes it
    const canvas = await draw(picture, wish);
    const blob = await toBlob(canvas, TYPES[wish.kind], wish.quality);
    free(canvas);
    if (!blob || blob.type !== TYPES[wish.kind]) throw problem("tooLarge");
    if (canKeep && blob.size > image.weight * WORTH) {
      const kept = await keep(image);
      if (kept && blob.size > kept.blob.size * WORTH) return kept;
    }
    return { blob, kind: wish.kind, width: wish.width, height: wish.height, kept: false, small: await check(image, blob, wish) };
  }
  // Saving a photo again costs some of its quality. That isn't worth it for a few bytes.
  const WORTH = 0.95;

  // Gives the old picture without its hidden data, or null when that can't be taken out.
  async function keep(image) {
    const { source, kind, width, height, picture } = image;
    if (picture) picture.close();
    image.picture = null;
    const bytes = new Uint8Array(await source.arrayBuffer());
    if (kind === "WebP" && (image.moves || image.turns || image.mirrored)) return null;
    let made;
    try {
      made = kind === "WebP" ? cleanWebp(bytes) : (await window.PhotoDetails.cleanPhoto(bytes)).bytes;
    } catch (error) {
      return null;
    }
    const blob = new Blob([made], { type: TYPES[kind] });
    return { blob, kind, width, height, kept: true, small: await check(image, blob, image) };
  }

  // Saves a canvas with a page that was drawn on white, for PDF to images. Gives the file as a Blob, and empties the
  // canvas. Fails like makeImage().
  async function savePage(canvas, kind, quality) {
    if (isBlocked()) throw problem("blocked");
    const { width, height } = canvas;
    const small = await makeSmall(canvas);
    if (isSeeThrough(small)) throw problem("tooLarge"); // nothing was drawn, not even the white
    const blob = await toBlob(canvas, TYPES[kind], quality);
    free(canvas);
    if (!blob || blob.type !== TYPES[kind]) throw problem("tooLarge");
    await check({ sample: takeSample(small) }, blob, { width, height });
    return blob;
  }

  // Draws a picture in its new size, and closes it.
  async function draw(picture, { width, height, kind }) {
    const [canvas, pen] = makeCanvas(width, height);
    if (kind === "JPG") {
      pen.fillStyle = "white"; // a JPG can't be see-through, and would show black
      pen.fillRect(0, 0, width, height);
    }
    const shrunk = await shrink(picture, width, height);
    pen.drawImage(shrunk, 0, 0, width, height);
    shrunk.close();
    return canvas;
  }

  // createImageBitmap() does this better than drawing: Firefox would skip pixels, which breaks small text.
  // Between one and a half and two times smaller, Chromium does that too. Then it goes through twice
  // the new size first, so that every new pixel is made of four.
  async function shrink(picture, width, height) {
    const times = Math.max(picture.width / width, picture.height / height);
    if (times > 1.5 && times < 2 && width * height < 6e6) picture = await resize(picture, width * 2, height * 2);
    return times === 1 ? picture : resize(picture, width, height);
  }
  async function resize(picture, width, height) {
    const resized = await createImageBitmap(picture, { resizeWidth: width, resizeHeight: height, resizeQuality: "high" });
    picture.close?.();
    return resized;
  }

  function makeCanvas(width, height, settings) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const pen = canvas.getContext("2d", settings);
    if (!pen) throw problem("tooLarge");
    pen.imageSmoothingQuality = "high";
    return [canvas, pen];
  }
  function toBlob(canvas, type, quality) {
    return new Promise(function (done) { canvas.toBlob(done, type, quality); });
  }
  // Phones allow only so much memory for canvases, and take their time to give it back.
  function free(canvas) { canvas.width = canvas.height = 0; }

  // ---------------------------------------------------------------------------
  // 4. Checking
  // ---------------------------------------------------------------------------

  const SMALL = 360; // the longest side, in pixels
  async function makeSmall(picture) {
    const scale = Math.min(1, SMALL / Math.max(picture.width, picture.height));
    const [canvas, pen] = makeCanvas(Math.max(1, Math.round(picture.width * scale)), Math.max(1, Math.round(picture.height * scale)));
    const small = await createImageBitmap(picture, { resizeWidth: canvas.width, resizeHeight: canvas.height, resizeQuality: "high" });
    pen.drawImage(small, 0, 0, canvas.width, canvas.height);
    small.close();
    return canvas;
  }

  // Opens the new file and compares it with the old one. Gives a small canvas that shows it.
  async function check({ sample }, blob, { width, height }) {
    if (isBlocked()) throw problem("blocked");
    const picture = await createImageBitmap(blob).catch(function () { return null; });
    if (picture && picture.width === width && picture.height === height) {
      const small = await makeSmall(picture);
      picture.close();
      if (isAlike(sample, takeSample(small))) return small;
    }
    throw problem("tooLarge"); // some phones give an empty picture then
  }

  // The colors of a picture as 8 by 8 pixels, on white.
  const CELLS = 8;
  function takeSample(small) {
    const [canvas, pen] = makeCanvas(CELLS * 4, CELLS * 4, { willReadFrequently: true });
    pen.fillStyle = "white";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(small, 0, 0, canvas.width, canvas.height);
    const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
    const sums = new Array(CELLS * CELLS * 3).fill(0);
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const cell = (y >> 2) * CELLS + (x >> 2);
        for (let c = 0; c < 3; c++) sums[cell * 3 + c] += data[(y * canvas.width + x) * 4 + c] / 16;
      }
    }
    return sums;
  }
  // Saving with a low quality moves these colors by a few steps of 255, and a bit more in tiny pictures.
  // An empty picture is far off, or has no differences in it at all.
  function isAlike(one, other) {
    const apart = one.reduce(function (sum, value, i) { return sum + Math.abs(value - other[i]); }, 0) / one.length;
    const range = function (sample) { return Math.max(...sample) - Math.min(...sample); };
    return apart < 25 && !(range(other) < 3 && range(one) > 12);
  }

  function isSeeThrough(small) {
    const { data } = small.getContext("2d").getImageData(0, 0, small.width, small.height);
    for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
    return false;
  }

  // Does the browser spoil what a page reads from a canvas? Draws two colors and looks at them.
  function isBlocked() {
    const [, pen] = makeCanvas(32, 32, { willReadFrequently: true });
    pen.fillStyle = "#c02040";
    pen.fillRect(0, 0, 32, 32);
    pen.fillStyle = "#20a060";
    pen.fillRect(0, 0, 32, 16);
    const { data } = pen.getImageData(0, 0, 32, 32);
    return data.some(function (value, i) {
      return Math.abs(value - (i < data.length / 2 ? [0x20, 0xa0, 0x60, 255] : [0xc0, 0x20, 0x40, 255])[i % 4]) > 8;
    });
  }

  // ---------------------------------------------------------------------------
  // 5. WebP: a row of parts, each with a name of four letters, a length and data
  // ---------------------------------------------------------------------------

  function* readParts(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const last = Math.min(bytes.length, 8 + view.getUint32(4, true));
    for (let at = 12; at + 8 <= last;) {
      const start = at + 8, end = start + view.getUint32(at + 4, true);
      yield { name: textAt(bytes, at, 4), at, start, end };
      at = end + (end & 1); // the next one begins at an even place
    }
  }

  // The first byte of VP8X says what else is in the file.
  const MOVES = 2, HAS_XMP = 4, HAS_EXIF = 8;
  const SHOWN = ["VP8X", "ICCP", "ALPH", "VP8 ", "VP8L", "ANIM", "ANMF"]; // the last two are for moving ones
  function cleanWebp(bytes) {
    const kept = [];
    for (const { name, at, start, end } of readParts(bytes)) {
      if (!SHOWN.includes(name)) continue;
      if (end > bytes.length) throw problem("damaged");
      const part = new Uint8Array(end - at + (end & 1));
      part.set(bytes.subarray(at, end));
      if (name === "VP8X") part[start - at] &= ~(HAS_XMP | HAS_EXIF);
      kept.push(part);
    }
    const size = kept.reduce(function (sum, part) { return sum + part.length; }, 12);
    const made = new Uint8Array(size);
    made.set(bytes.subarray(0, 12));
    new DataView(made.buffer).setUint32(4, size - 8, true);
    let at = 12;
    for (const part of kept) {
      made.set(part, at);
      at += part.length;
    }
    return made;
  }

  // ---------------------------------------------------------------------------
  // 6. For a PDF
  // ---------------------------------------------------------------------------

  // The new JPG is hard to tell from the WebP. For most photos it's two to three times as large, and with every pixel, it would be
  // about eight times.
  const BEST = 0.95;
  // But a JPG from Chromium has only half of the color details, which blurs the edges of logos, icons and stickers. So up to this many
  // pixels, an image keeps all of them when they take no more than this many bytes. Photos of that size take more.
  const FEW_PIXELS = 1e6, FEW_BYTES = 3e5;

  // Opens a WebP for a PDF, and gives a picture like openImage() in image-work.js. "moves" says that it's only the first one of several.
  // A WebP that was saved without loss, as many screenshots are, keeps every pixel. Most others become a JPG.
  // Fails with "damaged", "tooLarge" when the device can't do it, or "blocked" when the browser spoils it.
  async function openWebp(bytes) {
    const image = { moves: false, turns: 0, mirrored: false };
    let isExact = false, profile = null, source;
    try {
      READERS.WebP(bytes, image);
      for (const { name, start, end } of readParts(bytes)) {
        if (name === "VP8L") isExact = true;
        if (name === "ICCP") profile = checkProfile(bytes.slice(start, end), "RGB");
      }
      source = new Blob([cleanWebp(bytes)], { type: TYPES.WebP });
    } catch (error) { image.isBroken = true; }
    if (image.isBroken) throw problem("damaged");

    // The numbers stay as they are, because the PDF gets the color profile too.
    const picture = await createImageBitmap(source, { colorSpaceConversion: "none" }).catch(function () { throw problem("damaged"); });
    const { width, height } = picture, { moves, turns, mirrored } = image;
    const facts = { width, height, turns, mirrored, moves, color: "RGB", bits: 8, profile, preview: source };
    const keepAll = async function (pixels) { return { ...facts, data: await deflate(await filter(pixels, width, 3)), filter: "FlateDecode" }; };

    const pixels = isExact && await readExactly(source);
    if (pixels) {
      picture.close();
      return keepAll(pixels);
    }
    const mayKeep = isExact || width * height <= FEW_PIXELS;
    const [canvas, pen] = makeCanvas(width, height, { willReadFrequently: mayKeep });
    pen.fillStyle = "white"; // behind see-through parts, like the page
    pen.fillRect(0, 0, width, height);
    pen.drawImage(picture, 0, 0);
    picture.close();
    if (mayKeep) {
      if (isBlocked()) throw problem("blocked");
      const drawn = dropAlpha(pen.getImageData(0, 0, width, height).data);
      if (!drawn) throw problem("tooLarge"); // nothing was drawn, not even the white
      const kept = await keepAll(drawn);
      if (isExact || kept.data.size <= FEW_BYTES) {
        free(canvas);
        return kept;
      }
    }
    const jpg = await savePage(canvas, "JPG", BEST);
    const { data, filter: packed } = await window.ImageWork.openImage(new Uint8Array(await jpg.arrayBuffer()));
    // A JPG opens much faster than a WebP. But without the profile, it would show other colors.
    return { ...facts, data, filter: packed, preview: profile ? source : data };
  }

  // Gives the pixels without a canvas, which some browsers change a little. It gives null for a picture with see-through parts, which
  // browsers don't store in the same way, and when the browser can't do it. Don't use it for a WebP that was saved with loss: Chromium
  // then takes a short cut with the colors, up to 56 of 255 away from what it shows.
  async function readExactly(source) {
    try {
      const decoder = new ImageDecoder({ data: await source.arrayBuffer(), type: source.type, colorSpaceConversion: "none" });
      const { image } = await decoder.decode();
      const pixels = new Uint8Array(image.allocationSize({ format: "RGBA" }));
      await image.copyTo(pixels, { format: "RGBA" });
      image.close();
      decoder.close();
      return dropAlpha(pixels);
    } catch (error) {
      return null;
    }
  }

  // Red, green and blue for every pixel, without the fourth number. Gives null when one of them is see-through.
  function dropAlpha(pixels) {
    const colors = new Uint8Array(pixels.length / 4 * 3);
    for (let from = 0, to = 0; from < pixels.length; from += 4) {
      if (pixels[from + 3] !== 255) return null;
      colors[to++] = pixels[from];
      colors[to++] = pixels[from + 1];
      colors[to++] = pixels[from + 2];
    }
    return colors;
  }

  window.ResizeWork = {
    openImage, openWebp, planSize, planKind, canSaveWebp, makeImage, savePage, cleanWebp, // the last one for tests.js
    tools: { isAlike, isBlocked }, // for shrink-work.js and compress-work.js
  };
})();
