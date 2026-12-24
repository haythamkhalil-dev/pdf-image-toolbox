// PDF & Image Toolbox: what a photo says about itself, and taking that out. No interface code here.
// image-work.js has the parts that read JPGs and PNGs.
//
// 1. Reading   the place, time, camera, name and more, wherever programs write them
// 2. Cleaning  the same photo again, with only what is needed to show it
// 3. HDR       the layer that makes lights brighter on some screens
// 4. Start     both together, and a check
//
// The picture itself is never touched: its data is copied byte for byte. Three things around it
// stay, because the photo would look different without them: the color profile, how to turn the
// photo, and the HDR layer.

(function () {
  "use strict";

  const {
    problem, textAt, findKind, readSegments, findExtra, findHidden, findOrientation, openExif, readEntries, readChunks, inflateAll, END_OF_IMAGE,
  } = window.ImageWork.tools;

  // Kinds of data are named with web addresses. They are only names: nothing is loaded from there.
  const WEB = "http:" + "//";

  // ---------------------------------------------------------------------------
  // 1. Reading. The same facts can be in up to four places: Exif (from the camera), XMP and IPTC
  //    (from programs), and plain texts.
  // ---------------------------------------------------------------------------

  // What was found so far. "spots" are places on the map, "areas" are names such as a city.
  function newFacts() {
    return { spots: [], areas: [], times: [], cameras: [], names: [], texts: [], wiped: false, copy: false, video: false };
  }

  // Gives { place, time, camera, name, text, wiped, copy, video }. The first five are texts, or "".
  //   wiped   the place was overwritten with zeros. Android does that when it hands out a photo
  //   copy    there is a small copy of the picture. It can still show what was cut off
  //   video   there is a video, such as the seconds around the moment
  function tellFacts({ spots, areas, times, cameras, names, texts, wiped, copy, video }) {
    const area = Array.from(new Set(areas)).join(", ");
    const place = spots[0] && area ? spots[0] + " (" + area + ")" : spots[0] || area;
    // "Copyright Sara Ali" says nothing new after "Sara Ali".
    const people = names.filter(function (name, i) {
      return !names.some(function (other, j) { return (" " + name + " ").includes(" " + other + " ") && (name !== other || j < i); });
    });
    const text = Array.from(new Set(texts), function (part) { return part.replace(/\.+$/, ""); }).join(". ");
    return {
      place: place || "", time: times[0] || "", camera: cameras[0] || "", name: people.join(", "),
      text: Array.from(text).length > MOST_TEXT ? Array.from(text).slice(0, MOST_TEXT).join("") + "\u2026" : text,
      wiped: wiped && !spots.length, copy, video,
    };
  }
  const MOST_TEXT = 200;

  function add(list, text) {
    const clean = text.replace(/[\0-\x1f\x7f\ufffd]+/g, " ").trim();
    if (/[\p{L}\p{N}]/u.test(clean)) list.push(clean);
  }
  // "2024:03:12 09:30:00" (Exif), "2024-03-12T09:30:00+02:00" (XMP) and "20240312" (IPTC). Cameras
  // without a set clock write zeros.
  function addTime(facts, text) {
    const found = text.trim().match(/^(\d{4})[:-]?(\d\d)[:-]?(\d\d)(?:[T ](\d\d:\d\d(?::\d\d)?))?/);
    if (found && Number(found[1])) facts.times.push(found.slice(1, 4).join("-") + (found[4] ? " " + found[4] : ""));
  }
  function addSpot(facts, north, east) {
    // 0, 0 is in the sea, and means that the camera didn't know.
    if (Math.abs(north) + Math.abs(east) > 0) facts.spots.push(north.toFixed(5) + ", " + east.toFixed(5));
  }
  function addCamera(facts, maker, model, number) {
    const name = model.toLowerCase().startsWith(maker.toLowerCase()) ? model : (maker + " " + model).trim();
    // The number tells which photos are from the same camera.
    if (name || number) add(facts.cameras, name + (number ? " (#" + number + ")" : ""));
  }

  // Newer programs write UTF-8, older ones the letters of Western Europe.
  function decode(bytes) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch (error) { return new TextDecoder("windows-1252").decode(bytes); }
  }

  // ---- Exif ----

  function readExif(exif, facts) {
    const texts = {}, place = {};
    const text = function ({ at, count }) { return decode(exif.subarray(at, at + count)).split("\0")[0].trim(); };
    try {
      const { view, little, first } = openExif(exif);
      const number = function (at) {
        const value = view.getUint32(at, little) / view.getUint32(at + 4, little);
        return Number.isFinite(value) ? value : 0;
      };
      const readPlace = function (list) {
        for (const entry of readEntries(view, list, little)) {
          const { tag, count, at } = entry;
          if (tag === 1 || tag === 3) place[tag] = text(entry);
          if (tag !== 2 && tag !== 4 || count !== 3) continue;
          place[tag] = number(at) + number(at + 8) / 60 + number(at + 16) / 3600;
          if (exif.subarray(at, at + 24).every(function (byte) { return byte === 0; })) facts.wiped = true;
        }
      };
      const readList = function (list) {
        for (const entry of readEntries(view, list, little)) {
          const { tag, type, count, at } = entry;
          if (tag === 0x8769) readList(view.getUint32(at, little)); // more about the photo
          else if (tag === 0x8825) readPlace(view.getUint32(at, little));
          else if (type === 2 || type === 129) texts[tag] = text(entry);
          else if (tag >= 0x9c9b && tag <= 0x9c9f) texts[tag] = new TextDecoder("utf-16le").decode(exif.subarray(at, at + count)); // from Windows
          else if (tag === 0x9286) texts[tag] = readComment(exif.subarray(at, at + count), little);
        }
      };
      readList(first);
      // The second list is about a small copy of the picture.
      const second = view.getUint32(first + 2 + view.getUint16(first, little) * 12, little);
      if (second) for (const { tag } of readEntries(view, second, little)) if (tag === 0x0201 || tag === 0x0111) facts.copy = true;
    } catch (error) { /* cut off: keep what was found */ }

    const get = function (tag) { return texts[tag] || ""; };
    addSpot(facts, place[2] * (place[1] === "S" ? -1 : 1), place[4] * (place[3] === "W" ? -1 : 1));
    for (const tag of [0x9003, 0x9004, 0x0132]) addTime(facts, get(tag));
    addCamera(facts, get(0x010f), get(0x0110), get(0xa431));
    for (const tag of [0xa430, 0x013b, 0x9c9d, 0x8298]) add(facts.names, get(tag));
    for (const tag of [0x9c9b, 0x010e, 0x9286, 0x9c9c, 0x9c9e, 0x9c9f]) add(facts.texts, get(tag));
  }

  // Starts with 8 letters that say how it's written.
  function readComment(bytes, little) {
    const kind = textAt(bytes, 0, 7), rest = bytes.subarray(8);
    if (kind === "UNICODE") return new TextDecoder(little ? "utf-16le" : "utf-16be").decode(rest);
    return kind === "ASCII\0\0" ? decode(rest) : "";
  }

  // ---- XMP: a small XML file ----

  // Gives what each entry says, as { address: [texts] }, at any depth. A list belongs to the
  // entry around it.
  function readXmp(bytes) {
    const said = {};
    let xml;
    try {
      xml = new DOMParser().parseFromString(new TextDecoder().decode(bytes).replace(/^[\0\s\ufeff]+|[\0\s]+$/g, ""), "application/xml");
    } catch (error) {
      return said;
    }
    if (xml.querySelector("parsererror")) return said;
    const note = function (name, text) { if (text.trim()) (said[name] = said[name] || []).push(text.trim()); };
    const isList = function ({ namespaceURI }) { return /22-rdf-syntax-ns#$/.test(namespaceURI); };
    for (const part of xml.getElementsByTagName("*")) {
      for (const { namespaceURI, localName, value } of part.attributes) if (namespaceURI) note(namespaceURI + localName, value);
      if (part.children.length) continue;
      let entry = part;
      while (isList(entry) && entry.parentElement) entry = entry.parentElement;
      note(entry.namespaceURI + entry.localName, part.textContent);
    }
    return said;
  }
  // The texts of an entry whose address ends like this.
  function sayings(said, end) {
    return Object.keys(said).filter(function (name) { return name.endsWith(end); }).flatMap(function (name) { return said[name]; });
  }

  function useXmp(said, facts) {
    const all = function (...ends) { return ends.flatMap(function (end) { return sayings(said, end); }); };
    const [north, east] = ["/exif/1.0/GPSLatitude", "/exif/1.0/GPSLongitude"].map(function (end) { return readAngle(all(end)[0] || ""); });
    addSpot(facts, north, east);
    for (const text of all("CiAdrCity", "/photoshop/1.0/City", "/Location", "/photoshop/1.0/State", "/photoshop/1.0/Country", "ext/City", "ext/CountryName", "ext/Sublocation")) add(facts.areas, text);
    for (const text of all("/exif/1.0/DateTimeOriginal", "/photoshop/1.0/DateCreated", "/xap/1.0/CreateDate")) addTime(facts, text);
    addCamera(facts, all("/tiff/1.0/Make")[0] || "", all("/tiff/1.0/Model")[0] || "", all("/aux/SerialNumber")[0] || "");
    // Also the people in the picture. Photo programs write their names beside the faces.
    for (const text of all("/dc/elements/1.1/creator", "/regions/Name", "#PersonDisplayName", "/PersonInImage", "/dc/elements/1.1/rights")) add(facts.names, text);
    for (const text of all("/dc/elements/1.1/title", "/dc/elements/1.1/description", "/photoshop/1.0/Headline", "/dc/elements/1.1/subject")) add(facts.texts, text);
  }

  // "30,2.664N" or "30,2,39.8N"
  function readAngle(text) {
    const found = text.match(/^(\d+),(\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?))?([NSEW])$/);
    if (!found) return NaN;
    return (Number(found[1]) + found[2] / 60 + (found[3] || 0) / 3600) * (/[SW]/.test(found[4]) ? -1 : 1);
  }

  // ---- IPTC: from photo programs and news agencies, inside data for Photoshop ----

  function readPhotoshop(bytes, facts) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    try {
      for (let at = 0; textAt(bytes, at, 4) === "8BIM";) {
        const kind = view.getUint16(at + 4);
        const start = at + 6 + (bytes[at + 6] + 2 & ~1) + 4; // after a name of an even length
        const size = view.getUint32(start - 4);
        if (kind === 0x0404) readIptc(bytes.subarray(start, start + size), facts);
        if (kind === 0x0409 || kind === 0x040c) facts.copy = true;
        at = start + size + (size & 1);
      }
    } catch (error) { /* cut off */ }
  }
  function readIptc(bytes, facts) {
    for (let at = 0; bytes[at] === 0x1c;) {
      const size = bytes[at + 3] << 8 | bytes[at + 4];
      const text = decode(bytes.subarray(at + 5, at + 5 + size));
      if (bytes[at + 1] === 2) {
        const kind = bytes[at + 2];
        if ([90, 92, 95, 101].includes(kind)) add(facts.areas, text);
        else if (kind === 55) addTime(facts, text);
        else if ([80, 116].includes(kind)) add(facts.names, text);
        else if ([5, 25, 105, 120].includes(kind)) add(facts.texts, text);
      }
      at += 5 + size;
    }
  }

  // ---- Both kinds of photos ----

  const XMP_NAME = WEB + "ns.adobe.com/xap/1.0/\0";

  function readJpg(bytes) {
    const facts = newFacts();
    for (const segment of readSegments(bytes)) {
      const { marker, start, end } = segment;
      const extra = findExtra(bytes, segment), data = bytes.subarray(start, end);
      if (extra === "Exif") readExif(data.subarray(6), facts);
      else if (extra === "comment") add(facts.texts, decode(data));
      else if (extra === "JFIF" && data.length > 14 || textAt(data, 0, 4) === "JFXX") facts.copy = true;
      else if (marker === 0xe1 && textAt(data, 0, XMP_NAME.length) === XMP_NAME) useXmp(readXmp(data.subarray(XMP_NAME.length)), facts);
      else if (marker === 0xed && textAt(data, 0, 14) === "Photoshop 3.0\0") readPhotoshop(data.subarray(14), facts);
      else if (marker === END_OF_IMAGE) readRest(bytes.subarray(end), facts);
    }
    return tellFacts(facts);
  }

  // What comes after the picture. Some programs forgot to take away the rest of a picture there
  // after making it smaller.
  function readRest(rest, facts) {
    if (find(rest, "ftyp") >= 0) facts.video = true;
    const layer = findLayer(rest);
    const others = layer ? [rest.subarray(0, layer.from), rest.subarray(layer.to)] : [rest];
    if (others.some(function (part) { return find(part, "\xff\xd8\xff") >= 0 || find(part, "IDAT") >= 0; })) facts.copy = true;
  }

  function find(bytes, text, from = 0) {
    const codes = Array.from(text, function (letter) { return letter.charCodeAt(0); });
    for (let at = bytes.indexOf(codes[0], from); at >= 0; at = bytes.indexOf(codes[0], at + 1)) {
      if (codes.every(function (code, i) { return bytes[at + i] === code; })) return at;
    }
    return -1;
  }

  async function readPng(bytes) {
    const facts = newFacts(), later = [];
    for (const { name, start, end } of readChunks(bytes)) {
      const data = bytes.subarray(start, end);
      if (name === "eXIf") readExif(data, facts);
      else if (name === "tIME") later.push([data[0] << 8 | data[1], ...data.subarray(2, 4)].map(function (n) { return String(n).padStart(2, "0"); }).join("-"));
      else if (["tEXt", "zTXt", "iTXt"].includes(name)) later.push(...await readText(name, data, facts));
      else if (name === "IEND") readRest(bytes.subarray(end + 4), facts);
    }
    for (const text of later) addTime(facts, text); // when it was saved, if nothing better was found
    return tellFacts(facts);
  }

  // A text in a PNG has a name, and can be packed. Gives a list of times.
  async function readText(kind, data, facts) {
    const cut = function (bytes) { const at = bytes.indexOf(0); return [bytes.subarray(0, at), bytes.subarray(at + 1)]; };
    const [key, rest] = cut(data);
    let bytes = rest, packed = false;
    if (kind === "zTXt") [packed, bytes] = [true, rest.subarray(1)];
    if (kind === "iTXt") [packed, bytes] = [rest[0] === 1, cut(cut(rest.subarray(2))[1])[1]]; // after the language, and the name in it
    if (packed) bytes = await inflateAll(bytes);

    const name = textAt(key, 0, key.length).toLowerCase();
    if (name === "xml:com.adobe.xmp") useXmp(readXmp(bytes), facts);
    else if (name.startsWith("raw profile type ")) readRaw(bytes, facts);
    else if (["author", "artist", "copyright"].includes(name)) add(facts.names, decode(bytes));
    else if (["creation time", "date:create"].includes(name)) return [decode(bytes)];
    // The last three are what someone asked an AI program for.
    else if (["title", "description", "comment", "keywords", "subject", "caption", "parameters", "prompt", "workflow"].includes(name)) add(facts.texts, decode(bytes));
    return [];
  }

  // Some programs write the hidden data of a JPG as digits: its kind, its length, and then
  // two digits for each byte.
  function readRaw(text, facts) {
    const digits = decode(text).trim().split(/\s+/).slice(2).join("");
    const bytes = Uint8Array.from(digits.match(/[0-9a-f]{2}/gi) || [], function (pair) { return parseInt(pair, 16); });
    if (textAt(bytes, 0, 4) === "Exif") readExif(bytes.subarray(6), facts);
    else if (textAt(bytes, 0, 4) === "8BIM") readPhotoshop(bytes, facts);
    else if (find(bytes.subarray(0, 200), "<") >= 0) useXmp(readXmp(bytes.subarray(find(bytes, "<"))), facts);
  }

  // For a JPG that is in a PDF: the same facts, or null when it hides nothing.
  function readHidden(bytes) {
    const [first] = findHidden(bytes);
    return first ? readJpg(bytes.subarray(first.from ? 0 : first.to)) : null;
  }

  // ---------------------------------------------------------------------------
  // 2. Cleaning
  // ---------------------------------------------------------------------------

  function concat(parts) {
    const all = new Uint8Array(parts.reduce(function (sum, part) { return sum + part.length; }, 0));
    let at = 0;
    for (const part of parts) {
      all.set(part, at);
      at += part.length;
    }
    return all;
  }

  // Gives a JPG with nothing in it but the picture, its colors, and the segments in "more".
  function rebuildJpg(bytes, more) {
    const kept = [];
    let end = []; // a photo that was cut off has none. Adding it would change how browsers show the rest
    for (const segment of readSegments(bytes)) {
      const { marker, at, start, end: after } = segment;
      const extra = findExtra(bytes, segment);
      if (marker === END_OF_IMAGE) end = [0xff, END_OF_IMAGE];
      const isPicture = marker >= 0xc0 && marker <= 0xcf || marker >= 0xda && marker <= 0xdf;
      if (extra === "ICC_PROFILE" || isPicture) kept.push(bytes.subarray(at, after));
      else if (extra === "Adobe") kept.push(makeSegment(marker, bytes.subarray(start, start + 12)));
      // Without the small copy that can follow. Its size is in the last two bytes.
      else if (extra === "JFIF" && after - start >= 14) kept.push(makeSegment(marker, [...bytes.subarray(start, start + 12), 0, 0]));
    }
    const first = kept.length && kept[0][1] === 0xe0 ? 1 : 0; // JFIF wants to be the first one
    return concat([[0xff, 0xd8], ...kept.slice(0, first), ...more, ...kept.slice(first), end]);
  }
  function makeSegment(marker, data) {
    const size = data.length + 2;
    return new Uint8Array([0xff, marker, size >> 8, size & 255, ...data]);
  }
  function bytesOf(text) { return new TextEncoder().encode(text); }

  // What Exif data says about how to show the photo: { orientation, adobeRgb, gains }.
  //   adobeRgb  the colors are "Adobe RGB". Some cameras only say so here, without adding a profile,
  //             and programs that know this would show paler colors without it
  //   gains     two numbers from the notes of an iPhone (16 bytes): how strong its HDR layer is
  function readLook(exif) {
    const look = { orientation: findOrientation(exif), adobeRgb: false, gains: null };
    try {
      const { view, little, first } = openExif(exif);
      const follow = function (list, wanted, next) {
        for (const entry of readEntries(view, list, little)) if (entry.tag === wanted) next(entry, view.getUint32(entry.at, little));
      };
      follow(first, EXIF_LIST, function (_, list) {
        follow(list, 0x927c, function ({ at, count }) { look.gains = readGains(exif.subarray(at, at + count)); });
        follow(list, 0xa005, function (_, more) { follow(more, 1, function ({ at }) { look.adobeRgb = textAt(exif, at, 3) === "R03"; }); });
      });
    } catch (error) { /* cut off */ }
    return look;
  }
  const EXIF_LIST = 0x8769;
  const APPLE = "Apple iOS\0\0\x01MM"; // how the notes begin. Then follows a list like those in Exif data

  function readGains(notes) {
    if (textAt(notes, 0, APPLE.length) !== APPLE) return null;
    const view = new DataView(notes.buffer, notes.byteOffset, notes.length);
    const [one, other] = [0x21, 0x30].map(function (wanted) {
      const entry = Array.from(readEntries(view, APPLE.length, false)).find(function ({ tag, type, count }) { return tag === wanted && type === 10 && count === 1; });
      return entry && notes.subarray(entry.at, entry.at + 8);
    });
    return one && other && one.length + other.length === 16 ? [...one, ...other] : null;
  }

  // Writes the same again, and nothing else. Gives null when there is nothing to say.
  function writeLook({ orientation, adobeRgb, gains }) {
    const second = [];
    if (gains) {
      const notes = [...bytesOf(APPLE), ...writeList([[0x21, 10, 1, gains.slice(0, 8)], [0x30, 10, 1, gains.slice(8)]], APPLE.length)];
      second.push([0x927c, 7, notes.length, notes]);
    }
    if (adobeRgb) second.push([0xa001, 3, 1, [255, 255]], [0xa005, 4, 1, null, [[1, 2, 4, bytesOf("R03\0")]]]);
    const first = [];
    if (orientation !== 1) first.push([0x0112, 3, 1, [0, orientation]]);
    if (second.length) first.push([EXIF_LIST, 4, 1, null, second]);
    return first.length ? new Uint8Array([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, ...writeList(first, 8)]) : null;
  }
  // A list for Exif data that begins at "start". Each entry is [tag, type, count, bytes], or has a list
  // of its own as the fifth. More than 4 bytes go after the list.
  function writeList(entries, start) {
    const end = start + 6 + entries.length * 12, after = [];
    const lines = entries.flatMap(function ([tag, type, count, bytes, list]) {
      const place = end + after.length;
      const more = list ? writeList(list, place) : bytes.length > 4 ? bytes : [];
      after.push(...more);
      return [tag >> 8, tag & 255, 0, type, ...four(count), ...(more.length ? four(place) : [...bytes, 0, 0, 0, 0].slice(0, 4))];
    });
    return [0, entries.length, ...lines, 0, 0, 0, 0, ...after];
  }
  function four(n) { return [n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255]; }

  // Gives { bytes, cut, dimmed }: the new photo, whether the end of the old one is missing, and
  // whether it had an HDR layer that couldn't be kept.
  function cleanJpg(bytes) {
    let look = null, hasProfile = false, size = null, scanned = 0, rest = null;
    for (const segment of readSegments(bytes)) {
      const { marker, at, start, end } = segment;
      // Something unknown after the picture began could be a part of it.
      if (scanned && bytes.subarray(scanned, at).some(function (byte) { return byte !== 0xff; })) throw problem("damaged");
      const extra = findExtra(bytes, segment);
      if (extra === "Exif" && !look) look = readLook(bytes.subarray(start + 6, end));
      if (extra === "ICC_PROFILE") hasProfile = true;
      if (marker === END_OF_IMAGE) rest = bytes.subarray(end);
      if (scanned || marker === 0xda) scanned = end;
      size = size || readSize(bytes, segment);
    }
    if (!size || !scanned) throw problem("damaged");

    look = look || { orientation: 1 };
    // Programs only look for a layer when the photo mentions one.
    const mentions = findMentions(bytes);
    const layer = rest && Object.values(mentions).some(Boolean) && findLayer(rest);
    // A layer with another shape was forgotten when the photo was cut, and still shows the whole.
    const fits = layer && (layer.isKnown || look.gains) && Math.abs(layer.size.width * size.height / (layer.size.height * size.width) - 1) < 0.02;
    const exif = writeLook({ ...look, adobeRgb: look.adobeRgb && !hasProfile, gains: fits && layer.isApple ? look.gains : null });
    const more = exif ? [makeSegment(0xe1, [...bytesOf("Exif\0\0"), ...exif])] : [];
    return { bytes: fits ? addLayer(bytes, more, layer, mentions) : rebuildJpg(bytes, more), cut: !rest, dimmed: Boolean(layer) && !fits };
  }

  function readSize(bytes, { marker, start }) {
    if (marker < 0xc0 || marker > 0xcf || [0xc4, 0xc8, 0xcc].includes(marker)) return null;
    const height = bytes[start + 1] << 8 | bytes[start + 2], width = bytes[start + 3] << 8 | bytes[start + 4];
    return width && height ? { width, height } : null;
  }

  // What stays in a PNG: the picture, its colors, the shape of its pixels, and moving pictures.
  const SHOWN = [
    "IHDR", "PLTE", "tRNS", "IDAT", "IEND", "gAMA", "cHRM", "sRGB", "iCCP", "cICP", "mDCV", "cLLI", "mDCv", "cLLi", "sBIT", "bKGD", "pHYs",
    "acTL", "fcTL", "fdAT",
  ];
  function cleanPng(bytes) {
    const kept = [bytes.subarray(0, 8)];
    let orientation = 1, ended = false;
    for (const { name, at, start, end } of readChunks(bytes)) {
      const data = bytes.subarray(start, end);
      if (SHOWN.includes(name) || name === "gmAP" && data.length < MOST_ISO) kept.push(bytes.subarray(at, end + 4));
      if (name === "eXIf") orientation = findOrientation(data);
      // An HDR layer is a PNG of its own, and "gmAP" has its settings.
      if (name === "gdAT") {
        try {
          const layer = cleanPng(data).bytes;
          kept.push(isSame(layer, data) ? bytes.subarray(at, end + 4) : makeChunk(name, layer));
        } catch (error) { /* damaged, so no program shows it */ }
      }
      if (name === "IEND") ended = end + 4 <= bytes.length;
    }
    if (!ended) throw problem("damaged");
    const exif = writeLook({ orientation });
    if (exif) kept.splice(2, 0, makeChunk("eXIf", exif)); // after IHDR
    return { bytes: concat(kept), cut: false, dimmed: false };
  }

  function makeChunk(name, data) {
    const inside = concat([bytesOf(name), data]);
    let sum = -1; // the check sum that PNGs use (CRC-32)
    for (const byte of inside) {
      sum ^= byte;
      for (let i = 0; i < 8; i++) sum = sum >>> 1 ^ (sum & 1 ? 0xedb88320 : 0);
    }
    return concat([four(data.length), inside, four(~sum)]);
  }

  // ---------------------------------------------------------------------------
  // 3. HDR. Newer phones add a second, gray picture after the photo. It says where lights are
  //    brighter than white. Screens that can show that do, and all others ignore it.
  // ---------------------------------------------------------------------------

  // The settings of the layer: only numbers. There are three ways to write them, and a photo can
  // use several: Google and Adobe (hdrgm), Apple, and the ISO standard, in a segment of its own.
  const RDF = WEB + "www.w3.org/1999/02/22-rdf-syntax-ns#";
  const SETTINGS = [
    ["hdrgm", WEB + "ns.adobe.com/hdr-gain-map/1.0/",
      ["Version", "GainMapMin", "GainMapMax", "Gamma", "OffsetSDR", "OffsetHDR", "HDRCapacityMin", "HDRCapacityMax", "BaseRenditionIsHDR"]],
    ["HDRGainMap", WEB + "ns.apple.com/HDRGainMap/1.0/", ["HDRGainMapVersion", "HDRGainMapHeadroom"]],
    ["apdi", WEB + "ns.apple.com/pixeldatainfo/1.0/", ["AuxiliaryImageType"]],
  ];
  const ISO_NAME = "urn:iso:std:iso:ts:21496:-1\0";
  const MOST_ISO = 300; // bytes. The longest ones by the standard have about half of this

  // Finds the layer in what comes after a photo: { from, to, jpg, size, xmp, iso, isApple, isKnown }.
  // "xmp" and "iso" are the segments with its settings. When "isKnown" is false, the most important
  // one isn't there: iPhones can have it in the photo instead.
  function findLayer(rest) {
    for (let from = find(rest, "\xff\xd8\xff"), tries = 0; from >= 0 && tries < 20; tries++) {
      const jpg = rest.subarray(from);
      let size = null, said = {}, iso = null, to = 0;
      for (const segment of readSegments(jpg)) {
        const { marker, start, end } = segment;
        const data = jpg.subarray(start, end);
        if (marker === 0xe1 && textAt(data, 0, XMP_NAME.length) === XMP_NAME) said = readXmp(data.subarray(XMP_NAME.length));
        if (marker === 0xe2 && textAt(data, 0, ISO_NAME.length) === ISO_NAME && data.length < MOST_ISO) iso = makeSegment(marker, data);
        if (marker === END_OF_IMAGE) to = from + end;
        size = size || readSize(jpg, segment);
      }
      if (!to || !size) return null;
      const has = function (name) { return sayings(said, name).length > 0; };
      const isGoogle = has("/hdr-gain-map/1.0/GainMapMax"), isApple = /hdrgainmap$/.test(sayings(said, "/pixeldatainfo/1.0/AuxiliaryImageType")[0]);
      if (isGoogle || isApple || iso) {
        const isKnown = isGoogle || Boolean(iso) || has("/HDRGainMap/1.0/HDRGainMapHeadroom");
        return { from, to, jpg, size, iso, xmp: isGoogle || isApple ? makeXmp(writeSettings(said)) : null, isApple, isKnown };
      }
      from = find(rest, "\xff\xd8\xff", to);
    }
    return null;
  }

  function makeXmp(inside) {
    return makeSegment(0xe1, bytesOf(XMP_NAME + '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="' + RDF + '"><rdf:Description rdf:about=""' +
      inside + "</rdf:Description></rdf:RDF></x:xmpmeta>"));
  }
  // Only known names, and only numbers, yes or no, and the one fixed name of Apple.
  function writeSettings(said) {
    let start = "", lists = "";
    for (const [prefix, address, names] of SETTINGS) {
      const known = names.filter(function (name) {
        return said[address + name] && said[address + name].every(function (value) { return /^(-?[\d.]+(e[+-]?\d+)?|true|false|urn:com:apple:photo:\d+:aux:hdrgainmap)$/i.test(value); });
      });
      if (known.length) start += " xmlns:" + prefix + '="' + address + '"';
      for (const name of known) {
        const values = said[address + name], tag = prefix + ":" + name;
        if (values.length === 1) start += " " + tag + '="' + values[0] + '"';
        else lists += "<" + tag + "><rdf:Seq>" + values.map(function (value) { return "<rdf:li>" + value + "</rdf:li>"; }).join("") + "</rdf:Seq></" + tag + ">";
      }
    }
    return start + ">" + lists;
  }

  // The three ways a photo can mention its layer: { google, iso, list }.
  function findMentions(bytes) {
    const mentions = { google: false, iso: false, list: false };
    for (const { marker, start, end } of readSegments(bytes)) {
      const starts = function (name) { return textAt(bytes.subarray(0, end), start, name.length) === name; };
      if (marker === 0xe1 && starts(XMP_NAME) && sayings(readXmp(bytes.subarray(start + XMP_NAME.length, end)), "/hdr-gain-map/1.0/Version").length) mentions.google = true;
      if (marker === 0xe2 && starts(ISO_NAME)) mentions.iso = true;
      if (marker === 0xe2 && starts("MPF\0")) mentions.list = true;
    }
    return mentions;
  }

  // Does the photo have a layer? For resize-work.js.
  function hasLayer(bytes) {
    if (!Object.values(findMentions(bytes)).some(Boolean)) return false;
    for (const { marker, end } of readSegments(bytes)) if (marker === END_OF_IMAGE) return Boolean(findLayer(bytes.subarray(end)));
    return false;
  }

  // Gives the photo with its cleaned layer after it, and mentions it in the same ways as before.
  function addLayer(bytes, more, layer, mentions) {
    const second = rebuildJpg(layer.jpg.subarray(0, layer.to - layer.from), [layer.xmp, layer.iso].filter(Boolean));
    if (mentions.google) {
      const google = WEB + "ns.google.com/photos/1.0/container/";
      const item = function (kind, size) {
        return '<rdf:li rdf:parseType="Resource"><Container:Item Item:Semantic="' + kind + '" Item:Mime="image/jpeg"' + size + "/></rdf:li>";
      };
      more.push(makeXmp(' xmlns:Container="' + google + '" xmlns:Item="' + google + 'item/" xmlns:hdrgm="' + SETTINGS[0][1] + '" hdrgm:Version="1.0">' +
        "<Container:Directory><rdf:Seq>" + item("Primary", "") + item("GainMap", ' Item:Length="' + second.length + '"') + "</rdf:Seq></Container:Directory>"));
    }
    if (mentions.iso) more.push(makeSegment(0xe2, [...bytesOf(ISO_NAME), 0, 0, 0, 0])); // the version of the standard

    if (!mentions.list) return concat([rebuildJpg(bytes, more), second]);
    // A list of the pictures in the file (MPF), with their sizes and where they begin.
    const makeList = function (size, distance) {
      return makeSegment(0xe2, [
        ...bytesOf("MPF\0"), 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 3,
        0xb0, 0, 0, 7, 0, 0, 0, 4, ...bytesOf("0100"), 0xb0, 1, 0, 4, 0, 0, 0, 1, 0, 0, 0, 2, 0xb0, 2, 0, 7, 0, 0, 0, 32, 0, 0, 0, 50, 0, 0, 0, 0,
        0, 3, 0, 0, ...four(size), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...four(second.length), ...four(distance), 0, 0, 0, 0,
      ]);
    };
    // The numbers are only known once the list is in its place. Distances count from inside it.
    const photo = rebuildJpg(bytes, [...more, makeList(0, 0)]);
    const at = find(photo, "MPF\0MM");
    photo.set(makeList(photo.length, photo.length - at - 4), at - 4);
    return concat([photo, second]);
  }

  // ---------------------------------------------------------------------------
  // 4. Start
  // ---------------------------------------------------------------------------

  // Gives { kind, bytes, facts, changed, cut, dimmed }: the new photo, and what the old one said.
  // "changed" is false when nothing was hidden in it. Fails with "damaged", or with "notClean" when
  // the new photo still says something, or isn't the same picture. That should never happen.
  async function cleanPhoto(bytes) {
    const kind = findKind(bytes);
    const [read, clean] = kind === "JPG" ? [readJpg, cleanJpg] : [readPng, cleanPng];
    const made = clean(bytes);
    const now = await read(made.bytes);
    const isClean = !Object.values(now).some(Boolean) && isSame(clean(made.bytes).bytes, made.bytes) && isSamePicture(kind, bytes, made.bytes);
    if (!isClean) throw problem("notClean");
    return { kind, ...made, facts: await read(bytes), changed: !isSame(bytes, made.bytes) };
  }

  function isSame(one, other) {
    if (one.length !== other.length) return false;
    for (let i = 0; i < one.length; i++) if (one[i] !== other[i]) return false;
    return true;
  }
  // Compares everything the picture and its colors are made of.
  function isSamePicture(kind, one, other) {
    const [a, b] = [one, other].map(kind === "JPG" ? listJpg : listPng);
    return a.length === b.length && a.every(function (part, i) { return isSame(part, b[i]); });
  }
  function listJpg(bytes) {
    return Array.from(readSegments(bytes)).filter(function (segment) {
      return ["ICC_PROFILE", null].includes(findExtra(bytes, segment)) && segment.marker !== END_OF_IMAGE && segment.marker < 0xf0;
    }).map(function ({ at, end }) { return bytes.subarray(at, end); });
  }
  function listPng(bytes) {
    return Array.from(readChunks(bytes)).filter(function ({ name }) { return SHOWN.includes(name); }).map(function ({ at, end }) { return bytes.subarray(at, end); });
  }

  window.PhotoDetails = { cleanPhoto, readHidden, readSize, hasLayer };
})();
