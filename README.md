# Text Extract Tool

Extract text from **images** and **PDFs** and get structured **JSON** output.

- **Images** → OCR via Tesseract (png, jpg, jpeg, webp, bmp, tiff, gif)
- **PDFs** → native text extraction when available; OCR fallback for scanned documents

## Prerequisites

Install [Tesseract OCR](https://github.com/tesseract-ocr/tesseract):

```bash
# macOS
brew install tesseract

# Ubuntu/Debian
sudo apt-get install tesseract-ocr

# Windows (via Chocolatey)
choco install tesseract
```

## Install

```bash
git clone https://github.com/AniketChelawat27/text-extract-tool.git
cd text-extract-tool
python3 -m venv .venv
source .venv/bin/activate
pip install -e .
```

Or install dependencies only:

```bash
pip install -r requirements.txt
```

> **Note:** Tesseract must be installed and available on your `PATH`.

## Usage

### CLI

```bash
# Print JSON to stdout
extract-text document.pdf

# Save JSON to a file
extract-text photo.png -o result.json

# Force OCR on every PDF page (useful for mixed or low-quality PDFs)
extract-text scan.pdf --force-ocr
```

### Python API

```python
from extract_text import extract_text, extract_to_json

# Returns a dict
result = extract_text("invoice.pdf")
print(result["text"])

# Returns a JSON string
json_output = extract_to_json("receipt.jpg")
print(json_output)
```

## JSON output format

### Image

```json
{
  "source": "/path/to/photo.png",
  "type": "image",
  "format": "png",
  "text": "Full extracted text...",
  "pages": [
    { "page": 1, "text": "Full extracted text..." }
  ]
}
```

### PDF

```json
{
  "source": "/path/to/document.pdf",
  "type": "pdf",
  "format": "pdf",
  "page_count": 3,
  "used_ocr": false,
  "text": "Combined text from all pages...",
  "pages": [
    {
      "page": 1,
      "text": "Page 1 text...",
      "extraction_method": "native"
    },
    {
      "page": 2,
      "text": "Page 2 text...",
      "extraction_method": "ocr"
    }
  ]
}
```

## Supported formats

| Type   | Extensions                                      |
|--------|-------------------------------------------------|
| Image  | `.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp`, `.tiff`, `.tif`, `.gif` |
| PDF    | `.pdf`                                          |

## License

MIT
