import { createWorker } from "tesseract.js";
import * as pdfjs from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { detectFileKind } from "./utils.js";

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;

let workerPromise = null;

async function getWorker(onProgress) {
  if (!workerPromise) {
    workerPromise = (async () => {
      const worker = await createWorker("eng", 1, {
        logger: (m) => {
          if (m.status === "recognizing text" && onProgress) {
            onProgress(Math.round((m.progress || 0) * 100));
          }
        },
      });
      return worker;
    })();
  }
  return workerPromise;
}

function hasMeaningfulText(text, minChars = 20) {
  const cleaned = text.replace(/[^\w\s]/g, "").trim();
  return cleaned.length >= minChars;
}

async function ocrImageSource(source, onProgress) {
  const worker = await getWorker(onProgress);
  const { data } = await worker.recognize(source);
  return data.text.trim();
}

async function renderPageToCanvas(page, scale = 2) {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvasContext: context, viewport }).promise;
  return canvas;
}

export async function extractFromImage(file, onProgress) {
  onProgress?.("Reading image…", 5);

  const url = URL.createObjectURL(file);
  try {
    onProgress?.("Running OCR…", 15);
    const text = await ocrImageSource(url, (pct) => {
      onProgress?.("Recognizing text…", 15 + Math.round(pct * 0.8));
    });

    return {
      source: file.name,
      type: "image",
      format: file.name.split(".").pop()?.toLowerCase() || "unknown",
      text,
      pages: [{ page: 1, text, extraction_method: "ocr" }],
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function extractFromPdf(file, forceOcr = false, onProgress) {
  onProgress?.("Loading PDF…", 5);

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: buffer }).promise;
  const pageCount = pdf.numPages;
  const pages = [];
  const fullTextParts = [];
  let usedOcr = false;

  for (let i = 1; i <= pageCount; i++) {
    const basePct = 10 + Math.round(((i - 1) / pageCount) * 85);
    onProgress?.(`Processing page ${i} of ${pageCount}…`, basePct);

    const page = await pdf.getPage(i);
    let pageText = "";
    let extractionMethod = "native";

    if (!forceOcr) {
      const content = await page.getTextContent();
      pageText = content.items.map((item) => item.str).join(" ").trim();
    }

    if (forceOcr || !hasMeaningfulText(pageText)) {
      onProgress?.(`OCR on page ${i}…`, basePct + 2);
      const canvas = await renderPageToCanvas(page);
      pageText = await ocrImageSource(canvas, () => {});
      extractionMethod = "ocr";
      usedOcr = true;
    }

    pages.push({ page: i, text: pageText, extraction_method: extractionMethod });
    if (pageText) fullTextParts.push(pageText);
  }

  onProgress?.("Done", 100);

  return {
    source: file.name,
    type: "pdf",
    format: "pdf",
    page_count: pageCount,
    used_ocr: usedOcr,
    text: fullTextParts.join("\n\n"),
    pages,
  };
}

export async function extractText(file, { forceOcr = false, onProgress } = {}) {
  const kind = detectFileKind(file);
  if (!kind) {
    throw new Error("Unsupported file. Use PNG, JPG, WEBP, GIF, or PDF.");
  }

  if (kind === "image") {
    return extractFromImage(file, onProgress);
  }
  return extractFromPdf(file, forceOcr, onProgress);
}
