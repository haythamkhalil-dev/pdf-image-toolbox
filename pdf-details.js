// PDF & Image Toolbox: what a PDF says about itself, and changing it. No interface code here. pdf-work.js
// opens the PDFs and has the parts that Merge and Split need too.
//
// 1. Dates     as PDFs write them
// 2. Reading   the details, and what else is in the file
// 3. Changing  writing a new PDF, and checking it
//
// The whole document is saved again here, instead of copying its pages as Merge does. So tags,
// attached files and page labels stay.
//
// The same details are often in two places: a short list ("Info") and a longer one ("XMP").
// Programs read either, so a change in only one of them could leave the old name in the file.
// The new PDF has only the first.

(function () {
  "use strict";

  const { problem, openPdf, pause, tools } = window.PdfWork;

  // ---------------------------------------------------------------------------
  // 1. Dates
  // ---------------------------------------------------------------------------

  // "D:20240312093000+02'00'" (Info) and "2024-03-12T09:30:00+02:00" (XMP) both give
  // { time: "2024-03-12T09:30:00", zone: "+02:00" }. The time is the one in that time zone, and the
  // zone can be "". Anything else gives null.
  function readDate(text) {
    const found = text.trim().match(
      /^(?:D:)?(\d{4})(?:-?(\d\d)(?:-?(\d\d)(?:[T ]?(\d\d)(?::?(\d\d)(?::?(\d\d)(?:\.\d+)?)?)?)?)?)?(?:(Z)|([+-]\d\d)[':]?(\d\d)?)?[0-9':]*$/);
    if (!found) return null;
    const [, year, month = "01", day = "01", hour = "00", minute = "00", second = "00", utc, hours, minutes = "00"] = found;
    const time = year + "-" + month + "-" + day + "T" + hour + ":" + minute + ":" + second;
    const real = new Date(time + "Z"); // is there such a day?
    if (year === "0000" || isNaN(real) || real.toISOString().slice(0, 19) !== time) return null;
    return { time: time, zone: utc ? "+00:00" : hours ? hours + ":" + minutes : "" };
  }

  function writeDate({ time, zone }) {
    return "D:" + time.replace(/\D/g, "").padEnd(14, "0") + (zone ? zone.replace(":", "'") + "'" : "");
  }

  // Two dates can be the same moment, written for different time zones.
  function sameDate(one, other) {
    const [a, b] = [one, other].map(readDate);
    if (!a || !b) return one === other;
    return a.zone && b.zone ? new Date(a.time + a.zone).getTime() === new Date(b.time + b.zone).getTime() : a.time === b.time;
  }

  // ---------------------------------------------------------------------------
  // 2. Reading
  // ---------------------------------------------------------------------------

  // The details everyone knows: their name in Info, and where they are in XMP. An address in XMP
  // ends the way it's written here.
  const FIELDS = {
    title: ["Title", "/dc/elements/1.1/title"],
    author: ["Author", "/dc/elements/1.1/creator"],
    subject: ["Subject", "/dc/elements/1.1/description"],
    keywords: ["Keywords", "/pdf/1.3/Keywords", "/dc/elements/1.1/subject"],
    creator: ["Creator", "/xap/1.0/CreatorTool"],
    producer: ["Producer", "/pdf/1.3/Producer"],
    created: ["CreationDate", "/xap/1.0/CreateDate"],
    changed: ["ModDate", "/xap/1.0/ModifyDate"],
  };
  const DATES = ["created", "changed"];

  // Tells what an open PDF says about itself:
  //   fields     { title: { value, other } } and so on. "other" is what XMP says, if it's not the
  //              same. A date is "2024-03-12T09:30:00+02:00", or the text as it is if it's no date
  //   extra      more entries, from programs such as Word: [name, text]
  //   xmp        what else XMP says, as [name, text]. null without XMP
  //   marks      "archive" when the PDF is marked for archives (PDF/A), and "accessible" when it's
  //              marked as made for everyone (PDF/UA). These marks are in XMP
  //   comments   the names on comments
  //   photos     photos with hidden data: what each says, see photo-details.js
  //   programs   null, or names of programs that left their own data on pages. Can be empty
  //   files      attached files: { name, size }. The size can be null
  function readDetails(doc) {
    const Lib = window.PDFLib;
    const { fields, info, xmp } = readFields(Lib, doc);
    const { photos, programs } = readObjects(Lib, doc);
    return {
      fields, extra: Object.entries(info).map(function ([name, text]) { return [name, readable(text)]; }),
      xmp: xmp && xmp.others, marks: xmp ? xmp.marks : [], photos, programs,
      comments: Array.from(new Set(findNamed(Lib, doc).map(function (item) { return readText(Lib, item.lookup(Lib.PDFName.of("T"))); }))),
      files: findFiles(Lib, doc).map(function (file) { return { name: file.name, size: file.size }; }),
    };
  }

  // Only the details everyone knows. "info" has the other entries of the short list, and "xmp" is what readXmp() gives.
  function readFields(Lib, doc) {
    const xmp = readXmp(Lib, doc);
    const info = readInfo(Lib, doc);
    const fields = {};
    for (const key in FIELDS) {
      const [name, ...places] = FIELDS[key];
      const isDate = DATES.includes(key);
      const second = places.map(function (place) { return xmp && xmp.known[place] || ""; }).find(Boolean) || "";
      const value = clean(info[name] || "", isDate), other = clean(second, isDate);
      const same = isDate ? sameDate(value, other) : words(value) === words(other);
      // A date in XMP that is no date can't be taken over.
      fields[key] = value ? { value, other: same ? "" : other } : { value: isDate && !readDate(other) ? "" : other, other: "" };
      delete info[name];
    }
    delete info.Trapped; // for printing, not about a person
    return { fields, info, xmp };
  }

  function clean(text, isDate) {
    const date = isDate && readDate(text);
    return date ? date.time + date.zone : text;
  }
  // For a date in a text that is only shown.
  function readable(text) {
    const date = /^(D:\d{4}|\d{4}-\d\d-\d\dT)/.test(text) && readDate(text);
    return date ? date.time.replace("T", " ") : text;
  }
  // "a; b" and "a, b" say the same. The last two are the Arabic ones.
  function words(text) { return text.split(/[\s,;\u060c\u061b]+/).filter(Boolean).join(" "); }

  // ---- Info ----

  function readInfo(Lib, doc) {
    const info = doc.context.lookup(doc.context.trailerInfo.Info);
    const texts = {};
    if (!(info instanceof Lib.PDFDict)) return texts;
    for (const [name] of info.entries()) {
      const text = readText(Lib, info.lookup(name));
      if (text) texts[name.decodeText()] = text;
    }
    return texts;
  }

  function readText(Lib, value) {
    const { PDFString, PDFHexString, PDFName, PDFNumber, PDFBool } = Lib;
    if (value instanceof PDFName) return value.decodeText();
    if (value instanceof PDFNumber || value instanceof PDFBool) return String(value);
    if (!(value instanceof PDFString || value instanceof PDFHexString)) return value && value !== Lib.PDFNull ? "\u2026" : "";
    const bytes = value.asBytes();
    const isUtf8 = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf; // the library doesn't know it
    return (isUtf8 ? new TextDecoder().decode(bytes) : value.decodeText()).replace(/\0/g, "").trim();
  }

  // ---- XMP: a small XML file inside the PDF ----

  function readXmp(Lib, doc) {
    const { PDFName, PDFStream } = Lib;
    if (!doc.catalog.has(PDFName.of("Metadata"))) return null;
    const result = { known: {}, others: [], marks: [] };
    const stream = doc.catalog.lookup(PDFName.of("Metadata"));
    if (!(stream instanceof PDFStream)) return result;
    let xml;
    try {
      const bytes = Lib.decodePDFRawStream(stream).decode();
      const wide = { 0xfeff: "utf-16be", 0xfffe: "utf-16le", 0x003c: "utf-16be", 0x3c00: "utf-16le" }[bytes[0] << 8 | bytes[1]];
      const text = new TextDecoder(wide || "utf-8").decode(bytes).replace(/^[\0\s]+|[\0\s]+$/g, "");
      xml = new DOMParser().parseFromString(text, "application/xml");
    } catch (error) {
      return result;
    }
    if (xml.querySelector("parsererror")) return result;

    const known = Object.values(FIELDS).flatMap(function (places) { return places.slice(1); });
    // read(change) gives the text, with every part of it changed that way.
    const take = function (address, name, read) {
      const text = read(readable);
      if (!text) return;
      const place = known.find(function (end) { return address.endsWith(end); });
      if (place) result.known[place] = read(String);
      else if (!/\/pdf(a|ua)\/ns\//.test(address)) result.others.push([name, text]);
      if (address.endsWith("/pdfa/ns/id/part")) result.marks.push("archive");
      if (address.endsWith("/pdfua/ns/id/part")) result.marks.push("accessible");
    };
    for (const list of xml.getElementsByTagNameNS("*", "Description")) {
      if (list.parentNode.localName !== "RDF") continue;
      for (const { namespaceURI, localName, value } of list.attributes) {
        const isOwn = namespaceURI && !/\/(xmlns\/|22-rdf-syntax-ns#)$/.test(namespaceURI);
        if (isOwn) take(namespaceURI + localName, localName, function (change) { return change(value.trim()); });
      }
      for (const entry of list.children) {
        take(entry.namespaceURI + entry.localName, entry.localName, function (change) { return flatten(entry, change); });
      }
    }
    return result;
  }

  // The texts of an entry and everything below it. Lists of steps ("History") can be deep.
  function flatten(entry, change) {
    const own = Array.from(entry.attributes)
      .filter(function ({ namespaceURI }) { return namespaceURI && !/\/(xmlns\/|XML\/1998\/namespace|22-rdf-syntax-ns#)$/.test(namespaceURI); })
      .map(function ({ value }) { return change(value); });
    const below = entry.children.length
      ? Array.from(entry.children, function (part) { return flatten(part, change); })
      : [change(entry.textContent.trim())];
    return [...own, ...below].filter(Boolean).join(", ");
  }

  // ---- Comments ----

  // Comments, drawings and stamps with the name of their author. For form fields, the same entry
  // is the name of the field.
  function findNamed(Lib, doc) {
    const name = Lib.PDFName.of;
    return doc.getPages().flatMap(tools.itemsOn).map(function (value) { return doc.context.lookup(value); }).filter(function (item) {
      return item instanceof Lib.PDFDict && item.lookup(name("Subtype")) !== name("Widget") && readText(Lib, item.lookup(name("T")));
    });
  }

  // ---- Photos and programs ----

  function readObjects(Lib, doc) {
    const { PDFName, PDFDict, PDFStream } = Lib;
    const name = PDFName.of;
    const photos = [], names = new Set();
    let some = false;
    tools.visitAll(Lib, doc, function (dict, stream) {
      const jpg = stream && tools.readJpg(Lib, stream);
      const hidden = jpg && window.PhotoDetails.readHidden(jpg);
      if (hidden) photos.push(hidden);

      // The same three as in removeProgramData().
      const data = dict !== doc.catalog && dict.lookup(name("Metadata"));
      const pieces = dict.lookup(name("PieceInfo"));
      if (data instanceof PDFStream && data.dict.lookup(name("Subtype")) === name("XML")) some = true;
      if (dict.has(name("LastModified"))) some = true;
      if (pieces instanceof PDFDict) {
        some = true;
        for (const [program] of pieces.entries()) names.add(program.decodeText());
      }
    });
    return { photos, programs: some ? Array.from(names) : null };
  }

  // ---- Attached files ----

  // Files are attached to the whole document, to a page (a paper clip) or to anything else ("AF").
  // Gives { name, size, spec } for each, where spec is what holds the file.
  function findFiles(Lib, doc) {
    const { PDFName, PDFDict, PDFArray, PDFNumber, PDFStream } = Lib;
    const name = PDFName.of;
    const specs = new Map(); // with the name that a list gives it
    const add = function (spec, title) {
      if (spec instanceof PDFDict && spec.lookup(name("EF")) instanceof PDFDict && !specs.has(spec)) specs.set(spec, title || "");
    };
    for (const [title, spec] of tools.readNames(Lib, doc, "EmbeddedFiles")) add(spec, title);
    tools.visitAll(Lib, doc, function (dict) {
      const more = dict.lookup(name("AF"));
      if (more instanceof PDFArray) more.asArray().forEach(function (value) { add(doc.context.lookup(value)); });
      else add(more);
      if (dict.lookup(name("Subtype")) === name("FileAttachment")) add(dict.lookup(name("FS")));
    });
    return Array.from(specs, function ([spec, title]) {
      const holder = spec.lookup(name("EF"));
      const stream = holder.lookup(name("UF")) || holder.lookup(name("F"));
      const facts = stream instanceof PDFStream && stream.dict.lookup(name("Params"));
      const size = facts instanceof PDFDict && facts.lookup(name("Size"));
      return {
        spec, name: readText(Lib, spec.lookup(name("UF"))) || readText(Lib, spec.lookup(name("F"))) || title,
        size: size instanceof PDFNumber ? size.asNumber() : null,
      };
    });
  }

  // ---------------------------------------------------------------------------
  // 3. Changing
  // ---------------------------------------------------------------------------

  // Gives the bytes of a new PDF. The wish is { fields, remove }: what each of the fields must say
  // (as in readDetails(), "" for nothing), and which of these to take out: "extra", "comments",
  // "photos", "programs", "files". It opens the bytes again itself, so that the PDF on the screen
  // stays as it was. onStep() is called now and then.
  //
  // The new PDF is read again before it's given out. If something that had to go is still in it,
  // this fails with "notClean".
  async function changeDetails(bytes, password, wish, onStep) {
    let { doc } = await openPdf(bytes, password);
    const Lib = window.PDFLib;
    await onStep();
    changeInfo(Lib, doc, wish);
    doc.catalog.delete(Lib.PDFName.of("Metadata"));
    // The same number in two files shows that they belong together, so this one gets its own.
    const number = crypto.getRandomValues(new Uint8Array(16));
    doc.context.trailerInfo.ID = doc.context.obj([number, number]);
    dropSignatures(Lib, doc);
    if (wish.remove.includes("comments")) dropNames(Lib, doc);
    if (wish.remove.includes("files")) dropFiles(Lib, doc);
    if (wish.remove.includes("programs")) tools.removeProgramData(Lib, doc);
    await onStep();
    if (wish.remove.includes("photos")) tools.cleanPhotos(Lib, doc);
    await onStep();
    // The library saves everything in the file, also an old list of details that isn't used now.
    tools.removeUnused(Lib, doc);
    await onStep();
    const made = await doc.save({ useObjectStreams: true, updateFieldAppearances: false, addDefaultPage: false, objectsPerTick: 1500 });
    doc = null; // makes room for the check
    await pause();
    if (!isAsWished((await openPdf(made)).doc, wish)) throw problem("notClean");
    return made;
  }

  function isAsWished(doc, wish) {
    const now = readDetails(doc);
    const fieldsAreRight = Object.keys(FIELDS).every(function (key) {
      return now.fields[key].value === wish.fields[key] && !now.fields[key].other;
    });
    return fieldsAreRight && now.xmp === null && wish.remove.every(function (what) { return !now[what] || !now[what].length && what !== "programs"; });
  }

  function changeInfo(Lib, doc, wish) {
    const { PDFName, PDFDict, PDFString, PDFHexString } = Lib;
    const context = doc.context;
    let info = context.lookup(context.trailerInfo.Info);
    if (!(info instanceof PDFDict)) {
      info = context.obj({});
      context.trailerInfo.Info = context.register(info);
    }
    const before = readInfo(Lib, doc);
    for (const key in FIELDS) {
      const [name] = FIELDS[key];
      const isDate = DATES.includes(key), text = wish.fields[key];
      if (!text) info.delete(PDFName.of(name));
      else if (clean(before[name] || "", isDate) !== text) {
        info.set(PDFName.of(name), isDate ? PDFString.of(writeDate(readDate(text))) : PDFHexString.fromText(text));
      }
      delete before[name];
    }
    if (wish.remove.includes("extra")) for (const [name] of info.entries()) if (!isField(name.decodeText())) info.delete(name);
    // An entry for printing isn't worth a list of its own.
    if (info.entries().every(function ([name]) { return name.decodeText() === "Trapped"; })) delete context.trailerInfo.Info;
  }
  function isField(name) { return Object.values(FIELDS).some(function (places) { return places[0] === name; }); }

  // For Compress PDF: leaves the details as they are, but only in the short list, as in changeDetails(). Gives the
  // marks that go with the longer one: see readDetails().
  function dropXmp(Lib, doc) {
    const { fields, xmp } = readFields(Lib, doc);
    if (!xmp) return [];
    const values = Object.entries(fields).map(function ([key, { value }]) { return [key, value]; });
    changeInfo(Lib, doc, { fields: Object.fromEntries(values), remove: [] });
    doc.catalog.delete(Lib.PDFName.of("Metadata"));
    return xmp.marks;
  }

  // Any change makes a signature invalid. As in Merge, its look stays, and its data goes: it has
  // the name of the person too.
  function dropSignatures(Lib, doc) {
    const { PDFName, PDFDict, PDFArray } = Lib;
    const name = PDFName.of;
    const form = doc.catalog.lookup(name("AcroForm"));
    if (!(form instanceof PDFDict)) return;
    const signed = new Set();
    const collect = function (fields, seen) {
      if (!(fields instanceof PDFArray) || seen.has(fields)) return;
      seen.add(fields);
      for (let i = fields.size() - 1; i >= 0; i--) {
        const field = fields.lookup(i);
        if (!(field instanceof PDFDict)) continue;
        if (tools.isSignature(Lib, field) && field.lookup(name("V"))) {
          signed.add(field);
          fields.remove(i);
        } else {
          collect(field.lookup(name("Kids")), seen);
        }
      }
    };
    collect(form.lookup(name("Fields")), new Set());
    if (!signed.size) return;

    for (const value of doc.getPages().flatMap(tools.itemsOn)) {
      const item = doc.context.lookup(value);
      if (item instanceof PDFDict && (signed.has(item) || signed.has(item.lookup(name("Parent"))))) tools.makeStamp(Lib, item);
    }
    form.delete(name("SigFlags"));
    // What the signature allows, and certificates that prove it.
    for (const key of ["Perms", "DSS"]) doc.catalog.delete(name(key));
  }

  function dropNames(Lib, doc) {
    const name = Lib.PDFName.of;
    for (const item of findNamed(Lib, doc)) {
      item.delete(name("T"));
      // An answer such as "Accepted set by Sara" is a comment of its own, with the name in its text.
      if (item.has(name("StateModel"))) item.delete(name("Contents"));
    }
  }

  function dropFiles(Lib, doc) {
    const { PDFName, PDFDict } = Lib;
    const name = PDFName.of;
    const isClip = function (thing) { return thing instanceof PDFDict && thing.lookup(name("Subtype")) === name("FileAttachment"); };
    const empty = function (dict, kept) {
      for (const [key] of dict.entries()) if (!kept.includes(key.decodeText())) dict.delete(key);
    };
    // The paper clips, and the windows that belong to them.
    for (const page of doc.getPages()) {
      const items = page.node.Annots();
      if (!items) continue;
      for (let i = items.size() - 1; i >= 0; i--) {
        const item = items.lookup(i);
        if (item instanceof PDFDict && (isClip(item) || isClip(item.lookup(name("Parent"))))) items.remove(i);
      }
    }
    // Something else in the PDF can still mention a file or its clip, such as the accessibility
    // tags. So both are emptied too.
    for (const { spec } of findFiles(Lib, doc)) empty(spec, []);
    tools.visitAll(Lib, doc, function (dict) { if (isClip(dict)) empty(dict, ["Type", "Subtype", "Rect"]); });

    const names = doc.catalog.lookup(name("Names"));
    if (names instanceof PDFDict) names.delete(name("EmbeddedFiles"));
    doc.catalog.delete(name("Collection")); // shows the attached files instead of the pages
    if (doc.catalog.lookup(name("PageMode")) === name("UseAttachments")) doc.catalog.delete(name("PageMode"));
  }

  // For Page numbers: the marks of an open PDF that a new one won't have. See readXmp().
  function readMarks(doc) {
    const xmp = readXmp(window.PDFLib, doc);
    return xmp ? xmp.marks : [];
  }

  window.PdfDetails = { readDetails, readMarks, changeDetails, readDate, writeDate, tools: { dropXmp, dropSignatures } }; // the tools are for compress-work.js
})();
