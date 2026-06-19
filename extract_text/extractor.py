import json
from pathlib import Path

from extract_text.image_extractor import extract_from_image, is_image
from extract_text.pdf_extractor import extract_from_pdf, is_pdf


def extract_text(path: str | Path, force_ocr: bool = False) -> dict:
    file_path = Path(path)

    if is_image(file_path):
        return extract_from_image(file_path)
    if is_pdf(file_path):
        return extract_from_pdf(file_path, force_ocr=force_ocr)

    raise ValueError(
        f"Unsupported file type '{file_path.suffix}'. "
        "Supported: images (png, jpg, jpeg, webp, bmp, tiff, gif) and PDF."
    )


def extract_to_json(path: str | Path, force_ocr: bool = False, indent: int = 2) -> str:
    result = extract_text(path, force_ocr=force_ocr)
    return json.dumps(result, indent=indent, ensure_ascii=False)
