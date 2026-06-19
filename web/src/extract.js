import { createWorker, PSM } from "tesseract.js";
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
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.AUTO,
        preserve_interword_spaces: "1",
      });
      return worker;
    })();
  }
  return workerPromise;
}

function textQualityScore(text) {
  if (!text) return 0;
  const alnum = (text.match(/[a-zA-Z0-9]/g) || []).length;
  const lines = text.split("\n").filter((l) => l.trim()).length;
  return alnum + lines * 15;
}

function extractNativePageText(textContent) {
  if (!textContent?.items?.length) return "";

  const rows = new Map();

  for (const item of textContent.items) {
    const str = item.str?.trim();
    if (!str) continue;

    const x = item.transform[4];
    const y = item.transform[5];
    const lineHeight = Math.abs(item.height || item.transform[3] || 12);
    const yKey = Math.round(y / Math.max(lineHeight * 0.45, 3));

    if (!rows.has(yKey)) rows.set(yKey, []);
    rows.get(yKey).push({ x, str });
  }

  return [...rows.keys()]
    .sort((a, b) => b - a)
    .map((yKey) =>
      rows
        .get(yKey)
        .sort((a, b) => a.x - b.x)
        .map((i) => i.str)
        .join("\t")
    )
    .join("\n")
    .trim();
}

function getRenderScale(page, targetDpi = 300, maxDim = 4500) {
  const base = page.getViewport({ scale: 1 });
  let scale = targetDpi / 72;
  const longest = Math.max(base.width, base.height) * scale;
  if (longest > maxDim) {
    scale = maxDim / Math.max(base.width, base.height);
  }
  return Math.max(scale, 2.5);
}

function preprocessCanvas(canvas) {
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  const imageData = ctx.getImageData(0, 0, width, height);
  const d = imageData.data;

  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const boosted = Math.min(255, Math.max(0, (gray - 128) * 1.5 + 128));
    d[i] = d[i + 1] = d[i + 2] = boosted;
    d[i + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

async function ocrImageSource(source, onProgress) {
  const worker = await getWorker(onProgress);
  const { data } = await worker.recognize(source);
  return data.text.trim();
}

async function renderPageToCanvas(page) {
  const scale = getRenderScale(page);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  canvas.width = viewport.width;
  canvas.height = viewport.height;

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: context, viewport }).promise;
  return preprocessCanvas(canvas);
}

async function extractPageText(page, forceOcr, onProgress) {
  const nativeText = extractNativePageText(await page.getTextContent());
  const nativeScore = textQualityScore(nativeText);

  if (!forceOcr && nativeScore >= 120) {
    return { text: nativeText, method: "native" };
  }

  onProgress?.("Running high-res OCR…");
  const canvas = await renderPageToCanvas(page);
  const ocrText = await ocrImageSource(canvas, onProgress);
  const ocrScore = textQualityScore(ocrText);

  if (!forceOcr && nativeScore > ocrScore && nativeScore >= 40) {
    return { text: nativeText, method: "native" };
  }

  return { text: ocrText, method: "ocr" };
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
    const { text: pageText, method } = await extractPageText(
      page,
      forceOcr,
      (status) => onProgress?.(status, basePct + 2)
    );

    if (method === "ocr") usedOcr = true;

    pages.push({ page: i, text: pageText, extraction_method: method });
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
