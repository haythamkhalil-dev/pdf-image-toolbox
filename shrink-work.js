// PDF & Image Toolbox: making the images of a PDF smaller, beside the page. No interface code here.
//
// 1. Pictures   opening an image, and shrinking it
// 2. Gray JPG   saving gray images, which a canvas can't do
// 3. Checking   whether the new image shows the same picture
// 4. Close look the same piece of an image before and after
// 5. One image  doing all of it
// 6. Workers    starting this beside the page
//
// The page would freeze while it makes hundreds of images. So this runs in workers, which use the other cores of the
// processor. From a folder, Chromium only starts a worker from text. That's why everything it needs is in one function,
// shrinkWork(): the page hands over its text. Older browsers, which can't draw in a worker, run it on the page.
//
// The numbers of a color picture keep the meaning they had: the PDF says which red its "red" is, and that isn't
// touched. So no color profile may be used when a picture is opened here.

(function () {
  "use strict";

  // These work in the text of the worker too: they have the same names there.
  const { unfilter, nearest, isAlike } = { ...window.ImageWork.tools, ...window.ResizeWork.tools };

  // Gives run(job), which does what compress-work.js asks for. A job is:
  //   levels        the new sizes: { width, height, quality (0 to 1) }
  //   most          how many bytes a new image may have. Larger ones aren't worth it
  //   parts         how many numbers a pixel has: 1 for gray, 3 for color
  //   file          a JPG as a Blob, or
  //   rows, layout  the unpacked numbers of any other image, and how they are stored: see readPixels()
  //   cover         (optional) the same two for its mask, which says how much of each pixel can be seen
  //   view          (optional) what to show of it: see makeLook()
  // It gives { made, look }. "made" has { bytes, width, height, mask } for each level, or null when the old image is
  // better. Fails with "tooLarge" when the device can't do it, or "other" when the file isn't what the PDF says.
  function shrinkWork(scope) {
    const NO_PROFILE = { colorSpaceConversion: "none" };

    function problem(code) { return Object.assign(new Error(code), { code }); }

    // -------------------------------------------------------------------------
    // 1. Pictures
    // -------------------------------------------------------------------------

    function makeCanvas(width, height, settings) {
      const canvas = scope.OffscreenCanvas ? new OffscreenCanvas(width, height) : Object.assign(document.createElement("canvas"), { width, height });
      const pen = canvas.getContext("2d", settings);
      if (!pen) throw problem("tooLarge");
      pen.imageSmoothingQuality = "high";
      return [canvas, pen];
    }
    function toJpg(canvas, quality) {
      if (canvas.convertToBlob) return canvas.convertToBlob({ type: "image/jpeg", quality });
      return new Promise(function (done) { canvas.toBlob(done, "image/jpeg", quality); });
    }
    // Phones allow only so much memory for canvases, and take their time to give it back.
    function free(canvas) { canvas.width = canvas.height = 0; }

    // Gives one byte for each number of an image. "layout" is { width, height, bits, samples, predictor, palette, parts, inverted }.
    function readPixels(bytes, { width, height, bits, samples, predictor, palette, parts, inverted }) {
      const rowBytes = Math.ceil(width * samples * bits / 8), step = Math.max(1, samples * bits / 8);
      const before = predictor >= 10 ? 1 : 0;
      const rows = bytes.subarray(0, height * (rowBytes + before));
      if (rows.length < height * (rowBytes + before)) throw problem("other");

      // Rows as in a PNG begin with a byte that says how they were changed before packing.
      if (before) unfilter(rows, rowBytes, step);
      if (predictor === 2) for (let i = 0; i < rows.length; i++) if (i % rowBytes >= step) rows[i] += rows[i - step];
      if (bits === 8 && !palette && !before && !inverted) return rows;

      const pixels = new Uint8Array(width * height * parts), most = 2 ** bits - 1;
      for (let y = 0, to = 0; y < height; y++) {
        const from = y * (rowBytes + before) + before;
        for (let i = 0; i < width * samples; i++) {
          const value = bits === 8 ? rows[from + i] : bits === 16 ? rows[from + 2 * i] : rows[from + (i * bits >> 3)] >> (8 - bits - (i * bits & 7)) & most;
          if (palette) for (let p = 0; p < parts; p++) pixels[to++] = palette[value * parts + p];
          else pixels[to++] = bits < 8 ? value * 255 / most : value;
        }
      }
      return inverted ? pixels.map(function (value) { return 255 - value; }) : pixels;
    }

    // One or three numbers for each pixel of a picture or canvas.
    function pixelsOf(picture, parts) {
      const { width, height } = picture;
      const [canvas, pen] = picture.getContext ? [picture, picture.getContext("2d")] : makeCanvas(width, height, { willReadFrequently: true });
      if (canvas !== picture) pen.drawImage(picture, 0, 0);
      const { data } = pen.getImageData(0, 0, width, height);
      const pixels = new Uint8Array(width * height * parts);
      for (let from = 0, to = 0; from < data.length; from += 4) for (let p = 0; p < parts; p++) pixels[to++] = data[from + p];
      if (canvas !== picture) free(canvas);
      return pixels;
    }

    function toImageData(pixels, width, height) {
      const parts = pixels.length / (width * height), image = new ImageData(width, height), { data } = image;
      for (let from = 0, to = 0; from < pixels.length; from += parts) {
        for (let p = 0; p < 3; p++) data[to++] = pixels[from + (parts === 3 ? p : 0)];
        data[to++] = 255;
      }
      return image;
    }

    // The same as shrink() in resize-work.js, which says why it sometimes goes through twice the size. The old picture stays open.
    async function drawSmaller(picture, width, height) {
      const [canvas, pen] = makeCanvas(width, height, { willReadFrequently: true });
      const resize = function (from, wide, high) { return createImageBitmap(from, { resizeWidth: wide, resizeHeight: high, resizeQuality: "high" }); };
      const times = Math.max(picture.width / width, picture.height / height);
      let shrunk = picture;
      if (times > 1.5 && times < 2) shrunk = await resize(picture, width * 2, height * 2);
      if (times > 1) {
        const last = await resize(shrunk, width, height);
        if (shrunk !== picture) shrunk.close();
        shrunk = last;
      }
      pen.drawImage(shrunk, 0, 0, width, height);
      if (shrunk !== picture) shrunk.close();
      return canvas;
    }

    // Makes a picture smaller: every new pixel is the average of the old ones it covers. With a "cover", pixels that can't be
    // seen don't count. They are often black, and would leave a dark edge around a logo.
    function average(pixels, parts, width, height, newWidth, newHeight, cover) {
      const result = new Uint8Array(newWidth * newHeight * parts);
      // Every old column belongs to one new column, or to two neighbors with a part each. Rows are the same.
      const share = function (count, newCount) {
        const first = new Int32Array(count), part = new Float32Array(count), step = newCount / count;
        for (let i = 0; i < count; i++) {
          first[i] = Math.min(newCount - 1, Math.floor(i * step));
          part[i] = Math.min(1, (first[i] + 1 - i * step) / step);
        }
        return [first, part];
      };
      const [column, inColumn] = share(width, newWidth), [row, inRow] = share(height, newHeight);
      const line = new Float32Array((newWidth + 1) * parts), lineSum = new Float32Array(newWidth + 1);
      let sums = new Float32Array(line.length), counts = new Float32Array(newWidth + 1);
      let next = new Float32Array(line.length), nextCounts = new Float32Array(newWidth + 1);

      const finish = function (y) {
        for (let x = 0, to = y * newWidth * parts; x < newWidth; x++) for (let p = 0; p < parts; p++) result[to++] = sums[x * parts + p] / counts[x] + 0.5;
        [sums, next] = [next, sums];
        [counts, nextCounts] = [nextCounts, counts];
        next.fill(0);
        nextCounts.fill(0);
      };
      for (let y = 0, from = 0; y < height; y++) {
        if (y && row[y] !== row[y - 1]) finish(row[y - 1]);
        line.fill(0);
        lineSum.fill(0);
        for (let x = 0; x < width; x++, from += parts) {
          const seen = cover ? cover[y * width + x] + 0.01 : 1, at = column[x], here = inColumn[x] * seen, there = seen - here;
          lineSum[at] += here;
          lineSum[at + 1] += there;
          for (let p = 0; p < parts; p++) {
            line[at * parts + p] += pixels[from + p] * here;
            line[(at + 1) * parts + p] += pixels[from + p] * there;
          }
        }
        const here = inRow[y], there = 1 - here;
        for (let i = 0; i < line.length; i++) {
          sums[i] += line[i] * here;
          next[i] += line[i] * there;
        }
        for (let i = 0; i < lineSum.length; i++) {
          counts[i] += lineSum[i] * here;
          nextCounts[i] += lineSum[i] * there;
        }
      }
      finish(newHeight - 1);
      return result;
    }

    // -------------------------------------------------------------------------
    // 2. Gray JPG
    // -------------------------------------------------------------------------

    // A canvas saves every JPG in color. A gray scan would then be a color page for a printer, which can cost more, and
    // its color profile wouldn't fit anymore. So this writes a JPG with only gray. It follows the examples in the JPG
    // standard (ITU T.81, annex K), as most programs do.

    // The order in which the 64 numbers of a square are saved, from coarse to fine.
    const ORDER = [
      0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28,
      35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
    ];
    // How coarsely each of them is saved, at quality 0.5.
    const COARSE = [
      16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
      18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
    ];
    // Two code books, as they are in the file: how many codes there are of each length, from 1 to 16 bits, and what they mean.
    // The first is for the average of a square, and the second for its details.
    const BOOKS = [
      "00010501010101010100000000000000" + "000102030405060708090a0b",
      "0002010303020403050504040000017d" + "0102030004110512213141061351610722711432" + "8191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a73" +
        "7475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9fa",
    ].map(function (hex) { return hex.match(/../g).map(function (byte) { return parseInt(byte, 16); }); });

    // [code, length] for each meaning. Codes of the same length count up, and each longer one goes on from there.
    function readBook(book) {
      const codes = [];
      let code = 0, at = 16;
      for (let length = 1; length <= 16; length++, code <<= 1) for (let i = 0; i < book[length - 1]; i++) codes[book[at++]] = [code++, length];
      return codes;
    }

    function makeGrayJpg(pixels, width, height, quality) {
      const percent = Math.round(quality * 100), scale = percent < 50 ? 5000 / percent : 200 - 2 * percent;
      const steps = COARSE.map(function (value) { return Math.min(255, Math.max(1, Math.floor((value * scale + 50) / 100))); });
      const [averages, details] = BOOKS.map(readBook);
      // turnToWaves() leaves out some multiplying, so it's done here once, together with the steps.
      const shares = ORDER.map(function (place) { return 1 / (steps[place] * 8 * LEFT_OUT[place >> 3] * LEFT_OUT[place & 7]); });

      let out = new Uint8Array(pixels.length / 4 + 2000), size = 2, bits = 0, waiting = 0;
      const segment = function (marker, data) {
        out.set([0xff, marker, data.length + 2 >> 8, data.length + 2 & 255, ...data], size);
        size += data.length + 4;
      };
      const write = function (value, length) {
        bits = bits << length | value;
        waiting += length;
        while (waiting >= 8) {
          waiting -= 8;
          const byte = bits >> waiting & 255;
          out[size++] = byte;
          if (byte === 255) out[size++] = 0; // or it would be a marker
        }
        bits &= (1 << waiting) - 1;
      };
      // A number is saved as its length in bits, and then the bits. Below 0, all of them are turned around.
      const writeNumber = function (codes, zeros, value) {
        const length = 32 - Math.clz32(Math.abs(value)), code = codes[zeros << 4 | length];
        write(code[0], code[1]);
        if (length) write(value < 0 ? value + (1 << length) - 1 : value, length);
      };

      out.set([0xff, 0xd8]);
      segment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]); // "JFIF"
      segment(0xdb, [0, ...ORDER.map(function (place) { return steps[place]; })]);
      segment(0xc0, [8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0]);
      BOOKS.forEach(function (book, i) { segment(0xc4, [i << 4, ...book]); });
      segment(0xda, [1, 1, 0, 0, 63, 0]);

      const square = new Float32Array(64), saved = new Int32Array(64);
      let before = 0;
      for (let top = 0; top < height; top += 8) {
        if (out.length - size < width * 64) { // more than eight rows can ever need
          const larger = new Uint8Array(out.length * 2 + width * 64);
          larger.set(out);
          out = larger;
        }
        for (let left = 0; left < width; left += 8) {
          // Past the edge, the last pixels are repeated.
          for (let y = 0, i = 0; y < 8; y++) {
            const row = Math.min(height - 1, top + y) * width;
            for (let x = 0; x < 8; x++) square[i++] = pixels[row + (left + x < width ? left + x : width - 1)] - 128;
          }
          for (let i = 0; i < 64; i += 8) turnToWaves(square, i, 1);
          for (let i = 0; i < 8; i++) turnToWaves(square, i, 8);
          let last = 0;
          for (let i = 0; i < 64; i++) {
            const value = square[ORDER[i]] * shares[i];
            saved[i] = value < 0 ? value - 0.5 : value + 0.5;
            if (saved[i]) last = i;
          }

          writeNumber(averages, 0, saved[0] - before);
          before = saved[0];
          for (let i = 1, zeros = 0; i <= last; i++) {
            if (!saved[i]) { zeros++; continue; }
            for (; zeros > 15; zeros -= 16) write(details[0xf0][0], details[0xf0][1]);
            writeNumber(details, zeros, saved[i]);
            zeros = 0;
          }
          if (last < 63) write(details[0][0], details[0][1]); // nothing but zeros from here
        }
      }
      if (waiting) write((1 << 8 - waiting) - 1, 8 - waiting);
      out.set([0xff, 0xd9], size);
      return out.slice(0, size + 2);
    }

    // Splits eight numbers into waves, from the slowest to the fastest: the quick way by Arai, Agui and Nakajima, which most
    // programs use. "at" is the first of them, and "step" is how far apart they are.
    function turnToWaves(all, at, step) {
      const a = at + step, b = a + step, c = b + step, d = c + step, e = d + step, f = e + step, g = f + step;
      const s0 = all[at] + all[g], s1 = all[a] + all[f], s2 = all[b] + all[e], s3 = all[c] + all[d];
      const d0 = all[at] - all[g], d1 = all[a] - all[f], d2 = all[b] - all[e], d3 = all[c] - all[d];
      const outer = s0 + s3, inner = s1 + s2, apart = s0 - s3, turned = (s1 - s2 + apart) * Math.SQRT1_2;
      all[at] = outer + inner;
      all[d] = outer - inner;
      all[b] = apart + turned;
      all[f] = apart - turned;
      const low = d3 + d2, high = d1 + d0, middle = (d2 + d1) * Math.SQRT1_2, both = (low - high) * 0.382683433;
      const x = 0.5411961 * low + both, y = 1.306562965 * high + both;
      all[e] = d0 - middle + x;
      all[c] = d0 - middle - x;
      all[a] = d0 + middle + y;
      all[g] = d0 + middle - y;
    }
    const LEFT_OUT = [1, 1.387039845, 1.306562965, 1.175875602, 1, 0.785694958, 0.5411961, 0.275899379];

    // -------------------------------------------------------------------------
    // 3. Checking
    // -------------------------------------------------------------------------

    // The colors of a picture as 8 by 8 pixels, like takeSample() in resize-work.js.
    async function takeSample(picture) {
      const small = await createImageBitmap(picture, { resizeWidth: 32, resizeHeight: 32, resizeQuality: "high" });
      const [, pen] = makeCanvas(32, 32, { willReadFrequently: true });
      pen.drawImage(small, 0, 0);
      small.close();
      const { data } = pen.getImageData(0, 0, 32, 32), sums = new Array(192).fill(0);
      for (let i = 0; i < 1024; i++) for (let c = 0; c < 3; c++) sums[((i >> 7) * 8 + (i >> 2 & 7)) * 3 + c] += data[i * 4 + c] / 16;
      return sums;
    }

    // Some phones give an empty picture when they have no memory left. So every new image is opened again.
    async function check(blob, sample, width, height) {
      const picture = await createImageBitmap(blob, NO_PROFILE).catch(function () { throw problem("tooLarge"); });
      const isRight = picture.width === width && picture.height === height && isAlike(sample, await takeSample(picture));
      picture.close();
      if (!isRight) throw problem("tooLarge");
    }

    // -------------------------------------------------------------------------
    // 4. Close look
    // -------------------------------------------------------------------------

    // Draws the same piece of a picture before and after, the way it's seen on its page. "view" is:
    //   sideways, right, down  how it's turned and mirrored: see findView() in compress-work.js
    //   across, tall           its size on the page, in inches
    //   inches                 how much of that to show, from side to side
    //   width, height          the size of the drawing, in pixels
    async function makeLook(picture, made, view) {
      const wide = Math.min(1, view.inches / view.across), high = Math.min(1, view.inches * view.height / view.width / view.tall);
      const piece = await findDetail(picture, view, wide, high);
      const draw = async function (one) {
        const shown = one ? await createImageBitmap(new Blob([one.bytes], { type: "image/jpeg" }), NO_PROFILE) : picture;
        const [canvas, pen] = makeCanvas(view.width, Math.max(1, Math.round(view.width * high * view.tall / (wide * view.across))));
        const all = { width: canvas.width / wide, height: canvas.height / high };
        pen.translate(-piece.left * all.width, -piece.top * all.height);
        paint(pen, shown, view, all);
        if (shown !== picture) shown.close();
        return createImageBitmap(canvas);
      };
      const look = { before: await draw(null), after: [] };
      for (const one of made) look.after.push(await draw(one));
      return look;
    }

    // Draws a whole picture into a space of this size.
    function paint(pen, picture, { sideways, right, down }, { width, height }) {
      pen.save();
      if (sideways) pen.transform(0, right * height / picture.width, down * width / picture.height, 0, down < 0 ? width : 0, right < 0 ? height : 0);
      else pen.transform(right * width / picture.width, 0, 0, down * height / picture.height, right < 0 ? width : 0, down < 0 ? height : 0);
      pen.drawImage(picture, 0, 0);
      pen.restore();
    }

    // Finds the piece with the most detail, such as small text. An empty corner wouldn't show anything.
    async function findDetail(picture, view, wide, high) {
      const scale = 240 / Math.max(view.across, view.tall), side = function (inches) { return Math.max(8, Math.round(inches * scale)); };
      const width = side(view.across), height = side(view.tall);
      const [, pen] = makeCanvas(width, height, { willReadFrequently: true });
      const small = await createImageBitmap(picture, { resizeWidth: view.sideways ? height : width, resizeHeight: view.sideways ? width : height, resizeQuality: "high" });
      paint(pen, small, view, { width, height });
      small.close();
      const { data } = pen.getImageData(0, 0, width, height);
      // sums[y][x] is how much the pixels above and before this place differ from their neighbors.
      const sums = [new Float64Array(width + 1)];
      for (let y = 0; y < height; y++) {
        const row = new Float64Array(width + 1);
        for (let x = 0, line = 0; x < width; x++) {
          const at = (y * width + x) * 4 + 1;
          line += Math.abs(data[at] - data[x ? at - 4 : at]) + Math.abs(data[at] - data[y ? at - width * 4 : at]);
          row[x + 1] = sums[y][x + 1] + line;
        }
        sums.push(row);
      }
      const w = Math.round(wide * width), h = Math.max(1, Math.round(high * height));
      let best = -1, left = 0, top = 0;
      for (let y = 0; y + h <= height; y += 2) {
        for (let x = 0; x + w <= width; x += 2) {
          const detail = sums[y + h][x + w] - sums[y][x + w] - sums[y + h][x] + sums[y][x];
          if (detail > best) [best, left, top] = [detail, x, y];
        }
      }
      return { left: Math.min(left / width, 1 - wide), top: Math.min(top / height, 1 - high) };
    }

    // -------------------------------------------------------------------------
    // 5. One image
    // -------------------------------------------------------------------------

    const MOST_PIXELS = 4e7; // of an image that is open as a picture. Larger ones take too much memory, so it takes the slow way

    async function run(job) {
      const { parts, levels, most } = job;
      let picture = null, pixels = null, cover = null;
      try {
        if (job.cover) {
          cover = readPixels(job.cover.rows, job.cover.layout);
          if (cover.every(function (value) { return value === 255; })) cover = null; // nothing is see-through
        }
        const { width, height } = job.layout;
        if (job.file) {
          picture = await createImageBitmap(job.file, NO_PROFILE).catch(function () { throw problem("tooLarge"); });
          if (picture.width !== width || picture.height !== height) throw problem("other");
          if (cover) pixels = pixelsOf(picture, parts);
        } else {
          pixels = readPixels(job.rows, job.layout);
          if (!cover && width * height <= MOST_PIXELS) {
            picture = await createImageBitmap(toImageData(pixels, width, height));
            pixels = null;
          }
        }

        // Without a picture, a small copy is enough for this.
        const scale = Math.min(1, 360 / Math.max(width, height)), side = function (length) { return Math.max(1, Math.round(length * scale)); };
        const sample = await takeSample(picture || toImageData(average(pixels, parts, width, height, side(width), side(height)), side(width), side(height)));
        const made = [];
        for (const level of levels) {
          const isSmaller = level.width !== width || level.height !== height;
          let blob, mask = null;
          if (pixels) {
            const fewer = isSmaller ? average(pixels, parts, width, height, level.width, level.height, cover) : pixels;
            blob = await saveJpg(fewer, parts, level);
            if (cover) mask = await pack(isSmaller ? average(cover, 1, width, height, level.width, level.height) : cover);
          } else {
            const canvas = await drawSmaller(picture, level.width, level.height);
            blob = parts === 1 ? await saveJpg(pixelsOf(canvas, 1), 1, level) : await toJpg(canvas, level.quality);
            free(canvas);
          }
          if (!blob || blob.type !== "image/jpeg") throw problem("tooLarge");
          if (blob.size + (mask ? mask.length : 0) > most) {
            made.push(null);
            continue;
          }
          await check(blob, sample, level.width, level.height);
          made.push({ bytes: new Uint8Array(await blob.arrayBuffer()), width: level.width, height: level.height, mask });
        }

        const look = job.view && picture && !cover && made.some(Boolean) ? await makeLook(picture, made, job.view) : null;
        return { made, look };
      } finally {
        if (picture) picture.close();
      }
    }

    async function saveJpg(pixels, parts, { width, height, quality }) {
      if (parts === 1) return new Blob([makeGrayJpg(pixels, width, height, quality)], { type: "image/jpeg" });
      const [canvas, pen] = makeCanvas(width, height);
      pen.putImageData(toImageData(pixels, width, height), 0, 0);
      const blob = await toJpg(canvas, quality);
      free(canvas);
      return blob;
    }

    async function pack(bytes) {
      return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
    }

    return { run, makeGrayJpg, average, readPixels };
  }

  // ---------------------------------------------------------------------------
  // 6. Workers
  // ---------------------------------------------------------------------------

  // What a worker does with its messages. This is only used as text, too.
  function answer(run) {
    self.onmessage = async function ({ data }) {
      try {
        const { made, look } = await run(data);
        const moved = made.filter(Boolean).flatMap(function ({ bytes, mask }) { return mask ? [bytes.buffer, mask.buffer] : [bytes.buffer]; });
        self.postMessage({ made, look }, look ? [...moved, look.before, ...look.after] : moved);
      } catch (error) {
        self.postMessage({ code: error.code || "tooLarge" });
      }
    };
    self.postMessage("ready");
  }

  function problem(code) { return Object.assign(new Error(code), { code }); }

  // Starts up to three workers, or fewer when the device has little memory. Gives:
  //   count      how many jobs can run at the same time
  //   run(job)   does a job with the next free worker: see shrinkWork()
  //   close()    stops all of them, also in the middle of a job
  async function startWorkers() {
    const text = '"use strict";\n' + [nearest, unfilter, isAlike, shrinkWork, answer].join("\n") + "\nanswer(shrinkWork(self).run);";
    const address = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
    const count = Math.max(1, Math.min(navigator.deviceMemory < 8 ? 2 : 3, (navigator.hardwareConcurrency || 2) - 1));
    const free = await Promise.all(Array.from({ length: count }, function () { return window.OffscreenCanvas && startWorker(address); }));
    URL.revokeObjectURL(address);
    if (!free.every(Boolean)) {
      for (const worker of free) worker?.terminate();
      return { count: 1, run: shrinkWork(window).run, close: function () {} };
    }

    const all = free.slice(), waiting = [];
    let stop;
    const stopped = new Promise(function (_, failed) { stop = failed; });
    stopped.catch(function () {});
    const run = async function (job) {
      const worker = free.pop() || await new Promise(function (next) { waiting.push(next); });
      const answered = new Promise(function (done, failed) {
        worker.onmessage = function ({ data }) { data.code ? failed(problem(data.code)) : done(data); };
        worker.onerror = worker.onmessageerror = function () { failed(problem("tooLarge")); };
      });
      const moved = [job.rows, job.cover && job.cover.rows].filter(Boolean).map(function (rows) { return rows.buffer; });
      worker.postMessage(job, moved);
      try {
        return await Promise.race([answered, stopped]);
      } finally {
        const next = waiting.shift();
        if (next) next(worker);
        else free.push(worker);
      }
    };
    const close = function () {
      stop(problem("stopped"));
      for (const worker of all) worker.terminate();
    };
    return { count, run, close };
  }

  // Gives null when it doesn't start.
  function startWorker(address) {
    return new Promise(function (done) {
      let worker;
      try { worker = new Worker(address); } catch (error) { return done(null); }
      worker.onmessage = function () { done(worker); };
      worker.onerror = function () { done(null); };
    });
  }

  window.ShrinkWork = { startWorkers, shrinkWork }; // the second one for tests.js
})();
