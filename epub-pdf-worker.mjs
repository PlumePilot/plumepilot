import { installCollectionMethods } from "./epub-pdf-collections.mjs";

installCollectionMethods();
await import("./vendor/pdf.worker.mjs");
