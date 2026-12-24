// PDF & Image Toolbox: the work on images, and making a PDF of them. No interface code here.
//
// 1. Opening  telling what kind of image a file is
// 2. JPG      taking the picture out, without the data hidden around it
// 3. PNG      the same, and putting see-through pictures on white
// 4. Pages    where the picture goes on its page
// 5. PDF      writing the file
//
// A PDF can hold the picture data of a JPG as it is, and that of most PNGs. So nothing gets
// blurry, and it's quick. Such a PDF is simple enough to write here, without the PDF library:
// the pictures are never copied, which saves memory on phones.
//
// Don't read pixels from a canvas instead. Some browsers change them a little, or completely,
// so that sites can't recognize the user by them.

(function () {
  "use strict";

  // An error with a code, as in pdf-work.js. The interface turns the code into words.
  function problem(code, kind) {
    return Object.assign(new Error(code), { code, kind });
  }

  function textAt(bytes, start, length) {
    return String.fromCharCode(...bytes.subarray(start, start + length));
  }

  // ---------------------------------------------------------------------------
  // 1. Opening
  // ---------------------------------------------------------------------------

  // Gives a picture that is ready for a PDF:
  //   width, height    in pixels, as stored
  //   turns, mirrored  how to show it: mirrored first, then turned right this many quarters
  //   data             a Blob, compressed the way "filter" says
  //   color, bits, palette, profile, inverted   what the numbers in the data mean
  //   preview          a Blob the browser can show, not turned or mirrored
  //   incomplete       the end of the file is missing, but some of the picture is there
  // Otherwise fails with one of these codes: "notImage", "otherImage" (with its kind), "damaged".
  async function openImage(bytes) {
    const kind = findKind(bytes);
    if (kind !== "JPG" && kind !== "PNG") throw kind ? problem("otherImage", kind) : problem("notImage");
    try {
      return await (kind === "JPG" ? openJpg(bytes) : openPng(bytes));
    } catch (error) {
      throw problem("damaged");
    }
  }

  // Firefox can't show a JPG from a Blob of several parts, so this makes it one.
  async function join(parts, type) {
    return new Blob([await new Blob(parts).arrayBuffer()], { type });
  }

  // Files are told apart by how they start. The name can be wrong.
  function findKind(bytes) {
    const start = textAt(bytes, 0, 12);
    if (start.startsWith("\xff\xd8\xff")) return "JPG";
    if (start.startsWith("\x89PNG\r\n\x1a\n")) return "PNG";
    if (/^GIF8/.test(start)) return "GIF";
    if (/^RIFF[^]{4}WEBP/.test(start)) return "WebP";
    if (/^(II\*\0|MM\0\*)/.test(start)) return "TIFF";
    if (/^BM/.test(start)) return "BMP";
    if (/^[^]{4}ftypavi[fs]/.test(start)) return "AVIF";
    if (/^[^]{4}ftyp(he[iv]|mif1|msf1)/.test(start)) return "HEIC";
    return null;
  }

  // ---------------------------------------------------------------------------
  // 2. JPG: a row of segments, each with a marker (FF and a number) and a length
  // ---------------------------------------------------------------------------

  // Gives the segments one by one, as { marker, at, start, end }: "at" is where it begins, and
  // its data goes from "start" to "end". The last one, "end of image", is missing in a cut file.
  function* readSegments(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    let at = 2;
    while (at + 1 < bytes.length) {
      const marker = bytes[at + 1];
      if (bytes[at] !== 0xff || marker === 0xff) { at++; continue; } // filler
      if (marker === END_OF_IMAGE) {
        yield { marker, at, start: at + 2, end: at + 2 };
        return;
      }
      if (marker < 0xc0 || (marker >= 0xd0 && marker <= 0xd8)) { at += 2; continue; } // no length
      if (at + 4 > bytes.length) return;
      let end = at + 2 + view.getUint16(at + 2);
      if (marker === 0xda) end = endOfScan(bytes, end);
      yield { marker, at, start: at + 4, end };
      at = end;
    }
  }
  const END_OF_IMAGE = 0xd9;

  // What an extra segment holds, from programs and cameras: "Adobe" (how the colors are stored),
  // "JFIF" (the same, and a small preview if it's long), "Exif", "ICC_PROFILE" and so on.
  // A segment that belongs to the picture gives null.
  function findExtra(bytes, { marker, start, end }) {
    if (marker === 0xfe) return "comment";
    if (marker < 0xe0 || marker > 0xef) return null;
    const name = { 0xe0: "JFIF", 0xe1: "Exif", 0xe2: "ICC_PROFILE", 0xee: "Adobe" }[marker];
    return name && textAt(bytes.subarray(0, end), start, name.length) === name ? name : "other";
  }

  // Keeps only what is needed to draw the picture. Left out are the place and time a photo was
  // taken, the small preview of it (which can still show what was cut off), and what phones add
  // after the picture, such as a short video.
  async function openJpg(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const kept = [bytes.subarray(0, 2)];
    const profile = [];
    let size = null, orientation = 1, adobe = false, ended = false;

    for (const segment of readSegments(bytes)) {
      const { marker, at, start, end } = segment;
      const extra = findExtra(bytes, segment);
      if (marker === END_OF_IMAGE) ended = true;
      else if (!extra || extra === "Adobe") kept.push(bytes.subarray(at, end));

      if (extra === "Adobe") adobe = true;
      if (extra === "Exif") orientation = findOrientation(bytes.subarray(start + 6, end));
      if (extra === "ICC_PROFILE") profile[bytes[start + 12]] = bytes.subarray(start + 14, end);
      if (!size && marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        size = { bits: bytes[start], height: view.getUint16(start + 1), width: view.getUint16(start + 3), parts: bytes[start + 5] };
      }
    }

    const color = size && { 1: "Gray", 3: "RGB", 4: "CMYK" }[size.parts];
    if (!color || size.bits !== 8 || !size.width || !size.height) throw problem("damaged");
    kept.push(new Uint8Array([0xff, END_OF_IMAGE]));
    const data = await join(kept, "image/jpeg");
    return {
      width: size.width, height: size.height, ...ORIENTATIONS[orientation],
      data, filter: "DCTDecode", color, bits: 8, inverted: color === "CMYK" && adobe,
      profile: checkProfile(new Uint8Array(profile.flatMap(function (part) { return Array.from(part); })), color),
      preview: data, incomplete: !ended,
    };
  }

  // For a JPG that is in a PDF already: finds the same hidden data. Gives a list of
  // { from, to, exif }, which is empty when there is none or when it isn't a JPG.
  function findHidden(bytes) {
    const first = textAt(bytes, 0, 1024).indexOf("\xff\xd8\xff"); // PDF programs skip what is before it
    if (first < 0) return [];
    const hidden = first ? [{ from: 0, to: first }] : [];
    const jpg = bytes.subarray(first);
    for (const segment of readSegments(jpg)) {
      const { marker, at, start, end } = segment;
      const extra = findExtra(jpg, segment);
      // Without these, some programs would show other colors. But a long JFIF has a preview.
      const needed = extra === "Adobe" || extra === "ICC_PROFILE" || (extra === "JFIF" && end - start <= 14);
      if (extra && !needed) {
        hidden.push({ from: first + at, to: first + end, exif: extra === "Exif" ? jpg.subarray(start + 6, end) : null });
      }
      // What comes after the picture, such as a video. One or two bytes are just a line break.
      if (marker === END_OF_IMAGE && jpg.length - end > 2) hidden.push({ from: first + end, to: bytes.length });
    }
    return hidden;
  }

  // Takes the hidden data out of a JPG and changes nothing else. Gives the same bytes when there
  // is none.
  function cleanJpg(bytes) {
    const hidden = findHidden(bytes);
    if (!hidden.length) return bytes;
    const kept = [];
    let at = 0;
    for (const { from, to } of hidden) {
      kept.push(bytes.subarray(at, from));
      at = to;
    }
    kept.push(bytes.subarray(at));
    const clean = new Uint8Array(kept.reduce(function (sum, part) { return sum + part.length; }, 0));
    at = 0;
    for (const part of kept) {
      clean.set(part, at);
      at += part.length;
    }
    return clean;
  }

  // Tells what the hidden data of a JPG says: { place, time, camera, name }, or null without any.
  function readHidden(bytes) {
    const hidden = findHidden(bytes);
    const found = hidden.find(function (part) { return part.exif; });
    return hidden.length ? readExif(found ? found.exif : new Uint8Array(0)) : null;
  }

  // The picture itself has no length. It ends at the next marker that isn't part of it.
  function endOfScan(bytes, at) {
    while (true) {
      at = bytes.indexOf(0xff, at);
      if (at < 0 || at + 1 >= bytes.length) return bytes.length;
      const next = bytes[at + 1];
      if (next !== 0 && next !== 0xff && !(next >= 0xd0 && next <= 0xd7)) return at;
      at += next === 0xff ? 1 : 2;
    }
  }

  // Phones store a photo the way the sensor saw it, with a number from 1 to 8 for how to show it.
  const ORIENTATIONS = [
    null,
    { turns: 0, mirrored: false }, { turns: 0, mirrored: true }, { turns: 2, mirrored: false }, { turns: 2, mirrored: true },
    { turns: 3, mirrored: true }, { turns: 1, mirrored: false }, { turns: 1, mirrored: true }, { turns: 3, mirrored: false },
  ];

  // Exif data is a small TIFF file: lists of entries, each with a number that says what it is.
  // Gives { tag, type, count, at } for each entry of one list, where its value begins at "at".
  function* readEntries(view, list, little) {
    for (let i = 0; i < view.getUint16(list, little); i++) {
      const entry = list + 2 + i * 12;
      const type = view.getUint16(entry + 2, little), count = view.getUint32(entry + 4, little);
      const size = count * ({ 3: 2, 4: 4, 5: 8, 9: 4, 10: 8 }[type] || 1);
      yield { tag: view.getUint16(entry, little), type, count, at: size > 4 ? view.getUint32(entry + 8, little) : entry + 8 };
    }
  }
  function openExif(exif) {
    const view = new DataView(exif.buffer, exif.byteOffset, exif.length);
    const little = view.getUint16(0) === 0x4949;
    return { view, little, first: view.getUint32(4, little) };
  }

  // Finds the number for how to show a photo. Without a good one it's 1.
  function findOrientation(exif) {
    try {
      const { view, little, first } = openExif(exif);
      for (const { tag, at } of readEntries(view, first, little)) {
        if (tag !== 0x0112) continue;
        const value = view.getUint16(at, little);
        return ORIENTATIONS[value] ? value : 1;
      }
    } catch (error) { /* cut off */ }
    return 1;
  }

  // Finds what Exif data tells about the person: { place, time, camera, name }, each a text or "".
  function readExif(exif) {
    const texts = {}, places = {};
    try {
      const { view, little, first } = openExif(exif);
      const text = function ({ at, count }) { return new TextDecoder().decode(exif.subarray(at, at + count)).split("\0")[0].trim(); };
      const number = function (at) { return view.getUint32(at, little) / view.getUint32(at + 4, little); };
      const lists = [first];
      while (lists.length) {
        for (const entry of readEntries(view, lists.pop(), little)) {
          const { tag, type, at } = entry;
          if (tag === 0x8769) lists.push(view.getUint32(at, little)); // more about the photo
          else if (tag === 0x8825) { // the place: a list of its own
            for (const part of readEntries(view, view.getUint32(at, little), little)) {
              if (part.tag === 1 || part.tag === 3) places[part.tag] = text(part);
              if ((part.tag === 2 || part.tag === 4) && part.count === 3) {
                places[part.tag] = number(part.at) + number(part.at + 8) / 60 + number(part.at + 16) / 3600;
              }
            }
          } else if (type === 2) texts[tag] = text(entry);
        }
      }
    } catch (error) { /* cut off: keep what was found */ }

    const maker = texts[0x010f] || "", model = texts[0x0110] || "";
    const north = places[2] * (places[1] === "S" ? -1 : 1), east = places[4] * (places[3] === "W" ? -1 : 1);
    return {
      place: Math.abs(north) + Math.abs(east) > 0 ? north.toFixed(5) + ", " + east.toFixed(5) : "",
      time: (texts[0x9003] || texts[0x0132] || "").replace(/^(\d{4}):(\d\d):(\d\d)/, "$1-$2-$3"),
      camera: model.toLowerCase().startsWith(maker.toLowerCase()) ? model : (maker + " " + model).trim(),
      name: texts[0xa430] || texts[0x013b] || "",
    };
  }

  // A color profile says exactly which red "red" is. It must fit the colors of the picture.
  function checkProfile(bytes, color) {
    return bytes.length > 128 && textAt(bytes, 16, 4) === { Gray: "GRAY", RGB: "RGB ", CMYK: "CMYK" }[color] ? bytes : null;
  }

  // ---------------------------------------------------------------------------
  // 3. PNG: a row of chunks, each with a length, a name, data and a check sum
  // ---------------------------------------------------------------------------

  // How many numbers a pixel has, for each type of PNG: gray, color, palette, and gray and
  // color with alpha (how much a pixel covers what is behind it).
  const SAMPLES = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

  async function openPng(bytes) {
    const png = readChunks(bytes);
    const { width, height, depth, type, step, rowBytes } = png;
    const gray = type === 0 || type === 4;
    const image = {
      width, height, ...ORIENTATIONS[png.orientation], filter: "FlateDecode", color: gray ? "Gray" : "RGB", bits: 8,
      profile: png.profile && checkProfile(await inflateAll(png.profile), gray ? "Gray" : "RGB"),
      preview: await join(png.kept, "image/png"),
    };

    // Most PNGs can go in as they are.
    const covers = type < 4 && !png.alpha;
    if (covers && !png.interlaced && depth <= 8) {
      return { ...image, data: new Blob(png.data), bits: depth, palette: png.palette };
    }

    const raw = await inflate(png.data, sizeOf(png));
    // Screenshots often have alpha that isn't used. The numbers of a pixel are stored apart from
    // each other, so what isn't needed can be dropped without unpacking the rest. A PDF doesn't
    // need the second byte of 16-bit numbers either: no screen or printer shows the difference.
    if (!png.interlaced && !png.alpha && (covers || isOpaque(png, raw))) {
      const size = depth / 8;
      const wanted = gray ? [0] : [0, size, 2 * size];
      return { ...image, data: await deflate(pick(raw, rowBytes, step, wanted)) };
    }
    return { ...image, data: await deflate(filter(await flatten(png, raw), width, gray ? 1 : 3)) };
  }

  function readChunks(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const png = { data: [], kept: [bytes.subarray(0, 8)], orientation: 1, ended: false };
    let at = 8;
    while (at + 8 <= bytes.length && !png.ended) {
      const start = at + 8, end = start + view.getUint32(at) + 4;
      const name = textAt(bytes, at + 4, 4);
      const data = bytes.subarray(start, end - 4);
      if (name === "IHDR") {
        Object.assign(png, {
          width: view.getUint32(start), height: view.getUint32(start + 4), depth: data[8], type: data[9], interlaced: data[12] === 1,
        });
      } else if (name === "PLTE") png.palette = data;
      else if (name === "tRNS") png.alpha = data;
      else if (name === "IDAT") png.data.push(data);
      else if (name === "IEND") png.ended = true;
      else if (name === "eXIf") png.orientation = findOrientation(data);
      else if (name === "iCCP") png.profile = data.subarray(data.indexOf(0) + 2);
      if (["IHDR", "PLTE", "tRNS", "IDAT", "IEND"].includes(name)) png.kept.push(bytes.subarray(at, end));
      at = end;
    }

    const bits = SAMPLES[png.type] * png.depth;
    if (!bits || !png.width || !png.height || !png.data.length || !png.ended || (png.type === 3 && !png.palette)) throw problem("damaged");
    if (png.type !== 3) png.palette = null;
    png.step = Math.max(1, bits / 8); // bytes from one pixel to the next
    png.rowBytes = Math.ceil(png.width * bits / 8);
    return png;
  }

  // Interlaced PNGs come in seven rounds, from coarse to fine. Each is a smaller picture with
  // every "across"th pixel of every "down"th row, starting at "left" and "top".
  const ROUNDS = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];

  function roundsOf(png) {
    const bits = SAMPLES[png.type] * png.depth;
    return (png.interlaced ? ROUNDS : [[0, 0, 1, 1]]).map(function ([left, top, across, down]) {
      const columns = Math.ceil((png.width - left) / across);
      const rows = columns > 0 ? Math.max(0, Math.ceil((png.height - top) / down)) : 0;
      return { left, top, across, down, columns, rows, rowBytes: Math.ceil(columns * bits / 8) };
    });
  }
  function sizeOf(png) {
    return roundsOf(png).reduce(function (sum, round) { return sum + round.rows * (round.rowBytes + 1); }, 0);
  }

  // Before packing, a PNG replaces each byte by the difference to the bytes near it: to its
  // left, above, or both. The first byte of every row says which. This takes that back.
  function unfilter(rows, rowBytes, step) {
    const full = rowBytes + 1;
    for (let start = 0; start < rows.length; start += full) {
      const kind = rows[start];
      for (let i = start + 1; i < start + full; i++) {
        const hasLeft = i - start > step;
        const left = hasLeft ? rows[i - step] : 0;
        const above = start ? rows[i - full] : 0;
        if (kind === 1) rows[i] += left;
        else if (kind === 2) rows[i] += above;
        else if (kind === 3) rows[i] += (left + above) >> 1;
        else if (kind === 4) rows[i] += nearest(left, above, hasLeft && start ? rows[i - full - step] : 0);
      }
    }
    return rows;
  }
  // The rule that PNG calls "Paeth".
  function nearest(left, above, corner) {
    const toLeft = Math.abs(above - corner), toAbove = Math.abs(left - corner), toCorner = Math.abs(left + above - 2 * corner);
    return toLeft <= toAbove && toLeft <= toCorner ? left : toAbove <= toCorner ? above : corner;
  }

  // The other way around, always with that rule: it does well for all kinds of pictures.
  function filter(pixels, width, step) {
    const rowBytes = width * step, height = pixels.length / rowBytes;
    const rows = new Uint8Array(height * (rowBytes + 1));
    for (let y = 0, from = 0, to = 0; y < height; y++) {
      rows[to++] = 4;
      for (let x = 0; x < rowBytes; x++, from++) {
        const left = x >= step ? pixels[from - step] : 0;
        const above = y ? pixels[from - rowBytes] : 0;
        rows[to++] = pixels[from] - nearest(left, above, x >= step && y ? pixels[from - rowBytes - step] : 0);
      }
    }
    return rows;
  }

  // Takes some bytes of every pixel, still filtered.
  function pick(rows, rowBytes, step, wanted) {
    const result = new Uint8Array(rows.length / (rowBytes + 1) * (rowBytes / step * wanted.length + 1));
    let to = 0;
    for (let start = 0; start < rows.length; start += rowBytes + 1) {
      result[to++] = rows[start];
      for (let i = start + 1; i <= start + rowBytes; i += step) {
        for (const extra of wanted) result[to++] = rows[i + extra];
      }
    }
    return result;
  }

  function isOpaque(png, raw) {
    const alpha = unfilter(pick(raw, png.rowBytes, png.step, [png.step - png.depth / 8]), png.width, 1);
    return alpha.every(function (value, i) { return value === 255 || i % (png.width + 1) === 0; });
  }

  // Gives every pixel as gray, or as red, green and blue, on white like the page. What was
  // hidden behind see-through pixels is gone then, too.
  async function flatten(png, raw) {
    const { width, height, depth, type, palette, alpha } = png;
    const samples = SAMPLES[type], most = 2 ** depth - 1;
    const colors = type === 0 || type === 4 ? 1 : 3;
    const result = new Uint8Array(width * height * colors);
    // Without an alpha of its own, a PNG can name one color that is see-through.
    const clear = alpha && type !== 3 ? Array.from({ length: colors }, function (_, c) { return alpha[2 * c] << 8 | alpha[2 * c + 1]; }) : null;
    let start = 0, paused = Date.now();

    for (const { left, top, across, down, columns, rows, rowBytes } of roundsOf(png)) {
      const part = unfilter(raw.subarray(start, start + rows * (rowBytes + 1)), rowBytes, png.step);
      start += part.length;
      for (let row = 0; row < rows; row++) {
        const from = row * (rowBytes + 1) + 1;
        let to = ((top + row * down) * width + left) * colors;
        for (let column = 0; column < columns; column++, to += across * colors) {
          const read = function (sample) {
            const i = column * samples + sample;
            if (depth === 8) return part[from + i];
            if (depth === 16) return part[from + 2 * i] << 8 | part[from + 2 * i + 1];
            return part[from + (i * depth >> 3)] >> (8 - depth - (i * depth & 7)) & most; // several in one byte
          };
          let cover = 1; // 0 is see-through
          if (type === 3) cover = alpha && read(0) < alpha.length ? alpha[read(0)] / 255 : 1;
          else if (samples > colors) cover = read(colors) / most;
          else if (clear && clear.every(function (value, c) { return value === read(c); })) cover = 0;
          for (let c = 0; c < colors; c++) {
            const value = type === 3 ? palette[read(0) * 3 + c] : read(c) * 255 / most;
            result[to + c] = Math.round(255 + (value - 255) * cover);
          }
        }
        // Let the browser react now and then, so the page doesn't seem stuck.
        if (Date.now() - paused > 100) {
          await new Promise(function (done) { setTimeout(done, 0); });
          paused = Date.now();
        }
      }
    }
    return result;
  }

  // The browser's own zip functions.
  function deflate(bytes) {
    return new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"))).blob();
  }
  function unpack(parts) {
    return new Blob(parts).stream().pipeThrough(new DecompressionStream("deflate"));
  }
  async function inflateAll(part) {
    // A profile that can't be read isn't worth losing the picture for.
    try { return new Uint8Array(await new Response(unpack([part])).arrayBuffer()); } catch (error) { return new Uint8Array(); }
  }
  async function inflate(parts, size) {
    const result = new Uint8Array(size);
    const reader = unpack(parts).getReader();
    for (let at = 0; at < size;) {
      const { done, value } = await reader.read();
      if (done) throw problem("damaged");
      result.set(value.subarray(0, size - at), at);
      at += value.length;
    }
    reader.cancel().catch(function () {});
    return result;
  }

  // ---------------------------------------------------------------------------
  // 4. Pages. Sizes in a PDF are in points: 72 to an inch.
  // ---------------------------------------------------------------------------

  const PAPER = { a4: [595.28, 841.89], letter: [612, 792] };
  const LONGEST = 14400; // the longest page that PDF programs open

  // Gives the page and the size of the picture in the middle of it: { width, height, across,
  // down }. "size" is "a4", "letter" or "image", for a page with the shape of the picture.
  function placeImage(image, size) {
    const sideways = image.turns % 2 === 1;
    const wide = sideways ? image.height : image.width;
    const high = sideways ? image.width : image.height;
    const [short, long] = PAPER[size] || PAPER.a4;
    // A pixel never gets larger than a point, or small images would look blurry.
    if (!PAPER[size]) {
      // About as large as A4. Long ones, such as screenshots of a whole chat, stay readable.
      const scale = Math.min(1, short / Math.min(wide, high), LONGEST / Math.max(wide, high));
      const across = wide * scale, down = high * scale;
      return { width: Math.max(3, across), height: Math.max(3, down), across, down };
    }
    // The page lies on its side for wide pictures.
    const [width, height] = wide > high ? [long, short] : [short, long];
    const scale = Math.min(1, width / wide, height / high);
    return { width, height, across: wide * scale, down: high * scale };
  }

  // ---------------------------------------------------------------------------
  // 5. PDF
  // ---------------------------------------------------------------------------

  // Gives a PDF, as a Blob, with one page for each image. It has no title, author or dates.
  function makeImagePdf(images, size) {
    const parts = []; // text, bytes and Blobs
    const starts = []; // where each object starts. Objects are numbered from 1.
    let length = 0, last = 0;

    const write = function (part) {
      parts.push(part);
      length += part.size ?? part.length;
    };
    const writeObject = function (number, dict, stream) {
      starts[number] = length;
      const extra = stream ? " /Length " + (stream.size ?? stream.length) : "";
      write(number + " 0 obj\n<< " + dict + extra + " >>\n");
      if (stream) for (const part of ["stream\n", stream, "\nendstream\n"]) write(part);
      write("endobj\n");
      return number;
    };

    write("%PDF-1.7\n");
    write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // says that it isn't plain text
    const catalog = ++last, list = ++last;
    writeObject(catalog, "/Type /Catalog /Pages " + list + " 0 R");

    const pages = images.map(function (image) {
      const place = placeImage(image, size);
      const profile = image.profile &&
        writeObject(++last, "/N " + { Gray: 1, RGB: 3, CMYK: 4 }[image.color] + " /Alternate /Device" + image.color, image.profile);
      const picture = writeObject(++last, describe(image, profile), image.data);
      const drawing = writeObject(++last, "", "q " + matrix(image, place) + " cm /Image Do Q");
      return writeObject(++last, "/Type /Page /Parent " + list + " 0 R /MediaBox [0 0 " + short(place.width) + " " + short(place.height) + "]" +
        " /Resources << /XObject << /Image " + picture + " 0 R >> >> /Contents " + drawing + " 0 R");
    });
    writeObject(list, "/Type /Pages /Count " + pages.length + " /Kids [" + pages.map(function (page) { return page + " 0 R"; }).join(" ") + "]");

    const table = length;
    write("xref\n0 " + (last + 1) + "\n0000000000 65535 f \n");
    for (let i = 1; i <= last; i++) write(String(starts[i]).padStart(10, "0") + " 00000 n \n");
    write("trailer\n<< /Size " + (last + 1) + " /Root " + catalog + " 0 R >>\nstartxref\n" + table + "\n%%EOF\n");
    return new Blob(parts, { type: "application/pdf" });
  }

  function describe(image, profile) {
    const { width, height, bits, palette } = image;
    let color = profile ? "[/ICCBased " + profile + " 0 R]" : "/Device" + image.color;
    if (palette) {
      const hex = Array.from(palette, function (byte) { return byte.toString(16).padStart(2, "0"); }).join("");
      color = "[/Indexed " + color + " " + (Math.floor(palette.length / 3) - 1) + " <" + hex + ">]";
    }
    let dict = "/Type /XObject /Subtype /Image /Width " + width + " /Height " + height +
      " /ColorSpace " + color + " /BitsPerComponent " + bits + " /Filter /" + image.filter;
    if (image.filter === "FlateDecode") {
      const colors = palette || image.color === "Gray" ? 1 : 3;
      dict += " /DecodeParms << /Predictor 15 /Colors " + colors + " /BitsPerComponent " + bits + " /Columns " + width + " >>";
    }
    if (image.inverted) dict += " /Decode [1 0 1 0 1 0 1 0]"; // Adobe programs store CMYK the other way around
    return dict;
  }

  // A PDF draws every picture as a square of 1 by 1 point. These six numbers stretch it,
  // mirror and turn it, and move it to the middle of the page.
  function matrix(image, place) {
    const sideways = image.turns % 2 === 1;
    const wide = (sideways ? place.down : place.across) * (image.mirrored ? -1 : 1);
    const high = sideways ? place.across : place.down;
    const cos = [1, 0, -1, 0][image.turns], sin = [0, 1, 0, -1][image.turns];
    const [a, b, c, d] = [cos * wide, -sin * wide, sin * high, cos * high];
    return [a, b, c, d, (place.width - a - c) / 2, (place.height - b - d) / 2].map(short).join(" ");
  }
  function short(number) { return String(Number(number.toFixed(3))); }

  window.ImageWork = { openImage, cleanJpg, readHidden, placeImage, makeImagePdf, unfilter }; // the last one for tests.js
})();
