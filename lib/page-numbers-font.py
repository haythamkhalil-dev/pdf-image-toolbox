# Makes page-numbers-font.js: the letters and digits that Page numbers writes into a PDF. The app doesn't need this file.
#
# Run it in this folder, with Python and the packages fonttools and brotli: python3 page-numbers-font.py
# To write another word, add it to WORDS (Arabic) or its letters to LETTERS.

import base64
import io
import json

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

LATIN = TTFont("ibm-plex-sans-latin-400.woff2")
ARABIC = TTFont("ibm-plex-sans-arabic-400.woff2")
LETTERS = "0123456789 /Pageof"
DIGITS = "٠١٢٣٤٥٦٧٨٩"
# An Arabic letter has another shape at the start (init), in the middle (medi) and at the end (fina) of a word.
WORDS = {"صفحة": ["init", "medi", "medi", "fina"], "من": ["init", "fina"]}
KEPT = ("GlyphOrder", "head", "hhea", "maxp", "hmtx", "loca", "glyf")  # the parts of a font that a PDF needs


def find_shape(letter, form):
    name = ARABIC.getBestCmap()[ord(letter)]
    table = ARABIC["GSUB"].table
    for record in table.FeatureList.FeatureRecord:
        if record.FeatureTag != form:
            continue
        for index in record.Feature.LookupListIndex:
            for part in table.LookupList.Lookup[index].SubTable:
                mapping = getattr(getattr(part, "ExtSubTable", part), "mapping", {})
                if name in mapping:
                    return mapping[name]
    raise SystemExit("no such shape: " + letter + " " + form)


names, glyphs, widths, numbers = [".notdef"], {".notdef": TTGlyphPen(None).glyph()}, {".notdef": 500}, {}


def add(font, name):
    """Copies a shape, and gives its number in the new font and its width."""
    key = (id(font), name)
    if key not in numbers:
        own = "g%d" % len(names)
        drawing, pen = DecomposingRecordingPen(font.getGlyphSet()), TTGlyphPen(None)
        font.getGlyphSet()[name].draw(drawing)
        drawing.replay(pen)
        names.append(own)
        glyphs[own] = pen.glyph()
        widths[own] = font["hmtx"][name][0]
        numbers[key] = len(names) - 1
    return [numbers[key], widths[names[numbers[key]]]]


letters = {letter: add(font, font.getBestCmap()[ord(letter)]) for font, text in ((LATIN, LETTERS), (ARABIC, DIGITS)) for letter in text}
words = {
    word: [add(ARABIC, find_shape(letter, form)) + [letter] for letter, form in reversed(list(zip(word, forms)))]
    for word, forms in WORDS.items()
}

builder = FontBuilder(1000, isTTF=True)
builder.setupGlyphOrder(names)
builder.setupGlyf(glyphs)
font = builder.font
builder.setupHorizontalMetrics({name: (widths[name], getattr(font["glyf"][name], "xMin", 0) or 0) for name in names})
builder.setupHorizontalHeader(ascent=1025, descent=-400)
builder.setupMaxp()
font["head"].created = font["head"].modified = 0  # so that the file is always the same
font.recalcTimestamp = False
for tag in list(font.keys()):
    if tag not in KEPT:
        del font[tag]
file = io.BytesIO()
font.save(file)


def write(value):
    return json.dumps(value, ensure_ascii=False, separators=(", ", ": "))


head = font["head"]
script = f"""// The letters and digits that Page numbers writes into a PDF: a small part of IBM Plex Sans and IBM Plex Sans Arabic, whose
// licenses are beside it. page-numbers-font.py made this file. Numbers are in thousandths of the text size.
window.PageNumbersFont = {{
  // [number of the shape in the font, width]
  letters: {write(letters)},
  // Arabic letters change their shape in a word. These are the right ones, from left to right: [number, width, letter]
  words: {write(words)},
  box: {write([head.xMin, head.yMin, head.xMax, head.yMax])},
  // The font itself, as TrueType
  file: "{base64.b64encode(file.getvalue()).decode()}",
}};
"""
with open("page-numbers-font.js", "w", encoding="utf-8") as out:
    out.write(script)
print(len(names), "shapes,", len(file.getvalue()), "bytes")
