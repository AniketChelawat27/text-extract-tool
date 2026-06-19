from pathlib import Path

import fitz
from PIL import Image

from extract_text.image_extractor import ocr_image

SUPPORTED_PDF_EXTENSIONS = {".pdf"}


def is_pdf(path: Path) -> bool:
    return path.suffix.lower() in SUPPORTED_PDF_EXTENSIONS


def _page_to_image(page: fitz.Page, dpi: int = 200) -> Image.Image:
    pixmap = page.get_pixmap(dpi=dpi)
    mode = "RGB" if pixmap.n < 4 else "RGBA"
    return Image.frombytes(mode, (pixmap.width, pixmap.height), pixmap.samples)


def _page_has_meaningful_text(text: str, min_chars: int = 20) -> bool:
    cleaned = "".join(ch for ch in text if ch.isalnum() or ch.isspace())
    return len(cleaned.strip()) >= min_chars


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
            native_text = page.get_text("text").strip()

            if force_ocr or not _page_has_meaningful_text(native_text):
                page_text = ocr_image(_page_to_image(page))
                used_ocr = True
                extraction_method = "ocr"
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
