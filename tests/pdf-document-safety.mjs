import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { createRequire } from "node:module";
import test from "node:test";
import { ParserCleanupError, ParserSession } from "../epub-pdf-session.mjs";

test("the parser owns its byte view and drains cancellation before destroying the task", async () => {
  const source = Uint8Array.of(7, 1, 2, 3, 8);
  const controller = new AbortController();
  const session = new ParserSession(controller.signal);
  const parsing = Promise.withResolvers();
  let destroyed = 0;
  const library = {
    getDocument(options) {
      assert.equal(options.useWasm, false);
      assert.equal(options.disableWorkerRendering, true);
      assert.match(options.wasmUrl, /vendor\/wasm\/$/);
      assert.equal(options.enableXfa, false);
      assert.equal(options.useWorkerFetch, false);
      assert.deepEqual([...options.data], [1, 2, 3]);
      structuredClone(options.data, { transfer: [options.data.buffer] });
      return { promise: parsing.promise, async destroy() { destroyed++; } };
    },
  };
  const work = session.load(library, source.subarray(1, 4));
  controller.abort();
  const checked = assert.rejects(work, { name: "AbortError" });
  assert.deepEqual([...source], [7, 1, 2, 3, 8]);
  assert.equal(destroyed, 0);
  parsing.resolve({ obsolete: true });
  await checked;
  await Promise.all([session.close(), session.close()]);
  assert.equal(destroyed, 1);
  assert.equal(getEventListeners(controller.signal, "abort").length, 0);
  await assert.rejects(new ParserSession(controller.signal).load({}, source), { name: "AbortError" });
});

test("a failed parser teardown produces a repeatable uncertainty error", async () => {
  const session = new ParserSession();
  let destroyed = 0;
  const lib = {
    getDocument: () => ({ promise: Promise.resolve({}), destroy() {
      destroyed++;
      throw new Error("Synthetic cleanup failure");
    } }),
  };
  await session.load(lib, Uint8Array.of(0));
  await assert.rejects(session.close(), ParserCleanupError);
  await assert.rejects(session.close(), ParserCleanupError);
  assert.equal(destroyed, 1);
});

test("a course PDF retains markup and generated navigation and drops imported interactive actions", async () => {
  const require = createRequire(import.meta.url);
  const pdfLib = require("../vendor/pdf-lib.js");
  const { PDFDocument, PDFArray, PDFDict, PDFName, PDFString } = pdfLib;
  const name = PDFName.of;
  const source = await PDFDocument.create();
  const page = source.addPage();
  page.drawText("Ordinary synthetic material");
  const uri = source.context.obj({ S: "URI", URI: PDFString.of("https://example.invalid/") });
  const rectangle = [20, 20, 120, 40];
  const popup = source.context.register(source.context.obj({ Type: "Annot", Subtype: "Popup", Rect: rectangle }));
  const annotations = source.context.obj([
    source.context.register(source.context.obj({
      Type: "Annot", Subtype: "Text", Rect: rectangle, Contents: PDFString.of("Benign note"), Popup: popup,
    })),
    popup,
    source.context.register(source.context.obj({ Type: "Annot", Subtype: "Link", Rect: rectangle, A: uri })),
    source.context.register(source.context.obj({ Type: "Annot", Subtype: "Widget", Rect: rectangle })),
  ]);
  page.node.set(name("Annots"), annotations);
  page.node.set(name("AA"), source.context.obj({ O: uri }));
  const input = await source.save();
  globalThis.PDFLib = pdfLib;
  require("../pdf-core.js");
  let result;
  try {
    result = await globalThis.PegasoPdfCore.buildCoursePdf("Synthetic course", [{
      url: "https://example.invalid/course.pdf", chapter: "Synthetic chapter",
    }], undefined, undefined, { readPdf: async () => ({ bytes: input }) });
  } finally {
    delete globalThis.PDFLib;
    delete globalThis.PegasoPdfCore;
  }
  assert.equal(result.failures.length, 0);
  const book = await PDFDocument.load(result.bytes);
  assert.equal(book.getPageCount(), 2);
  assert.ok(book.catalog.get(name("Outlines")));
  const layers = page => Array.from(
    { length: page.node.lookup(name("Annots"), PDFArray).size() },
    (_, i) => page.node.lookup(name("Annots"), PDFArray).lookup(i, PDFDict),
  );
  const [index, material] = book.getPages();
  assert.ok(layers(index).some(annotation => annotation.has(name("Dest"))));
  const [note, link] = layers(material);
  assert.equal(layers(material).length, 2);
  assert.equal(note.lookup(name("Contents")).decodeText(), "Benign note");
  assert.equal(note.has(name("Popup")), false);
  assert.equal(link.has(name("A")), false);
  assert.equal(material.node.has(name("AA")), false);
});
