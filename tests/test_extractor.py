from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from extract_text.extractor import extract_text


def _make_test_image(path: Path, text: str) -> None:
    img = Image.new("RGB", (400, 120), color="white")
    draw = ImageDraw.Draw(img)
    draw.text((20, 40), text, fill="black")
    img.save(path)


def test_extract_from_image(tmp_path: Path):
    image_path = tmp_path / "sample.png"
    _make_test_image(image_path, "Hello OCR")

    result = extract_text(image_path)

    assert result["type"] == "image"
    assert result["format"] == "png"
    assert "text" in result
    assert len(result["pages"]) == 1


def test_unsupported_file_raises(tmp_path: Path):
    bad_file = tmp_path / "notes.txt"
    bad_file.write_text("not supported")

    try:
        extract_text(bad_file)
        raised = False
    except ValueError:
        raised = True

    assert raised
