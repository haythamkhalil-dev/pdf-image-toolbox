// PDF & Image Toolbox: writing a text across the pages of a PDF. No interface code here.
//
// 1. Letters  the outline of a text, in any language
// 2. Place    where the text goes on a page, once or repeated
// 3. PDF      writing it on the pages
// 4. Images   turning the pages into images, so that it's harder to remove
//
// A PDF needs a font for its texts, and can't join Arabic letters by itself. So the browser draws the text, which it does well in
// every language, and this follows the edges of the letters. The outline is a drawing, not an image: it's sharp in every
// size, and takes little space.

(function () {
  "use strict";

  const { openPdf, pause, tools } = window.PdfWork;
  const { seePage, closeSteps, listThings } = window.NumbersWork;

  // ---------------------------------------------------------------------------
  // 1. Letters. Their sizes are parts of the text size, and count from the start of the line, up and to the right.
  // ---------------------------------------------------------------------------

  const FONT = '600 {size}px "Plex", system-ui, sans-serif';
  const SHARP = 160;       // pixels for the text size, while following the edges
  const MOST_WIDE = 4000;  // pixels. Long texts get fewer for each letter: they are written small, and typing stays fast on phones
  const CLOSE = 0.15;      // pixels. The outline is never further from the edge of a letter

  function makePen(width, height) {
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    return canvas.getContext("2d", { willReadFrequently: true });
  }
  function setFont(pen, text, size) {
    pen.font = FONT.replace("{size}", size);
    pen.textAlign = "left";
    // The first letter that has a direction decides, as in dir="auto".
    const first = text.match(/\p{L}/u);
    pen.direction = first && /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(first[0]) ? "rtl" : "ltr";
  }

  const ruler = makePen(1, 1); // only for measuring

  // The app's fonts load when a letter needs them.
  async function loadFonts(text) {
    if (document.fonts) await document.fonts.load(FONT.replace("{size}", 20), text).catch(function () {});
  }

  const known = new Map(); // the last outlines, because they are needed for every page and after every change
  const MOST_KNOWN = 40;

  // Gives the outline of one line of text: { loops, left, right, top, bottom }. Each loop is a list of [x, y], and what is inside an odd
  // number of them is ink. Without any ink, there are no loops.
  function traceText(text) {
    if (!known.has(text)) {
      if (known.size >= MOST_KNOWN) known.delete(known.keys().next().value);
      known.set(text, trace(text));
    }
    return known.get(text);
  }

  function trace(text) {
    const size = Math.min(SHARP, MOST_WIDE / Math.max(0.01, measureText(text)));
    setFont(ruler, text, size);
    // Letters can be larger than their line, such as accents. And in a text with Arabic and English, Firefox only gives the box
    // around a part of it. So this takes whichever is larger, and some room around it.
    const box = ruler.measureText(text), room = function (...sizes) { return Math.ceil(Math.max(...sizes) + size * 0.1); };
    const left = room(0, box.actualBoundingBoxLeft), up = room(box.actualBoundingBoxAscent, box.fontBoundingBoxAscent || size);
    const width = left + room(box.width, box.actualBoundingBoxRight), height = up + room(box.actualBoundingBoxDescent, box.fontBoundingBoxDescent || size / 2);
    const pen = makePen(width, height);
    setFont(pen, text, size);
    pen.fillText(text, left, up);

    const { data } = pen.getImageData(0, 0, pen.canvas.width, pen.canvas.height);
    const cover = new Uint8Array(data.length / 4);
    for (let i = 0; i < cover.length; i++) cover[i] = data[i * 4 + 3];
    const loops = followEdges(cover, pen.canvas.width, pen.canvas.height).map(straighten).filter(function (loop) { return loop.length > 2; })
      .map(function (loop) { return loop.map(function ([x, y]) { return [(x + 0.5 - left) / size, (up - y - 0.5) / size]; }); });
    const all = loops.flat(), most = function (pick, from) { return all.reduce(function (so, point) { return pick(so, point[from]); }, all.length ? all[0][from] : 0); };
    return { loops, left: most(Math.min, 0), right: most(Math.max, 0), bottom: most(Math.min, 1), top: most(Math.max, 1) };
  }

  // Finds the line between ink and paper in a picture: "cover" says for every pixel how much of it is ink, from 0 to 255. Goes through
  // all squares of four pixels. When a corner is ink and the next one isn't, the line crosses the side between them. NEXT says
  // how it goes through the square, always with the ink on its left, so that the pieces join up to closed loops.
  // The corners count 1, 2, 4, 8, from the top left and clockwise, and the sides are 0 to 3, from the top and clockwise.
  const NEXT = [[], [3, 0], [0, 1], [3, 1], [1, 2], [3, 0, 1, 2], [0, 2], [3, 2], [2, 3], [2, 0], [0, 1, 2, 3], [2, 1], [1, 3], [1, 0], [0, 3], []];
  const HALF = 127.5;
  function followEdges(cover, width, height) {
    // Every side has a number: twice that of its pixel, and one more when it goes down from there. "next" has the one that comes after
    // it, or 0. The first side is never crossed, because there is no ink at the edge of the picture.
    const next = new Int32Array(cover.length * 2), crossed = [];
    for (let y = 0; y + 1 < height; y++) {
      let left = 0; // which of the two pixels before are ink: 1 and 8
      for (let at = y * width, end = at + width - 1; at < end; at++) {
        const right = (cover[at + 1] > HALF ? 2 : 0) + (cover[at + width + 1] > HALF ? 4 : 0), kind = left + right;
        left = (right & 2) / 2 + (right & 4) * 2;
        if (kind === 0 || kind === 15) continue; // most of the picture
        const sides = [2 * at, 2 * at + 3, 2 * (at + width), 2 * at + 1], path = NEXT[kind];
        for (let i = 0; i < path.length; i += 2) {
          next[sides[path[i]]] = sides[path[i + 1]];
          crossed.push(sides[path[i]]);
        }
      }
    }
    // Where on the side: closer to the pixel with less ink, the more there is in the other one.
    const place = function (side) {
      const at = side >> 1, other = side & 1 ? at + width : at + 1, x = at % width, y = (at - x) / width;
      const part = (HALF - cover[at]) / (cover[other] - cover[at]);
      return side & 1 ? [x, y + part] : [x + part, y];
    };
    const loops = [];
    for (const start of crossed) {
      if (!next[start]) continue; // it was part of another loop
      const loop = [];
      for (let side = start; next[side];) {
        loop.push(place(side));
        const after = next[side];
        next[side] = 0;
        side = after;
      }
      loops.push(loop);
    }
    return loops;
  }

  // Leaves out the points of a loop that are close to a straight line between others.
  function straighten(loop) {
    // It needs two points that stay: the first one, and the one that is furthest from it.
    const far = function (from) {
      return loop.reduce(function (best, point, i) { const away = Math.hypot(point[0] - loop[from][0], point[1] - loop[from][1]); return away > best[1] ? [i, away] : best; }, [0, 0])[0];
    };
    const middle = far(0), points = [...loop, loop[0]], kept = new Set([0, middle]);
    const waiting = [[0, middle], [middle, loop.length]];
    while (waiting.length) {
      const [from, to] = waiting.pop(), [ax, ay] = points[from], dx = points[to][0] - ax, dy = points[to][1] - ay, long = Math.hypot(dx, dy) || 1;
      let worst = CLOSE, at = 0;
      for (let i = from + 1; i < to; i++) {
        const away = Math.abs((points[i][0] - ax) * dy - (points[i][1] - ay) * dx) / long;
        if (away > worst) [worst, at] = [away, i];
      }
      if (at) {
        kept.add(at);
        waiting.push([from, at], [at, to]);
      }
    }
    return Array.from(kept).sort(function (a, b) { return a - b; }).map(function (i) { return loop[i]; });
  }

  // How wide a line is, without following its edges.
  function measureText(text) {
    setFont(ruler, text, SHARP);
    return ruler.measureText(text).width / SHARP;
  }

  // ---------------------------------------------------------------------------
  // 2. Place. Sizes are in points, 72 to an inch, and x and y count from the bottom left of the page, the way it's seen.
  // ---------------------------------------------------------------------------

  const A4 = 595;           // the short side
  const MARGIN = 0.06;      // of the short side. Printers can't print closer than half of that
  const LINE = 1.3;         // from one line to the next, as a part of the text size
  const MOST_LINES = 4;
  const LARGEST = 0.24;     // the text size, as a part of the short side. Short words would fill the page otherwise
  const STEEP = [30, 60];   // degrees. The text goes from corner to corner, but on very long pages it couldn't be read then
  const SIZES = { small: { once: 0.5, repeated: 13 }, medium: { once: 0.75, repeated: 20 }, large: { once: 1, repeated: 32 } };
  const SLOPE = 30;         // degrees, for a text that is repeated
  const GAPS = [2.2, 2.6];  // between the repeated texts, beside and above each other, as parts of the text size
  const MOST_TIMES = 3000;  // on one page

  // Gives where the text goes on a page of this size: { size, cos, sin, spots }. All lines have the same size and slope, and each spot is
  // { text, x, y }: a line of the text, and where it starts. wish = { text, pattern: "once" or "repeated", size: see SIZES }.
  // On larger and smaller pages, everything grows and shrinks with the page.
  function placeText({ width, height }, { text, pattern, size }) {
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (!words.length) return { size: 0, cos: 1, sin: 0, spots: [] };
    return (pattern === "once" ? placeOnce : placeRepeated)(width, height, words, SIZES[size][pattern]);
  }

  // From corner to corner, as large as it can be, in one line or more.
  function placeOnce(width, height, words, part) {
    const short = Math.min(width, height), degrees = Math.atan2(height, width) * 180 / Math.PI;
    const slope = Math.min(Math.max(degrees, STEEP[0]), STEEP[1]) * Math.PI / 180, cos = Math.cos(slope), sin = Math.sin(slope);
    const wide = width - 2 * MARGIN * short, tall = height - 2 * MARGIN * short;
    let best = null;
    for (let count = 1; count <= Math.min(MOST_LINES, words.length); count++) {
      const lines = breakLines(words, count), across = Math.max(...lines.map(measureText)), down = (lines.length - 1) * LINE + 1;
      const size = Math.min(wide / (across * cos + down * sin), tall / (across * sin + down * cos), LARGEST * short);
      if (!best || size > best.size * 1.05) best = { size, lines };
    }
    const size = best.size * part, shapes = best.lines.map(traceText);
    // The middle of the ink is in the middle of the page, whether the letters go up, down or both.
    const top = shapes[0].top, bottom = shapes[shapes.length - 1].bottom - (shapes.length - 1) * LINE;
    const spots = best.lines.map(function (text, i) {
      const x = -(shapes[i].left + shapes[i].right) / 2 * size, y = (-i * LINE - (top + bottom) / 2) * size;
      return { text, x: width / 2 + x * cos - y * sin, y: height / 2 + x * sin + y * cos };
    });
    return { size, cos, sin, spots };
  }

  // Puts words on this many lines, so that the longest one is as short as possible.
  function breakLines(words, count) {
    const space = measureText("n n") - measureText("nn"), wide = words.map(measureText), known = new Map();
    // The best way for the words from this one on: { longest, ends }, with the place where each line ends.
    const breakFrom = function (start, count) {
      const key = start + " " + count;
      if (known.has(key)) return known.get(key);
      let best = { longest: Infinity }, line = -space;
      for (let end = start + 1; end <= words.length - count + 1; end++) {
        line += space + wide[end - 1];
        if (count === 1 && end < words.length) continue;
        const rest = count === 1 ? { longest: 0, ends: [] } : breakFrom(end, count - 1), longest = Math.max(line, rest.longest);
        if (longest < best.longest) best = { longest, ends: [end, ...rest.ends] };
      }
      known.set(key, best);
      return best;
    };
    return breakFrom(0, count).ends.map(function (end, i, ends) { return words.slice(i ? ends[i - 1] : 0, end).join(" "); });
  }

  // All over the page, like bricks in a wall, so that nobody can cut it off. One of them is in the middle.
  function placeRepeated(width, height, words, points) {
    const text = words.join(" "), shape = traceText(text), across = shape.right - shape.left;
    const slope = SLOPE * Math.PI / 180, cos = Math.cos(slope), sin = Math.sin(slope), short = Math.min(width, height);
    // A long text must fit on the page once.
    let size = Math.min(points * short / A4, (width / cos) * 0.86 / Math.max(across, 1), (height / sin) * 0.86 / Math.max(across, 1));
    const area = (across + GAPS[0]) * GAPS[1] * size * size;
    size *= Math.sqrt(Math.max(1, width * height / area / MOST_TIMES));

    const step = (across + GAPS[0]) * size, row = GAPS[1] * size, reach = Math.hypot(width, height) / 2;
    const middle = (shape.left + shape.right) / 2 * size, lift = (shape.top + shape.bottom) / 2 * size, spots = [];
    const rows = Math.ceil(reach / row) + 1, columns = Math.ceil(reach / step) + 1;
    for (let j = -rows; j <= rows; j++) {
      for (let i = -columns; i <= columns; i++) {
        const x = (i + (j % 2 ? 0.5 : 0)) * step - middle, y = -j * row - lift;
        const spot = { text, x: width / 2 + x * cos - y * sin, y: height / 2 + x * sin + y * cos };
        if (touches(spot, shape, size, cos, sin, width, height)) spots.push(spot);
      }
    }
    return { size, cos, sin, spots };
  }
  // Is any of it on the page?
  function touches({ x, y }, { left, right, top, bottom }, size, cos, sin, width, height) {
    const corners = [[left, bottom], [right, bottom], [left, top], [right, top]].map(function ([a, b]) { return [x + (a * cos - b * sin) * size, y + (a * sin + b * cos) * size]; });
    const [xs, ys] = [0, 1].map(function (i) { return corners.map(function (corner) { return corner[i]; }); });
    return Math.max(...xs) > 0 && Math.min(...xs) < width && Math.max(...ys) > 0 && Math.min(...ys) < height;
  }

  // ---------------------------------------------------------------------------
  // 3. PDF
  // ---------------------------------------------------------------------------

  // The text lies on top of the page, because a scan would cover it otherwise, and what is under it shines through. The gray is in the
  // middle between white and black, so it can be seen on both.
  const COLORS = { gray: [0.5, 0.5, 0.5], red: [0.86, 0.1, 0.14], blue: [0.1, 0.3, 0.86] };
  const STRENGTHS = { light: 0.18, medium: 0.32, strong: 0.55 }; // 1 would hide what is under it

  // Draws the text on a canvas with a picture of the page, the same way as in the PDF.
  function paintText(canvas, shape, wish) {
    const { size, cos, sin, spots } = placeText(shape, wish), pen = canvas.getContext("2d"), scale = canvas.width / shape.width;
    pen.save();
    pen.fillStyle = "rgb(" + COLORS[wish.color].map(function (part) { return Math.round(part * 255); }).join(" ") + " / " + STRENGTHS[wish.strength] + ")";
    for (const { text, x, y } of spots) {
      pen.setTransform(cos * size * scale, -sin * size * scale, -sin * size * scale, -cos * size * scale, x * scale, (shape.height - y) * scale);
      pen.fill(drawLoops(traceText(text)), "evenodd");
    }
    pen.restore();
  }
  function drawLoops(outline) {
    if (!outline.path) {
      outline.path = new Path2D();
      for (const loop of outline.loops) {
        loop.forEach(function ([x, y], i) { if (i) outline.path.lineTo(x, y); else outline.path.moveTo(x, y); });
        outline.path.closePath();
      }
    }
    return outline.path;
  }

  const UNIT = 2000; // steps for the text size, so that all numbers in an outline are whole
  function short(number) { return String(Number(number.toFixed(4))); }

  // Everything that several pages share is in the new PDF once: the outline of each line, the settings, and for pages of the same size also
  // the steps that draw them. Gives a function that writes the text on a page.
  function startWriting(Lib, doc, wish) {
    const { context } = doc, name = Lib.PDFName.of, frame = {}, shared = new Map();
    const once = function (key, make) {
      if (!shared.has(key)) shared.set(key, make());
      return shared.get(key);
    };
    const look = context.register(context.obj({ Type: "ExtGState", ca: STRENGTHS[wish.strength], BM: "Normal" }));
    const addOutline = function (text) {
      const { loops, left, right, top, bottom } = traceText(text), whole = function (value) { return Math.round(value * UNIT); };
      const code = loops.map(function (loop) { return loop.map(function ([x, y], i) { return whole(x) + " " + whole(y) + (i ? " l" : " m"); }).join("\n") + "\nh"; }).join("\n") + "\nf*";
      return context.register(context.flateStream(code, {
        Type: "XObject", Subtype: "Form", BBox: [whole(left) - 1, whole(bottom) - 1, whole(right) + 1, whole(top) + 1], Resources: {},
      }));
    };
    // The steps that draw the text on a page. "names" are what the outlines are called there.
    const drawSteps = function (matrix, { size, cos, sin, spots }, texts, names, lookName) {
      const scale = size / UNIT;
      const turn = [cos * scale, sin * scale, -sin * scale, cos * scale].map(function (value) { return String(Number(value.toPrecision(6))); }).join(" ");
      return [
        "q " + lookName + " gs " + COLORS[wish.color].join(" ") + " rg " + matrix.map(short).join(" ") + " cm",
        ...spots.map(function ({ text, x, y }) { return "q " + turn + " " + short(x) + " " + short(y) + " cm " + names[texts.indexOf(text)] + " Do Q"; }),
        "Q",
      ].join("\n");
    };

    return function (page) {
      const { matrix, ...shape } = seePage(Lib, page), place = placeText(shape, wish), size = [shape.width, shape.height, ...matrix].join(" ");
      const texts = Array.from(new Set(place.spots.map(function (spot) { return spot.text; })));
      const outlines = texts.map(function (text) { return once("outline " + text, function () { return addOutline(text); }); });

      if (isCovered(Lib, page)) {
        const [a, b, c, d, x, y] = matrix, corners = [x, y, x + a * shape.width + c * shape.height, y + b * shape.width + d * shape.height];
        const box = [Math.min(corners[0], corners[2]), Math.min(corners[1], corners[3]), Math.max(corners[0], corners[2]), Math.max(corners[1], corners[3])];
        const layer = once("layer " + size, function () {
          const names = texts.map(function (_, i) { return "Text" + i; });
          return context.register(context.obj({
            Type: "Annot", Subtype: "Watermark", Rect: box, F: ON_PAPER,
            AP: { N: context.register(context.flateStream(drawSteps(matrix, place, texts, names.map(function (name) { return "/" + name; }), "/Look"), {
              Type: "XObject", Subtype: "Form", BBox: box,
              Resources: { XObject: Object.fromEntries(names.map(function (name, i) { return [name, outlines[i]]; })), ExtGState: { Look: look } },
            })) },
          }));
        });
        page.node.set(name("Annots"), context.obj([...tools.itemsOn(page), layer]));
      } else {
        const names = listThings(Lib, page, "XObject", "Watermark", outlines), [lookName] = listThings(Lib, page, "ExtGState", "Watermark", [look]);
        const { before, contents, after } = closeSteps(Lib, page, frame);
        // An "artifact" isn't part of the text for screen readers.
        const steps = once(["steps", size, ...names, lookName].join(" "), function () {
          return context.register(context.flateStream("/Artifact <</Type /Pagination /Subtype /Watermark>> BDC\n" + drawSteps(matrix, place, texts, names, lookName) + "\nEMC"));
        });
        const end = once("end " + after, function () { return context.register(context.stream(after)); });
        page.node.set(name("Contents"), context.obj([before, ...contents, end, steps]));
      }
      // On a page with something see-through, some programs mix all colors as for printing, and photos get paler. This says not to.
      if (!page.node.has(name("Group"))) page.node.set(name("Group"), once("group", function () { return context.register(context.obj({ Type: "Group", S: "Transparency", CS: "DeviceRGB", I: true })); }));
    };
  }

  // Stamps, drawings and pictures that someone put on a page later lie on top of all that the page draws itself, and would cover the text.
  // On such a page, the text is put on top of them, in the same way. Some have no drawing, and PDF programs make one. These kinds are
  // only marks, or fields to fill in:
  const HARMLESS = ["Link", "Popup", "Text", "Highlight", "Underline", "Squiggly", "StrikeOut", "Widget"];
  const HIDDEN = 2 | 32;                 // what isn't shown on a screen
  const ON_PAPER = 4 | 64 | 128 | 512;   // it's printed too, and can't be moved or changed by accident
  function isCovered(Lib, page) {
    const { PDFName, PDFDict, PDFNumber } = Lib;
    return tools.itemsOn(page).some(function (value) {
      const item = page.doc.context.lookup(value);
      if (!(item instanceof PDFDict)) return false;
      const kind = item.lookup(PDFName.of("Subtype")), flags = item.lookup(PDFName.of("F"));
      return !(flags instanceof PDFNumber && flags.asNumber() & HIDDEN) && !(kind instanceof PDFName && HARMLESS.includes(kind.decodeText()));
    });
  }

  // Gives a new PDF with the text on its pages. wish = { pages, text, pattern, size, color, strength }: see placeText(), COLORS and STRENGTHS.
  // It opens the bytes itself. onStep() is called now and then. Fails with the codes of openPdf(), and with "damaged" when the
  // new PDF can't be opened again.
  async function addWatermark(bytes, password, wish, onStep) {
    let { doc } = await openPdf(bytes, password);
    bytes = null; // makes room
    const Lib = window.PDFLib;
    await loadFonts(wish.text);
    window.CompressWork.clean(Lib, doc);
    await onStep();

    const pages = doc.getPages(), count = pages.length, write = startWriting(Lib, doc, wish);
    for (const number of new Set(wish.pages)) {
      write(pages[number - 1]);
      await onStep();
    }
    const made = new Blob([await doc.save({ useObjectStreams: true, updateFieldAppearances: false, addDefaultPage: false, objectsPerTick: 1500 })], { type: "application/pdf" });
    doc = null;
    await pause();
    await window.CompressWork.checkPdf(made, count);
    return made;
  }

  // ---------------------------------------------------------------------------
  // 4. Images. A PDF program can take the text off a page again. When page and text are one picture, that's a lot of work.
  // ---------------------------------------------------------------------------

  const SHORT_SIDE = 1654;     // pixels: 200 for each inch of A4, so that small print can still be read
  const MOST_SCALE = 300 / 72; // for small pages
  const MOST_AREA = 16e6;      // pixels. Some phones can't draw more at once
  const QUALITY = 0.75;        // of the JPGs. Text is as easy to read as with more

  // Gives { pdf, lacksText }: a new PDF whose pages are images, in the same sizes, and whether some text couldn't be drawn. onStep(n, total) is
  // called before each page. Fails with the codes of savePages().
  async function turnIntoImages(pdf, count, onStep) {
    const { images, lacksText } = await window.PdfPictures.savePages(pdf, "", {
      numbers: Array.from({ length: count }, function (_, i) { return i + 1; }), kind: "JPG", quality: QUALITY,
      longest: function ({ width, height }) {
        const scale = Math.min(MOST_SCALE, SHORT_SIDE / Math.min(width, height), Math.sqrt(MOST_AREA / (width * height)));
        return Math.max(1, Math.round(Math.max(width, height) * scale));
      },
    }, function (n) { return onStep(n, count); });
    const pages = [];
    for (const { blob, shape } of images) pages.push({ ...await window.ImageWork.openImage(new Uint8Array(await blob.arrayBuffer())), page: shape });
    const made = window.ImageWork.makeImagePdf(pages);
    await window.CompressWork.checkPdf(made, count);
    return { pdf: made, lacksText };
  }

  window.WatermarkWork = { loadFonts, traceText, placeText, paintText, addWatermark, turnIntoImages };
})();
