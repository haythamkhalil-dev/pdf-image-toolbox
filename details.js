// PDF & Image Toolbox: the File details screen for a PDF. pdf-details.js reads and changes the details,
// and one-file.js has the file, the messages and the buttons, the same as in Split. photos.js is the
// screen for photos, and decides which of the two gets the chosen files.
//
// 1. Fields    title, author, dates and so on
// 2. The rest  what else is in the file, to tick
// 3. Wish      what the new PDF must say
// 4. Drawing   the pages, and what the new PDF will still say
// 5. Start

(function () {
  "use strict";

  // tests.html has no File details screen, so nothing starts there.
  if (!document.getElementById("details-form")) return;

  const App = window.Toolbox;
  const say = App.say;
  const { make, makeIcon, planStrip, makeSheets, makeGroup, tellPhoto, sizeText, baseName } = App.shared;
  const { readDetails, changeDetails, readDate } = window.PdfDetails;

  const find = function (name) { return document.getElementById("details-" + name); };
  const strip = find("strip"), sum = find("sum"), said = find("said"), rest = find("rest");
  const clearButton = find("clear"), undoButton = find("undo");

  let details = null; // of the open file, as readDetails() gives them

  // ---------------------------------------------------------------------------
  // 1. Fields
  // ---------------------------------------------------------------------------

  // Each is { key, label, input, clear, hint, before }, where "before" is what the input had when
  // the file was opened.
  const fields = [
    ["title", "fieldTitle"], ["author", "fieldAuthor"], ["subject", "fieldSubject", "textarea"], ["keywords", "fieldKeywords", "textarea"],
    ["creator", "fieldCreator"], ["producer", "fieldProducer"], ["created", "fieldCreated", "date"], ["changed", "fieldChanged", "date"],
  ].map(function ([key, label, kind]) {
    const id = "details-field-" + key;
    const box = make("div", "field"), name = make("label"), entry = make("div", "entry"), hint = make("p", "hint");
    const input = make(kind === "textarea" ? "textarea" : "input");
    input.id = name.htmlFor = id;
    input.autocomplete = "off";
    if (kind === "date") {
      input.type = "datetime-local";
      input.step = 1; // with seconds
    } else {
      if (kind) input.rows = 1;
      else input.type = "text";
      input.dir = "auto";
    }
    hint.id = id + "-hint";
    input.setAttribute("aria-describedby", hint.id);
    const clear = make("button", "remove", makeIcon("remove"));
    clear.type = "button";
    const field = { key, label, name, input, clear, hint, isDate: kind === "date", before: "", cleared: false };

    clear.addEventListener("click", function () {
      input.value = "";
      field.cleared = true;
      edited();
      screen.tell("removed", { name: say(label) });
      input.focus();
    });
    input.addEventListener("input", edited);
    const controls = make("span", "controls", clear);
    entry.append(input, controls);
    box.append(name, entry, hint);
    find("fields").append(box);
    return field;
  });

  // Gives what this field must say in the new PDF, as changeDetails() wants it.
  function readField(field) {
    const { key, input, isDate, before, cleared } = field;
    const { value } = details.fields[key];
    if (input.value === before && !cleared) return value; // exactly as it was
    if (!isDate || !input.value) return input.value.trim();
    // A date keeps the time zone it had. The browser leaves out seconds when they are 0.
    const old = readDate(value);
    return input.value.slice(0, 19).padEnd(19, ":00") + (old ? old.zone : "");
  }

  function drawField(field) {
    const { key, label, name, input, clear, hint, isDate } = field;
    const { value, other } = details.fields[key];
    const now = readField(field), isSame = now === value;
    name.textContent = say(label);
    clear.disabled = !now;
    clear.setAttribute("aria-label", say("remove", { name: say(label) }));

    const date = isDate && readDate(now);
    const hints = [];
    if (isDate && now && !date) hints.push(say("notDate", { text: now }));
    if (date && date.zone) hints.push(say("timeZone", { text: "UTC" + date.zone }));
    // Only while it matters: the new PDF has one value.
    if (other && isSame) hints.push(say("otherValue", { text: isDate && readDate(other) ? readDate(other).time.replace("T", " ") : other }));
    hint.textContent = hints.join(" ");
  }

  // ---------------------------------------------------------------------------
  // 2. The rest
  // ---------------------------------------------------------------------------

  // What can be ticked, with its text and what was found, as a list of lines.
  const GROUPS = [
    ["comments", "restComments", function () { return details.comments.map(own); }],
    ["photos", "restPhotos", function () {
      const lines = Array.from(new Set(details.photos.map(function (facts) { return tellPhoto(facts).join(". "); }).filter(Boolean)));
      return lines.length ? lines : [say("photoOther")];
    }],
    ["files", "restFiles", function () {
      return details.files.map(function ({ name, size }) {
        return size === null ? own(name) : say("fileFacts", { pages: "\u2068" + name + "\u2069", size: sizeText(size) });
      });
    }],
    ["extra", "restExtra", function () { return details.extra.map(pair); }],
    ["programs", "restPrograms", function () { return details.programs.map(own); }],
  ];
  const ticked = new Set();

  // The user's own text, in its own direction.
  function own(text) {
    const el = make("bdi", "", text);
    el.dir = "auto";
    return el;
  }
  function pair([name, text]) {
    const line = document.createDocumentFragment();
    line.append(own(name), ": ", own(text));
    return line;
  }

  function has(group) {
    const found = details[group];
    return Boolean(found) && (found.length > 0 || group === "programs"); // programs can have no name
  }

  // Builds the list of what was found. Its parts stay the same elements until the language or the
  // file changes, so that the focus isn't lost.
  function buildRest() {
    const legend = rest.querySelector("legend");
    const found = GROUPS.filter(function ([group]) { return has(group); });
    const parts = found.map(function ([group, key, list]) {
      const box = make("input");
      box.type = "checkbox";
      box.checked = ticked.has(group);
      box.value = group;
      box.addEventListener("change", function () {
        if (box.checked) ticked.add(group);
        else ticked.delete(group);
        edited();
      });
      const label = make("label", "check", box);
      label.append(" ", make("span", "", say(key)));
      const part = make("div", "found", label);
      part.append(...makeLines(list));
      return part;
    });
    if (details.xmp) {
      const part = make("div", "found fixed", make("p", "", say("restXmp")));
      part.append(make("p", "hint", say("xmpAbout")));
      if (details.xmp.length) part.append(makeHidden(details.xmp.map(pair)));
      parts.push(part);
    }
    if (found.length) parts.unshift(make("p", "hint", say("restHint")));
    rest.replaceChildren(legend, ...(parts.length ? parts : [make("p", "hint", say("restNothing"))]));
  }

  const MOST_LINES = 4;
  function makeLines(list) {
    const lines = list();
    if (!lines.length) return [];
    if (lines.length <= MOST_LINES) return [makeList(lines)];
    // An element can only be in one place, so the second list needs its own.
    return [makeList(lines.slice(0, MOST_LINES - 1)), makeHidden(list())];
  }
  function makeList(lines) {
    const list = make("ul");
    list.append(...lines.map(function (line) { return make("li", "", line); }));
    return list;
  }
  // A list that opens with a click.
  function makeHidden(lines) {
    const holder = make("details", "", make("summary", "", say("showAll", { n: lines.length })));
    holder.append(makeList(lines));
    // The short list above it says the same as its first lines.
    holder.addEventListener("toggle", function () {
      const short = holder.previousElementSibling;
      if (short && short.tagName === "UL") short.hidden = holder.open;
    });
    return holder;
  }

  // ---------------------------------------------------------------------------
  // 3. Wish
  // ---------------------------------------------------------------------------

  function readWish() {
    return {
      fields: Object.fromEntries(fields.map(function (field) { return [field.key, readField(field)]; })),
      remove: Array.from(ticked),
    };
  }

  // Did the user take something out?
  function isLess(wish) {
    return wish.remove.length > 0 || fields.some(function ({ key }) { return details.fields[key].value && !wish.fields[key]; });
  }

  function isChanged(wish) {
    return ticked.size > 0 || fields.some(function ({ key }) { return wish.fields[key] !== details.fields[key].value; });
  }

  function edited() {
    screen.changed();
    screen.draw();
    sayLater();
  }

  // Shows the details of the file again, as they were.
  function reset() {
    for (const field of fields) {
      const { value } = details.fields[field.key];
      const date = field.isDate && readDate(value);
      field.input.value = field.isDate ? (date ? date.time : "") : value;
      field.before = field.input.value;
      field.cleared = false;
    }
    ticked.clear();
    drawnIn = null;
  }

  function clearAll() {
    for (const field of fields) {
      field.input.value = "";
      field.cleared = true;
    }
    for (const [group] of GROUPS) if (has(group)) ticked.add(group);
    drawnIn = null;
    edited();
  }

  // ---------------------------------------------------------------------------
  // 4. Drawing
  // ---------------------------------------------------------------------------

  let drawnIn = null; // the language that the list of the rest is in

  function draw(file) {
    fields.forEach(drawField);
    if (drawnIn !== document.documentElement.lang) buildRest();
    drawnIn = document.documentElement.lang;

    const wish = readWish();
    undoButton.hidden = !isChanged(wish);
    drawStrip(file, wish);

    // What stays is what the user wants to know, so say that, and not what changes.
    const stays = [
      ...fields.filter(function ({ key }) { return wish.fields[key]; }).map(function ({ label }) { return say(label); }),
      ...GROUPS.filter(function ([group]) { return has(group) && !ticked.has(group); }).map(function ([, key]) { return say(key); }),
    ];
    const list = new Intl.ListFormat(document.documentElement.lang).format(stays);
    sum.textContent = !stays.length ? say("sumNoDetails") : isChanged(wish) ? say("sumStays", { list: list }) : say("sumUnchanged");
  }

  // All pages, with the title and author under them, as PDF programs show them.
  function drawStrip(file, wish) {
    const { title, author } = wish.fields;
    const group = makeGroup(makeSheets(file.pages, planStrip([file.pages.length])[0]), "titled", "");
    group.querySelector(".caption").append(make("b", "", title ? own(title) : say("noTitle")), author ? make("span", "", own(author)) : "");
    strip.replaceChildren(group);
  }

  // ---------------------------------------------------------------------------
  // 5. Start
  // ---------------------------------------------------------------------------

  const screen = App.startOneFile("details", {
    section: find("part"),
    texts: { choose: "chooseFiles", other: "chooseOtherFiles", working: "savingDetails", manyFiles: "errorOneFileDetails" },
    choose: function (sources) { App.sortDetails(sources); }, // in photos.js
    field: fields[0].input,
    opened: function (file) {
      details = readDetails(file.doc);
      file.doc = null; // it's opened again for saving, so this makes room
      // Attached files stay here, unlike in Merge and Split.
      file.notes = [...file.notes.filter(function (note) { return note !== "attachments"; }), ...details.marks];
      reset();
    },
    draw,
    hasWork: function () { return isChanged(readWish()); },
    make: async function (file, onStep) {
      const wish = readWish();
      let bytes;
      try {
        bytes = await file.source.arrayBuffer();
      } catch (error) {
        throw window.PdfWork.problem("unreadable");
      }
      const made = await changeDetails(bytes, file.password, wish, onStep);
      return { bytes: made, name: baseName(file.name, "file") + "-new.pdf", pages: file.pages.length, less: isLess(wish) };
    },
    ready: function (result) {
      const text = say("pdfReady", { pages: say("pages", { n: result.pages }), size: sizeText(result.size) });
      return result.less ? text + " " + say("detailsGone") : text;
    },
    failed: function (error) {
      return { notClean: "errorNotClean", unreadable: "errorUnreadable" }[error.code] || "errorDetails";
    },
  });

  App.detailsScreen = screen; // for photos.js

  clearButton.addEventListener("click", clearAll);
  undoButton.addEventListener("click", function () {
    reset();
    edited();
    clearButton.focus(); // this button is gone now
  });

  // Screen readers hear what stays once the typing stops, not after every key.
  let saying = 0;
  function sayLater() {
    clearTimeout(saying);
    saying = setTimeout(function () { if (!screen.isBusy()) said.textContent = sum.textContent; }, 1000);
  }
})();
