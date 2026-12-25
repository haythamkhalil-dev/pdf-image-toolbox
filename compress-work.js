// PDF & Image Toolbox: making a PDF smaller. No interface code here.
//
// 1. Levels     how sharp photos and scans stay
// 2. Places     how large each image is on its page
// 3. Reading    which images can be made smaller, and unpacking them
// 4. Shrinking  what the new images should be like. shrink-work.js makes them
// 5. Packing    what gets smaller without any loss
// 6. PDF        doing all of it
//
// Nearly all of a large PDF is photos and scans, often with far more pixels than anyone can see. So those
// get fewer pixels, and are saved as JPG. Text and drawings stay as they are, and nothing on a page moves.

(function () {
  "use strict";

  const { problem, openPdf, pause, tools } = window.PdfWork;
  const Images = window.ImageWork.tools;
  const { isBlocked } = window.ResizeWork.tools;

  // ---------------------------------------------------------------------------
  // 1. Levels
  // ---------------------------------------------------------------------------

  // "ppi" is how many pixels an image keeps for each inch of paper, and "quality" is that of the JPG. Printers
  // show up to about 200, and a page that fills a large screen about 150. With 100, small print can still be read.
  const LEVELS = [
    { name: "high", ppi: 200, quality: 0.8 },
    { name: "medium", ppi: 150, quality: 0.7 },
    { name: "low", ppi: 100, quality: 0.5 },
  ];

  // A JPG loses a little every time it's saved, so a new one must be worth it. Pictures that were packed without
  // loss are often screenshots and logos. Those only become a JPG when it saves a lot.
  const WORTH_JPG = 0.85, WORTH_EXACT = 0.5;
  const LEAST = 3000; // bytes. Smaller images aren't worth the work

  // ---------------------------------------------------------------------------
  // 2. Places. Sizes on a page are in points: 72 to an inch.
  // ---------------------------------------------------------------------------

  // Finds out how large every image is drawn. Gives a map from the image to { across, down, matrix, page }: its
  // largest width and height in inches, and where the largest one is. Images that are only used in other ways, such as in a
  // pattern, aren't in it.
  function findPlaces(Lib, doc) {
    const { PDFName, PDFDict, PDFArray, PDFNumber, PDFRawStream } = Lib;
    const name = PDFName.of;
    const places = new Map();
    const known = new Map(); // what is in each drawing that pages share

    // [image, matrix] for everything that these instructions draw. The six numbers of a matrix say where the
    // picture goes, and how large and turned it is.
    function readDraws(streams, resources) {
      const things = resources instanceof PDFDict && resources.lookup(name("XObject"));
      if (!(things instanceof PDFDict) || !things.entries().length) return [];
      const draws = [], saved = [];
      let now = [1, 0, 0, 1, 0, 0];
      for (const { name: step, args } of Lib.parseContentStream(joinStreams(streams))) {
        if (step === "q") saved.push(now);
        else if (step === "Q") now = saved.pop() || now;
        else if (step === "cm" && isMatrix(args)) now = times(args, now);
        else if (step === "Do" && args[0]) {
          const thing = things.lookup(name(args[0].value));
          if (!(thing instanceof PDFRawStream)) continue;
          if (thing.dict.lookup(name("Subtype")) === name("Image")) draws.push([thing, now]);
          else for (const [image, matrix] of drawsIn(thing, resources)) if (draws.length < MOST_DRAWS) draws.push([image, times(matrix, now)]);
        }
      }
      return draws;
    }

    function drawsIn(drawing, resources) {
      if (!known.has(drawing)) {
        known.set(drawing, []); // it could contain itself
        const own = drawing.dict.lookup(name("Resources"));
        const matrix = numbers(drawing.dict.lookup(name("Matrix")), 6) || [1, 0, 0, 1, 0, 0];
        known.set(drawing, readDraws([drawing], own instanceof PDFDict ? own : resources).map(function ([image, inside]) { return [image, times(inside, matrix)]; }));
      }
      return known.get(drawing);
    }

    function joinStreams(streams) {
      const parts = streams.map(function (stream) { return Lib.decodePDFRawStream(stream).decode(); });
      const all = new Uint8Array(parts.reduce(function (sum, part) { return sum + part.length + 1; }, 0)).fill(32);
      let at = 0;
      for (const part of parts) {
        all.set(part, at);
        at += part.length + 1;
      }
      return all;
    }

    function numbers(list, count) {
      if (!(list instanceof PDFArray) || list.size() !== count) return null;
      const all = list.asArray().map(function (value) { return doc.context.lookup(value); });
      return all.every(function (value) { return value instanceof PDFNumber; }) ? all.map(function (value) { return value.asNumber(); }) : null;
    }

    function add([image, matrix], page, index) {
      const { width, height } = page.getCropBox();
      const unit = page.node.lookup(name("UserUnit"));
      const inch = 72 / (unit instanceof PDFNumber ? unit.asNumber() : 1);
      let across = Math.hypot(matrix[0], matrix[1]) / inch, down = Math.hypot(matrix[2], matrix[3]) / inch;
      const wide = image.dict.lookup(name("Width")), short = Math.min(width, height) / inch;
      // Many phone apps make a page as large as the photo has pixels, more than a meter wide. Nobody prints it like
      // that, so such a page counts as an A4 one.
      if (wide instanceof PDFNumber && wide.asNumber() / across < FEW && short > A3) {
        across *= A4 / short;
        down *= A4 / short;
      }
      const old = places.get(image);
      if (!old) places.set(image, { across, down, matrix, page: index, turn: page.getRotation().angle });
      else {
        if (across * down > old.across * old.down) Object.assign(old, { matrix, page: index, turn: page.getRotation().angle });
        old.across = Math.max(old.across, across);
        old.down = Math.max(old.down, down);
      }
    }

    doc.getPages().forEach(function (page, index) {
      const contents = page.node.lookup(name("Contents"));
      const streams = (contents instanceof PDFArray ? contents.asArray().map(function (part) { return doc.context.lookup(part); }) : [contents])
        .filter(function (stream) { return stream instanceof PDFRawStream; });
      try {
        const resources = doc.context.lookup(page.node.getInheritableAttribute(name("Resources")));
        for (const draw of readDraws(streams, resources)) add(draw, page, index);
      } catch (error) { /* can't be read: the images on this page stay as they are */ }

      // Stamps and signatures are drawings on top of the page, stretched to fit their place.
      for (const value of tools.itemsOn(page)) {
        try {
          const item = doc.context.lookup(value);
          const looks = item.lookup(name("AP")).lookup(name("N"));
          const box = numbers(looks.dict.lookup(name("BBox")), 4), place = numbers(item.lookup(name("Rect")), 4);
          const stretch = [Math.abs((place[2] - place[0]) / (box[2] - box[0])), 0, 0, Math.abs((place[3] - place[1]) / (box[3] - box[1])), 0, 0];
          for (const [image, matrix] of drawsIn(looks, null)) add([image, times(matrix, stretch)], page, index);
        } catch (error) { /* it has no drawing */ }
      }
    });

    // Patterns and masks are drawn in sizes that this doesn't find out. So the images in them stay as they are, also when they are
    // on a page too.
    tools.visitAll(Lib, doc, function (dict, stream) {
      const drawing = stream && dict.has(name("PatternType")) ? stream : dict.has(name("G")) && dict.lookup(name("G"));
      if (!(drawing instanceof PDFRawStream)) return;
      try {
        for (const [image] of drawsIn(drawing, null)) places.delete(image);
      } catch (error) { /* can't be read */ }
    });
    return places;
  }
  const FEW = 100;               // pixels for an inch. Real scans have more
  const A4 = 8.27, A3 = 12;      // the short side in inches. The second is a bit more than that of A3
  const MOST_DRAWS = 20000;      // drawings in drawings could become endless

  function isMatrix(args) { return args.length === 6 && args.every(Number.isFinite); }
  // One matrix after the other.
  function times([a, b, c, d, e, f], [p, q, r, s, t, u]) {
    return [a * p + b * r, a * q + b * s, c * p + d * r, c * q + d * s, e * p + f * r + t, e * q + f * s + u];
  }

  // ---------------------------------------------------------------------------
  // 3. Reading
  // ---------------------------------------------------------------------------

  // Sorts all images of an open PDF: { open, small, other, weight }. "open" are those that can be made smaller, the
  // heaviest first. The rest is counted in bytes: "small" for black and white scans, which are packed very well
  // already, and "other" for kinds that this app can't make smaller. "weight" is all of them.
  function sortImages(Lib, doc) {
    const { PDFName, PDFRawStream } = Lib;
    const name = PDFName.of;
    const places = findPlaces(Lib, doc);
    const all = [], masks = new Set();
    tools.visitAll(Lib, doc, function (dict, stream) {
      if (!(stream instanceof PDFRawStream) || dict.lookup(name("Subtype")) !== name("Image")) return;
      all.push(stream);
      for (const key of ["SMask", "Mask"]) masks.add(dict.lookup(name(key)));
    });

    const sorted = { open: [], small: 0, other: 0, weight: 0 };
    for (const stream of all) {
      const weight = stream.getContentsSize();
      sorted.weight += weight;
      if (masks.has(stream)) continue; // it belongs to another one
      const image = readImage(Lib, stream);
      const place = places.get(stream);
      if (image === "small" || weight < LEAST) sorted.small += weight;
      else if (image === "other" || !place) sorted.other += weight;
      else sorted.open.push({ ...image, stream, place, weight });
    }
    sorted.open.sort(function (a, b) { return b.weight - a.weight; });
    return sorted;
  }

  // Tells what an image is: "small", "other", or { width, height, bits, parts, palette, color, isJpg, isUsual, mask }. "parts" is
  // how many numbers a pixel has: 1 for gray, 3 for color. "color" is what the PDF says about them, for the new image.
  // "isUsual" means that 0 is black.
  function readImage(Lib, stream) {
    const { PDFName, PDFNumber, PDFBool, PDFRawStream } = Lib;
    const get = function (key) { return stream.dict.lookup(PDFName.of(key)); };
    const [filters] = tools.readFilters(Lib, stream.dict);
    const last = filters.length ? filters[filters.length - 1].decodeText() : "";
    const [width, height, bits] = ["Width", "Height", "BitsPerComponent"].map(function (key) { return get(key) instanceof PDFNumber ? get(key).asNumber() : 0; });
    const isJpg = last === "DCTDecode";
    if (get("ImageMask") === PDFBool.True || ["CCITTFaxDecode", "JBIG2Decode"].includes(last) || bits === 1 && !isJpg) return "small";
    if (!isJpg && filters.length && !EXACT.includes(last)) return "other"; // such as JPEG 2000
    if (!width || !height || !isJpg && ![2, 4, 8, 16].includes(bits)) return "other";

    const color = readColor(Lib, get("ColorSpace"));
    if (!color || color.palette && isJpg) return "other";
    // Says what the numbers stand for, such as 1 for black. Most often it only says the usual thing.
    const most = color.palette ? 2 ** bits - 1 : 1;
    const isUsual = !get("Decode") || get("Decode").asArray().every(function (value, i) { return value.asNumber?.() === (i % 2 ? most : 0); });
    if (color.palette && !isUsual) return "other";
    if (get("Mask")) return "other"; // a color that is see-through, or a picture in layers
    const mask = get("SMask");
    // With "Matte", the colors were mixed with the mask before, and only fit together the way they are.
    if (mask && (!(mask instanceof PDFRawStream) || mask.dict.has(PDFName.of("Matte")))) return "other";
    return { width, height, bits, isJpg, isUsual, mask, ...color };
  }

  // Gives { parts, palette, color }, or null for anything else than gray and RGB, such as the colors for printing (CMYK).
  function readColor(Lib, value) {
    const { PDFName, PDFArray, PDFNumber, PDFString, PDFHexString, PDFRawStream } = Lib;
    const kind = value instanceof PDFArray && value.size() ? value.lookup(0) : value;
    if (!(kind instanceof PDFName)) return null;
    const parts = { DeviceGray: 1, CalGray: 1, DeviceRGB: 3, CalRGB: 3 }[kind.decodeText()];
    if (parts) return { parts, color: value };
    if (kind === PDFName.of("ICCBased")) {
      const profile = value.lookup(1);
      const count = profile instanceof PDFRawStream && profile.dict.lookup(PDFName.of("N"));
      const parts = count instanceof PDFNumber && count.asNumber();
      if (parts !== 1 && parts !== 3) return null;
      // Three numbers can also be something else than red, green and blue.
      const space = Images.textAt(Lib.decodePDFRawStream(profile).decode(), 16, 4);
      return space === (parts === 1 ? "GRAY" : "RGB ") ? { parts, color: value } : null;
    }
    if (kind !== PDFName.of("Indexed")) return null;
    const base = readColor(Lib, value.lookup(1)), list = value.lookup(3);
    if (!base || base.palette) return null;
    const palette = list instanceof PDFRawStream ? Lib.decodePDFRawStream(list).decode()
      : list instanceof PDFString || list instanceof PDFHexString ? list.asBytes() : null;
    return palette && { ...base, palette };
  }

  // Ways to pack data without any loss.
  const EXACT = ["FlateDecode", "LZWDecode", "ASCII85Decode", "ASCIIHexDecode", "RunLengthDecode"];

  // Unpacks a stream as far as nothing gets lost. Gives { bytes, filters, settings, last }: what is left to unpack, such as a
  // JPG, and the settings of the last step that was taken back.
  async function unpack(Lib, stream) {
    const { context } = stream.dict;
    const [filters, settings] = tools.readFilters(Lib, stream.dict);
    let bytes = stream.getContents(), last = null;
    while (filters.length && EXACT.includes(filters[0].decodeText())) {
      if (readSetting(Lib, last, "Predictor", 1) > 1) throw problem("damaged"); // nobody does that
      const filter = filters.shift();
      last = settings.shift();
      // The browser is much faster, but it refuses data with small mistakes.
      const quick = filter.decodeText() === "FlateDecode" ? await Images.inflateAll(bytes) : [];
      bytes = quick.length ? quick
        : Lib.decodePDFRawStream(Lib.PDFRawStream.of(context.obj({ Filter: filter, ...(last instanceof Lib.PDFDict ? { DecodeParms: last } : {}) }), bytes)).decode();
    }
    return { bytes, filters, settings, last };
  }
  function readSetting(Lib, settings, key, usual) {
    const value = settings instanceof Lib.PDFDict && settings.lookup(Lib.PDFName.of(key));
    return value instanceof Lib.PDFNumber ? value.asNumber() : usual;
  }

  // An image that isn't a JPG, for shrinkWork(): its unpacked rows, and how the numbers are stored in them.
  async function readRows(Lib, stream, { width, height, bits, parts, palette }) {
    const { bytes, filters, last } = await unpack(Lib, stream);
    const samples = palette ? 1 : parts, predictor = readSetting(Lib, last, "Predictor", 1);
    const isOdd = predictor > 1 && (readSetting(Lib, last, "Columns", 1) !== width || readSetting(Lib, last, "Colors", 1) !== samples || readSetting(Lib, last, "BitsPerComponent", 8) !== bits);
    if (filters.length || isOdd || predictor === 2 && bits !== 8) throw problem("other");
    return { rows: bytes.slice(), layout: { width, height, bits, samples, predictor, palette, parts } }; // a copy, because it's moved to the worker
  }

  // ---------------------------------------------------------------------------
  // 4. Shrinking
  // ---------------------------------------------------------------------------

  // For the smaller sizes, each side is at least as long as the level asks for.
  function planSize({ width, height, place }, { ppi, quality }) {
    const scale = Math.max(place.across * ppi / width, place.down * ppi / height);
    // For a few pixels less, it isn't worth to make all of them new.
    if (scale > 0.9) return { width, height, quality };
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), quality };
  }

  // What shrinkWork() needs to know about an image. "withLook" asks for the close look too.
  async function makeJob(Lib, image, withLook) {
    const { stream, width, height, parts, isJpg, mask, weight, place } = image;
    const job = {
      parts, levels: LEVELS.map(function (level) { return planSize(image, level); }), layout: { width, height },
      most: (weight + (mask ? mask.getContentsSize() : 0)) * (isJpg ? WORTH_JPG : WORTH_EXACT),
    };
    if (mask) {
      const cover = readImage(Lib, mask);
      if (typeof cover === "string" || cover.isJpg || cover.parts !== 1 || cover.width !== width || cover.height !== height) throw problem("other");
      job.cover = await readRows(Lib, mask, cover);
      job.cover.layout.inverted = !cover.isUsual;
    }
    if (withLook) {
      const view = findView(place);
      if (view) job.view = { ...view, ...LOOK, across: view.sideways ? place.down : place.across, tall: view.sideways ? place.across : place.down };
    }
    if (!isJpg) return { ...job, ...await readRows(Lib, stream, image) };

    const [, settings] = tools.readFilters(Lib, stream.dict);
    if (parts === 3 && readSetting(Lib, settings[settings.length - 1], "ColorTransform", 1) !== 1) throw problem("other"); // browsers don't know it
    const jpg = await window.ImageWork.openImage(tools.readJpg(Lib, stream)).catch(function () { throw problem("other"); }); // without its profile, and not turned
    if (jpg.incomplete || jpg.color !== (parts === 1 ? "Gray" : "RGB")) throw problem("other");
    return { ...job, file: jpg.data };
  }

  // The close look shows 2.2 inches of the page, which is a few words of text. The size is in pixels.
  const LOOK = { width: 720, height: 288, inches: 2.2 };

  // How an image is turned and mirrored on the screen. "right" says where its first row goes, and "down" its first column.
  // null when it's turned by an odd angle.
  function findView({ matrix: [a, b, c, d], turn }) {
    let right = [a, -b], down = [-c, d];
    for (let i = ((turn / 90) % 4 + 4) % 4; i >= 1; i--) [right, down] = [right, down].map(function ([x, y]) { return [-y, x]; });
    const sideways = Math.abs(right[1]) > Math.abs(right[0]);
    const [along, off] = sideways ? [right[1], right[0]] : right, [along2, off2] = sideways ? [down[0], down[1]] : [down[1], down[0]];
    if (Math.abs(off) > Math.abs(along) * 0.1 || Math.abs(off2) > Math.abs(along2) * 0.1) return null;
    return { sideways, right: Math.sign(along), down: Math.sign(along2) };
  }

  // ---------------------------------------------------------------------------
  // 5. Packing
  // ---------------------------------------------------------------------------

  // Leaves out what nobody sees: data that programs and cameras left, small copies of the pages, and a second list of details.
  // Changing a PDF makes its signature invalid, so that goes too. Gives the marks that go with the details.
  function clean(Lib, doc) {
    const marks = window.PdfDetails.tools.dropXmp(Lib, doc);
    window.PdfDetails.tools.dropSignatures(Lib, doc);
    for (const page of doc.getPages()) page.node.delete(Lib.PDFName.of("Thumb"));
    tools.removeProgramData(Lib, doc);
    tools.cleanPhotos(Lib, doc);
    tools.removeUnused(Lib, doc);
    return marks;
  }

  // Packs everything again that isn't packed, or not well. Fonts often aren't.
  async function packStreams(Lib, doc, onStep) {
    const size = function (stream) { return stream.getContentsSize(); };
    const streams = doc.context.enumerateIndirectObjects().map(function ([, thing]) { return thing; })
      .filter(function (thing) { return thing instanceof Lib.PDFRawStream && size(thing) > 100; })
      .sort(function (a, b) { return size(a) - size(b); });
    // Most programs pack in the best way. When the largest streams don't get smaller, the others won't either.
    let tried = 0, better = 0;
    const work = async function () {
      for (let stream; (stream = streams.pop());) {
        const [filters] = tools.readFilters(Lib, stream.dict);
        const isPacked = filters.length === 1 && filters[0] === Lib.PDFName.of("FlateDecode");
        if (isPacked && tried >= ENOUGH && better < tried / 10) continue;
        await onStep();
        const isBetter = await packStream(Lib, stream).catch(function () { return false; }); // it stays as it is
        if (isPacked) tried++;
        if (isPacked && isBetter) better++;
      }
    };
    await Promise.all(Array.from({ length: SIDE_BY_SIDE }, work));
  }
  const SIDE_BY_SIDE = 6, ENOUGH = 40;

  // Gives true when it got smaller.
  async function packStream(Lib, stream) {
    const { PDFName, PDFDict } = Lib;
    const size = stream.getContentsSize();
    const { bytes, filters, settings, last } = await unpack(Lib, stream);
    const isDone = filters.length > 0; // a JPG and the like can't be packed any better
    const packed = isDone ? bytes : new Uint8Array(await (await Images.deflate(bytes)).arrayBuffer());
    if (packed.length > size * 0.98 - 20) return false;
    stream.updateContents(packed);
    const set = function (key, value) {
      if (value) stream.dict.set(PDFName.of(key), value);
      else stream.dict.delete(PDFName.of(key));
    };
    if (isDone) {
      set("Filter", stream.dict.context.obj(filters));
      set("DecodeParms", settings.some(function (one) { return one instanceof PDFDict; }) && stream.dict.context.obj(filters.map(function (_, i) { return settings[i] || Lib.PDFNull; })));
    } else {
      set("Filter", PDFName.of("FlateDecode"));
      set("DecodeParms", readSetting(Lib, last, "Predictor", 1) > 1 && last);
    }
    return true;
  }

  // Drawings can have a long list of what they use, and pictures one of their colors. It isn't packed there, but it is as an
  // object of its own. Often it's also the same for all of them.
  function moveLists(Lib, doc) {
    for (const [, thing] of doc.context.enumerateIndirectObjects()) {
      if (!(thing instanceof Lib.PDFRawStream)) continue;
      for (const key of ["Resources", "ColorSpace"]) {
        const list = thing.dict.get(Lib.PDFName.of(key));
        const isLong = (list instanceof Lib.PDFDict || list instanceof Lib.PDFArray) && list.sizeInBytes() > 200;
        if (isLong) thing.dict.set(Lib.PDFName.of(key), doc.context.register(list));
      }
    }
  }

  // Many programs put the same font or logo into a PDF once for every page. Keeps the first one of each.
  function dropTwins(Lib, doc) {
    const { PDFRawStream, PDFStream, PDFDict, PDFArray, PDFRef } = Lib;
    for (let round = 0; round < 3; round++) { // two images are only the same once their masks are
      const seen = new Map(), twins = new Map();
      for (const [ref, thing] of doc.context.enumerateIndirectObjects()) {
        if (!(thing instanceof PDFRawStream) || thing.getContentsSize() < 50) continue;
        const key = thing.getContentsSize() + " " + thing.dict.entries().map(String).sort().join(" ");
        const same = (seen.get(key) || []).find(function (other) { return isSame(other.thing, thing); });
        if (same) twins.set(ref, same.ref);
        else seen.set(key, [...seen.get(key) || [], { ref, thing }]);
      }
      if (!twins.size) return;

      const swap = function (holder) {
        const entries = holder instanceof PDFDict ? holder.entries() : holder instanceof PDFArray ? holder.asArray().map(function (value, i) { return [i, value]; }) : [];
        for (const [place, value] of entries) {
          if (value instanceof PDFRef) { if (twins.has(value)) holder.set(place, twins.get(value)); }
          else swap(value);
        }
      };
      for (const [, thing] of doc.context.enumerateIndirectObjects()) swap(thing instanceof PDFStream ? thing.dict : thing);
      tools.removeUnused(Lib, doc);
    }
  }
  function isSame(one, other) {
    const a = one.getContents(), b = other.getContents();
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  // ---------------------------------------------------------------------------
  // 6. PDF
  // ---------------------------------------------------------------------------

  // Makes one new PDF for each level. Opening the images takes the most time, so all levels together don't take much longer
  // than one. Gives:
  //   pdfs     a Blob for each of LEVELS
  //   changed  for each of them, how many images are new
  //   marks    "archive" and "accessible", if the old PDF had these marks: the new ones don't
  //   parts    how many bytes of the PDF are { images, small, other }: see sortImages()
  //   failed   how many images were too large for this device. They stay as they were
  // onStep(n, total) is called now and then, with numbers once it's about images. If it fails, everything stops.
  // onLook({ page, before, after }) gets the same piece of a page before and after, as soon as there is one: a canvas, and one
  // for each level.
  // Fails with "blocked" when the browser spoils pictures, and with the codes of openPdf().
  async function compressPdf(bytes, password, onStep, onLook) {
    if (isBlocked()) throw problem("blocked");
    const { doc } = await openPdf(bytes, password);
    bytes = null; // makes room
    const Lib = window.PDFLib;
    await onStep();
    const marks = clean(Lib, doc);
    await onStep();
    await packStreams(Lib, doc, onStep);
    dropTwins(Lib, doc);
    moveLists(Lib, doc);
    await onStep();
    const sorted = sortImages(Lib, doc);
    await onStep();

    const { open } = sorted, changed = LEVELS.map(function () { return 0; });
    let next = 0, failed = 0;
    const work = async function (workers) {
      while (next < open.length) {
        const image = open[next++];
        await onStep(next, open.length);
        try {
          // The first one is the heaviest, so most likely it's what the user cares about.
          const { made, look } = await workers.run(await makeJob(Lib, image, image === open[0] && !image.mask && image.isUsual));
          image.made = made;
          if (made.every(Boolean)) image.stream.updateContents(new Uint8Array()); // the old one isn't needed anymore
          if (look) onLook({ page: image.place.page + 1, before: toCanvas(look.before), after: look.after.map(toCanvas) });
        } catch (error) {
          image.made = LEVELS.map(function () { return null; });
          if (error.code === "tooLarge") failed++;
          else sorted.other += image.weight;
        }
      }
    };
    if (open.length) {
      const workers = await window.ShrinkWork.startWorkers();
      try {
        await Promise.all(Array.from({ length: workers.count }, function () { return work(workers); }));
      } finally {
        workers.close();
      }
    }

    const pdfs = [];
    for (const [i] of LEVELS.entries()) {
      for (const image of open) {
        putImage(Lib, image, image.made[i]);
        if (image.made[i]) changed[i]++;
      }
      await onStep();
      // Without any new image, all levels are the same PDF.
      pdfs.push(i && !changed[i] && !changed[i - 1] ? pdfs[i - 1] : await saveUsed(Lib, doc));
    }
    return { pdfs, changed, marks, failed, parts: { images: sorted.weight, small: sorted.small, other: sorted.other } };
  }

  function toCanvas(picture) {
    const canvas = Object.assign(document.createElement("canvas"), { width: picture.width, height: picture.height });
    canvas.getContext("2d").drawImage(picture, 0, 0);
    picture.close();
    return canvas;
  }

  // Puts a new version of an image into the PDF, or the old one again. The mask can belong to other images too, so a new one
  // becomes an object of its own.
  function putImage(Lib, image, made) {
    const { PDFName, PDFNumber } = Lib;
    const { stream, mask } = image, { dict } = stream;
    image.old = image.old || { contents: stream.getContents(), entries: dict.entries() };
    for (const [key] of dict.entries()) dict.delete(key);
    for (const [key, value] of image.old.entries) dict.set(key, value);
    stream.updateContents(made ? made.bytes : image.old.contents);
    if (!made) return;

    const describe = function (dict, filter) {
      const values = { Width: PDFNumber.of(made.width), Height: PDFNumber.of(made.height), BitsPerComponent: PDFNumber.of(8), Filter: PDFName.of(filter) };
      for (const key in values) dict.set(PDFName.of(key), values[key]);
      dict.delete(PDFName.of("DecodeParms"));
    };
    describe(dict, "DCTDecode");
    dict.set(PDFName.of("ColorSpace"), image.color);
    if (image.palette) dict.delete(PDFName.of("Decode"));
    dict.delete(PDFName.of("SMask"));
    if (!made.mask) return; // nothing is see-through
    const smaller = mask.clone();
    smaller.updateContents(made.mask);
    describe(smaller.dict, "FlateDecode");
    smaller.dict.delete(PDFName.of("Decode"));
    dict.set(PDFName.of("SMask"), dict.context.register(smaller));
  }

  // Saves the PDF as a Blob, without what isn't used at this level, such as the old palette or mask of an image.
  async function saveUsed(Lib, doc) {
    const { context } = doc, used = tools.visitAll(Lib, doc, function () {});
    const unused = context.enumerateIndirectObjects().filter(function ([ref]) { return !used.has(ref); });
    for (const [ref] of unused) context.delete(ref);
    // What save() does, but with more objects packed together, which makes a PDF with many small ones up to 13% smaller.
    await doc.flush();
    const made = await Lib.PDFStreamWriter.forContext(context, 1500, true, 200).serializeToBuffer();
    for (const [ref, thing] of unused) context.assign(ref, thing);
    return new Blob([made], { type: "application/pdf" });
  }

  // Opens a new PDF once more before it's given out. Fails with "damaged" when it doesn't have all pages.
  async function checkPdf(blob, pages) {
    const { doc, notes } = await openPdf(await blob.arrayBuffer());
    await pause();
    if (doc.getPageCount() !== pages || notes.includes("protected")) throw problem("damaged");
  }

  window.CompressWork = { LEVELS, compressPdf, checkPdf, isBlocked };
})();
