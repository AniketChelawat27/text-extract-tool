import { detectFileKind, formatFileSize } from "./utils.js";

let extractModule = null;

async function loadExtractor() {
  if (!extractModule) {
    extractModule = await import("./extract.js");
  }
  return extractModule;
}

export function initUI() {
  const dropzone = document.getElementById("dropzone");
  const dropzoneEmpty = document.getElementById("dropzone-empty");
  const fileInput = document.getElementById("file-input");
  const browseBtn = document.getElementById("browse-btn");
  const clearBtn = document.getElementById("clear-btn");
  const extractBtn = document.getElementById("extract-btn");
  const forceOcr = document.getElementById("force-ocr");
  const progress = document.getElementById("progress");
  const progressFill = document.getElementById("progress-fill");
  const progressStatus = document.getElementById("progress-status");
  const results = document.getElementById("results");
  const preview = document.getElementById("preview");
  const previewImg = document.getElementById("preview-img");
  const previewPdfIcon = document.getElementById("preview-pdf-icon");
  const previewName = document.getElementById("preview-name");
  const previewMeta = document.getElementById("preview-meta");
  const outputText = document.getElementById("output-text");
  const outputJson = document.getElementById("output-json");
  const pagesList = document.getElementById("pages-list");
  const resultsMeta = document.getElementById("results-meta");
  const statusLabel = document.getElementById("status-label");
  const copyBtn = document.getElementById("copy-btn");
  const downloadJsonBtn = document.getElementById("download-json-btn");
  const downloadTxtBtn = document.getElementById("download-txt-btn");
  const toast = document.getElementById("toast");

  let currentFile = null;
  let lastResult = null;
  let previewUrl = null;

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.add("hidden"), 2600);
  }

  function setStatus(text) {
    statusLabel.textContent = text;
  }

  function setProgress(status, pct) {
    progress.classList.remove("hidden");
    progressStatus.textContent = status;
    progressFill.style.width = `${Math.min(100, pct)}%`;
  }

  function hideProgress() {
    progress.classList.add("hidden");
    progressFill.style.width = "0%";
  }

  function clearPreview() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }
    currentFile = null;
    lastResult = null;
    preview.classList.add("hidden");
    dropzoneEmpty.classList.remove("hidden");
    previewImg.removeAttribute("src");
    previewName.textContent = "";
    previewName.removeAttribute("title");
    extractBtn.disabled = true;
    results.classList.add("hidden");
    fileInput.value = "";
    setStatus("Ready");
  }

  function showPreview(file) {
    const kind = detectFileKind(file);
    if (!kind) {
      showToast("Unsupported file type");
      return;
    }

    clearPreview();
    currentFile = file;
    previewName.textContent = file.name;
    previewName.title = file.name;
    previewMeta.textContent = `${kind.toUpperCase()} · ${formatFileSize(file.size)}`;

    if (kind === "image") {
      previewUrl = URL.createObjectURL(file);
      previewImg.src = previewUrl;
      previewImg.classList.remove("hidden");
      previewPdfIcon.classList.add("hidden");
    } else {
      previewImg.classList.add("hidden");
      previewPdfIcon.classList.remove("hidden");
    }

    dropzoneEmpty.classList.add("hidden");
    preview.classList.remove("hidden");
    extractBtn.disabled = false;
    setStatus("File loaded");

    loadExtractor();
  }

  function renderPages(pages) {
    pagesList.innerHTML = pages
      .map(
        (p) => `
        <article class="page-item">
          <header>
            <span>Page ${p.page}</span>
            <span class="method ${p.extraction_method}">${p.extraction_method}</span>
          </header>
          <pre>${esc(p.text || "—")}</pre>
        </article>`
      )
      .join("");
  }

  function renderResult(result) {
    lastResult = result;
    outputText.textContent = result.text || "(No text found)";
    outputJson.textContent = JSON.stringify(result, null, 2);
    renderPages(result.pages || []);

    const parts = [];
    if (result.type === "pdf") {
      parts.push(`${result.page_count} pg`);
      parts.push(result.used_ocr ? "OCR" : "Native");
    } else {
      parts.push("OCR");
    }
    parts.push(`${(result.text || "").length.toLocaleString()} chars`);
    resultsMeta.textContent = parts.join(" · ");

    results.classList.remove("hidden");
    setStatus("Complete");
  }

  async function runExtract() {
    if (!currentFile) return;

    extractBtn.disabled = true;
    results.classList.add("hidden");
    setStatus("Processing");
    setProgress("Loading OCR engine…", 3);

    try {
      const { extractText } = await loadExtractor();
      const result = await extractText(currentFile, {
        forceOcr: forceOcr.checked,
        onProgress: (status, pct) => setProgress(status, pct),
      });
      renderResult(result);
      showToast("Done — text extracted");
    } catch (err) {
      showToast(err.message || "Extraction failed");
      setStatus("Error");
    } finally {
      hideProgress();
      extractBtn.disabled = false;
    }
  }

  function download(name, content, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  browseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput.click();
  });
  fileInput.addEventListener("change", () => {
    const f = fileInput.files?.[0];
    if (f) showPreview(f);
  });
  clearBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    clearPreview();
  });
  extractBtn.addEventListener("click", runExtract);

  dropzone.addEventListener("click", () => {
    if (!currentFile) fileInput.click();
  });
  dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!currentFile) fileInput.click();
    }
  });

  ["dragenter", "dragover"].forEach((ev) => {
    dropzone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropzone.classList.add("is-drag");
    });
  });
  ["dragleave", "drop"].forEach((ev) => {
    dropzone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropzone.classList.remove("is-drag");
    });
  });
  dropzone.addEventListener("drop", (e) => {
    const f = e.dataTransfer?.files?.[0];
    if (f) showPreview(f);
  });

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const name = tab.dataset.tab;
      document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t === tab));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      document.getElementById(`panel-${name}`).classList.add("active");
    });
  });

  copyBtn.addEventListener("click", async () => {
    if (!lastResult?.text) return;
    await navigator.clipboard.writeText(lastResult.text);
    showToast("Copied");
  });
  downloadJsonBtn.addEventListener("click", () => {
    if (!lastResult || !currentFile) return;
    download(`${currentFile.name.replace(/\.[^.]+$/, "")}.json`, JSON.stringify(lastResult, null, 2), "application/json");
  });
  downloadTxtBtn.addEventListener("click", () => {
    if (!lastResult || !currentFile) return;
    download(`${currentFile.name.replace(/\.[^.]+$/, "")}.txt`, lastResult.text || "", "text/plain");
  });
}

function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
