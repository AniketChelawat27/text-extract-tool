from pathlib import Path

import pytesseract
from PIL import Image

SUPPORTED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff", ".tif", ".gif"}


def is_image(path: Path) -> bool:
    return path.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS


def ocr_image(image: Image.Image) -> str:
    return pytesseract.image_to_string(image).strip()


def extract_from_image(path: Path) -> dict:
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path}")

    if not is_image(path):
        raise ValueError(f"Unsupported image format: {path.suffix}")

    with Image.open(path) as img:
        text = ocr_image(img.convert("RGB"))

    return {
        "source": str(path.resolve()),
        "type": "image",
        "format": path.suffix.lower().lstrip("."),
        "text": text,
        "pages": [{"page": 1, "text": text}],
    }
