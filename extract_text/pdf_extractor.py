from pathlib import Path

import fitz
from PIL import Image, ImageEnhance, ImageOps

from extract_text.image_extractor import ocr_image

SUPPORTED_PDF_EXTENSIONS = {".pdf"}


def is_pdf(path: Path) -> bool:
    return path.suffix.lower() in SUPPORTED_PDF_EXTENSIONS


def _page_to_image(page: fitz.Page, dpi: int = 300) -> Image.Image:
    pixmap = page.get_pixmap(dpi=dpi)
    mode = "RGB" if pixmap.n < 4 else "RGBA"
    img = Image.frombytes(mode, (pixmap.width, pixmap.height), pixmap.samples)
    if img.mode == "RGBA":
        background = Image.new("RGB", img.size, (255, 255, 255))
        background.paste(img, mask=img.split()[3])
        img = background
    return ImageEnhance.Contrast(ImageOps.grayscale(img).convert("RGB")).enhance(1.4)


def _text_quality_score(text: str) -> int:
    alnum = sum(ch.isalnum() for ch in text)
    lines = sum(1 for line in text.splitlines() if line.strip())
    return alnum + lines * 15


def _extract_native_text(page: fitz.Page) -> str:
    blocks = page.get_text("blocks")
    lines: list[str] = []
    for block in sorted(blocks, key=lambda b: (round(b[1], 1), round(b[0], 1))):
        if len(block) < 5 or not block[4].strip():
            continue
        lines.append(block[4].strip())
    return "\n".join(lines).strip()


def extract_from_pdf(path: Path, force_ocr: bool = False) -> dict:
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path}")

    if not is_pdf(path):
        raise ValueError(f"Unsupported PDF format: {path.suffix}")

    pages: list[dict] = []
    full_text_parts: list[str] = []
    used_ocr = False

    with fitz.open(path) as doc:
        for index, page in enumerate(doc, start=1):
            native_text = _extract_native_text(page)
            native_score = _text_quality_score(native_text)

            if force_ocr or native_score < 120:
                ocr_text = ocr_image(_page_to_image(page))
                ocr_score = _text_quality_score(ocr_text)

                if not force_ocr and native_score > ocr_score and native_score >= 40:
                    page_text = native_text
                    extraction_method = "native"
                else:
                    page_text = ocr_text
                    extraction_method = "ocr"
                    used_ocr = True
            else:
                page_text = native_text
                extraction_method = "native"

            pages.append(
                {
                    "page": index,
                    "text": page_text,
                    "extraction_method": extraction_method,
                }
            )
            if page_text:
                full_text_parts.append(page_text)

    return {
        "source": str(path.resolve()),
        "type": "pdf",
        "format": "pdf",
        "page_count": len(pages),
        "used_ocr": used_ocr,
        "text": "\n\n".join(full_text_parts),
        "pages": pages,
    }
