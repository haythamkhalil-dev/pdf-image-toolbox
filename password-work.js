// PDF & Image Toolbox: locking a PDF with a password, and taking a password off. No interface code here.
//
// 1. Passwords  how they go into the file, how good they are, and making one
// 2. Locking    encrypting everything in a PDF
// 3. PDF        making the new one, and checking it
//
// The PDF library can lock a PDF too, but it only encrypts the data of images and pages, not the texts that describe them.
// Some images then lose their colors, because programs try to decrypt those texts. It's also slow, and takes 25 times the memory of
// the file. So the library only makes the keys here, the browser encrypts, and writeLocked() writes the file.

(function () {
  "use strict";

  const { problem, openPdf, plainPassword, pause, tools } = window.PdfWork;

  // ---------------------------------------------------------------------------
  // 1. Passwords
  // ---------------------------------------------------------------------------

  // Is it easy to guess? Whoever has the file can let a program try passwords, as many as it can. This counts how many there are of
  // this kind, as a power of 2. With 100,000 tries in a second, 2^50 take more than 300 years.
  // Good passwords can't be told from bad ones for sure ("Ramadan2026"), so nothing should say that one is safe.
  const ENOUGH = 50;
  function isWeak(password) {
    const letters = Array.from(plainPassword(password));
    const kinds = [[/[0-9]/, 10], [/[a-z]/, 26], [/[A-Z]/, 26], [/[ -/:-@[-`{-~]/, 33], [/[^ -~]/, 30]];
    const choices = kinds.reduce(function (sum, [kind, count]) { return sum + (letters.some(function (letter) { return kind.test(letter); }) ? count : 0); }, 0);
    // "aaaa" and "1234" are no better than one letter.
    const real = letters.filter(function (letter, i) { return !i || Math.abs(letter.codePointAt(0) - letters[i - 1].codePointAt(0)) > 1; });
    return real.length * Math.log2(choices || 1) < ENOUGH;
  }

  // Makes a password such as "k7mq-2xhd-9fwt-p4ra", without letters that look like others. It's easy to read out on the phone, and there are
  // 2^79 of them.
  const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789", GROUPS = 4, IN_GROUP = 4;
  function suggest() {
    const most = 256 - 256 % LETTERS.length; // with the numbers above, some letters would come more often
    const pick = function () {
      const [number] = crypto.getRandomValues(new Uint8Array(1));
      return number < most ? LETTERS[number % LETTERS.length] : pick();
    };
    return Array.from({ length: GROUPS }, function () { return Array.from({ length: IN_GROUP }, pick).join(""); }).join("-");
  }

  // ---------------------------------------------------------------------------
  // 2. Locking. Everything is encrypted with one key (AES-256), and that key is in the file, encrypted with the password.
  // ---------------------------------------------------------------------------

  // Gives a function that encrypts bytes. The result starts with 16 random ones, so that the same bytes never look the same.
  async function startCipher(security) {
    // The browser only offers its own encryption on safe addresses (https). The site always has one.
    if (!crypto.subtle) {
      const encrypt = security.getEncryptFn(0, 0);
      return async function (bytes) { return encrypt(bytes); };
    }
    const key = await crypto.subtle.importKey("raw", security.encryptionKey, "AES-CBC", false, ["encrypt"]);
    return async function (bytes) {
      const iv = crypto.getRandomValues(new Uint8Array(16));
      const locked = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv }, key, bytes));
      return joinBytes([iv, locked]);
    };
  }

  function joinBytes(parts) {
    const all = new Uint8Array(parts.reduce(function (sum, part) { return sum + part.length; }, 0));
    let at = 0;
    for (const part of parts) {
      all.set(part, at);
      at += part.length;
    }
    return all;
  }
  // A part of a PDF, the way it's written in the file.
  function toBytes(thing) {
    const bytes = new Uint8Array(thing.sizeInBytes());
    thing.copyBytesInto(bytes, 0);
    return bytes;
  }

  // Gives a copy with all its texts encrypted.
  async function lockTexts(Lib, thing, encrypt) {
    const { PDFDict, PDFArray, PDFString, PDFHexString } = Lib;
    if (thing instanceof PDFString || thing instanceof PDFHexString) {
      const locked = await encrypt(thing.asBytes());
      return PDFHexString.of(Array.from(locked, function (byte) { return byte.toString(16).padStart(2, "0"); }).join(""));
    }
    if (thing instanceof PDFDict) {
      const copy = PDFDict.withContext(thing.context);
      for (const [name, value] of thing.entries()) copy.set(name, await lockTexts(Lib, value, encrypt));
      return copy;
    }
    if (thing instanceof PDFArray) {
      const copy = PDFArray.withContext(thing.context);
      for (const value of thing.asArray()) copy.push(await lockTexts(Lib, value, encrypt));
      return copy;
    }
    return thing;
  }

  const IN_PACK = 100;     // objects
  const IN_MEMORY = 8e6;   // bytes. More than that go into a Blob, which the browser can move out of memory

  // Writes an open PDF with everything encrypted, and gives it as a Blob. The PDF is used up by that, to save memory.
  // A file is a row of numbered objects, with a list at the end that says where each one is. Small ones are packed together.
  async function writeLocked(Lib, doc, encrypt, onStep) {
    const { context } = doc, { Root, Info, ID, Encrypt } = context.trailerInfo, name = Lib.PDFName.of;
    const { deflate } = window.ImageWork.tools;
    const pack = async function (bytes) { return new Uint8Array(await (await deflate(bytes)).arrayBuffer()); };
    const encoder = new TextEncoder();

    const finished = [], places = new Map([[0, [0, 0, 65535]]]); // for each number: a kind, and two numbers that say where
    let parts = [], length = 0, waiting = 0;
    const write = function (...more) {
      for (const part of more) {
        const bytes = typeof part === "string" ? encoder.encode(part) : part;
        parts.push(bytes);
        length += bytes.length;
        waiting += bytes.length;
      }
      if (waiting < IN_MEMORY) return;
      finished.push(new Blob(parts));
      parts = [];
      waiting = 0;
    };
    const writeObject = function (ref, ...content) {
      places.set(ref.objectNumber, [1, length, ref.generationNumber]);
      write(ref.objectNumber + " " + ref.generationNumber + " obj\n", ...content, "\nendobj\n");
    };
    const writeStream = function (ref, dict, data) {
      dict.set(name("Length"), Lib.PDFNumber.of(data.length));
      writeObject(ref, toBytes(dict), "\nstream\n", data, "\nendstream");
    };

    let small = [];
    const writeSmall = async function () {
      if (!small.length) return;
      const ref = context.nextRef(), starts = [], content = [];
      let at = 0;
      small.forEach(function ([number, bytes], i) {
        places.set(number, [2, ref.objectNumber, i]);
        starts.push(number + " " + at);
        content.push(bytes, new Uint8Array([10]));
        at += bytes.length + 1;
      });
      const list = encoder.encode(starts.join(" ") + "\n");
      const dict = context.obj({ Type: "ObjStm", N: small.length, First: list.length, Filter: "FlateDecode" });
      small = [];
      writeStream(ref, dict, await encrypt(await pack(joinBytes([list, ...content]))));
    };

    write(toBytes(context.header), "\n");
    const objects = context.enumerateIndirectObjects().reverse();
    while (objects.length) {
      const [ref, thing] = objects.pop();
      context.delete(ref);
      if (ref === Encrypt) { // says how the rest is encrypted
        writeObject(ref, toBytes(thing));
      } else if (thing instanceof Lib.PDFStream) {
        const data = thing.getContents();
        tools.dropExceptions(Lib, thing.dict); // here, everything is encrypted
        writeStream(ref, await lockTexts(Lib, thing.dict, encrypt), await encrypt(data));
      } else if (ref === Root || ref.generationNumber) { // Adobe Reader 8 can't find a packed Root in a locked PDF
        writeObject(ref, toBytes(await lockTexts(Lib, thing, encrypt)));
      } else {
        small.push([ref.objectNumber, toBytes(thing)]);
        if (small.length === IN_PACK) await writeSmall();
      }
      await onStep();
    }
    await writeSmall();

    // The list. It's never encrypted, because programs need it first.
    const own = context.nextRef();
    places.set(own.objectNumber, [1, length, 0]);
    const numbers = Array.from(places.keys()).sort(function (a, b) { return a - b; });
    const table = new DataView(new ArrayBuffer(numbers.length * 7)), rows = []; // each row: the first number, and how many follow each other
    numbers.forEach(function (number, i) {
      const [kind, first, second] = places.get(number);
      table.setUint8(i * 7, kind);
      table.setUint32(i * 7 + 1, first);
      table.setUint16(i * 7 + 5, second);
      if (i && numbers[i - 1] === number - 1) rows[rows.length - 1]++;
      else rows.push(number, 1);
    });
    const start = length;
    const dict = context.obj({ Type: "XRef", Size: own.objectNumber + 1, W: [1, 4, 2], Index: rows, Filter: "FlateDecode", Root, Info, ID, Encrypt });
    writeStream(own, dict, await pack(new Uint8Array(table.buffer)));
    write("startxref\n" + start + "\n%%EOF\n");
    return new Blob([...finished, ...parts], { type: "application/pdf" });
  }

  // ---------------------------------------------------------------------------
  // 3. PDF
  // ---------------------------------------------------------------------------

  // Whoever has the password may do everything. A PDF can also ask programs not to print or copy, but many of them don't care.
  const ALLOWED = {
    printing: "highResolution", modifying: true, copying: true, annotating: true, fillingForms: true, contentAccessibility: true, documentAssembly: true,
  };

  // Gives a new PDF, as a Blob, that only opens with the new password. Without one, it opens for everyone. The PDF is opened with the old
  // one, if it has any. onStep() is called now and then. Fails with the codes of openPdf(), and with "notLocked" when the new PDF isn't as it
  // should be.
  async function setPassword(bytes, password, newPassword, onStep) {
    let { doc } = await openPdf(bytes, password);
    bytes = null; // makes room
    const Lib = window.PDFLib, count = doc.getPageCount(), secret = plainPassword(newPassword);
    await onStep();
    window.CompressWork.clean(Lib, doc);
    await onStep();
    if (!secret) {
      const open = new Blob([await doc.save({ useObjectStreams: true, updateFieldAppearances: false, addDefaultPage: false, objectsPerTick: 1500 })], { type: "application/pdf" });
      doc = null;
      await pause();
      await window.CompressWork.checkPdf(open, count);
      return open;
    }

    // With two different passwords, one would open the PDF with limits, and only the other one could change them.
    doc.encrypt({ algorithm: "AES-256", userPassword: secret, ownerPassword: secret, permissions: ALLOWED });
    const locked = await writeLocked(Lib, doc, await startCipher(doc.context.security), onStep);
    doc = null;
    await pause();
    await checkLock(locked, secret, count);
    return locked;
  }

  // The new PDF must be closed without the password, and open with it. If something went wrong here, nobody could ever open it.
  async function checkLock(pdf, password, count) {
    if (await countPages(pdf, "") !== null || await countPages(pdf, password) !== count) throw problem("notLocked");
  }

  // Gives null when the PDF doesn't open with this password. The library that made the file isn't asked, but the one that draws pages,
  // which also reads only the parts that it needs.
  async function countPages(pdf, password) {
    try {
      const pictures = await window.PdfPictures.openPictures(pdf, password);
      pictures.close();
      return pictures.count;
    } catch (error) {
      if (error.name === "PasswordException") return null;
    }
    // It doesn't run in old browsers.
    return openPdf(await pdf.arrayBuffer(), password).then(function ({ pages }) { return pages.length; }, function (error) {
      if (["locked", "wrongPassword"].includes(error.code)) return null;
      throw error;
    });
  }

  window.PasswordWork = { isWeak, suggest, setPassword };
})();
