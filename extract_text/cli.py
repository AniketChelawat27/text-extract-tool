#!/usr/bin/env python3
"""CLI for extracting text from images and PDFs."""

import argparse
import json
import sys
from pathlib import Path

from extract_text.extractor import extract_text


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Extract text from images and PDF files, output as JSON.",
        prog="extract-text",
    )
    parser.add_argument(
        "input",
        type=Path,
        help="Path to an image (png, jpg, jpeg, webp, bmp, tiff, gif) or PDF file",
    )
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        help="Write JSON to this file instead of stdout",
    )
    parser.add_argument(
        "--force-ocr",
        action="store_true",
        help="Force OCR on PDF pages even when native text is available",
    )
    parser.add_argument(
        "--indent",
        type=int,
        default=2,
        help="JSON indentation (default: 2)",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        result = extract_text(args.input, force_ocr=args.force_ocr)
        payload = json.dumps(result, indent=args.indent, ensure_ascii=False)

        if args.output:
            args.output.write_text(payload + "\n", encoding="utf-8")
            print(f"Wrote JSON to {args.output}", file=sys.stderr)
        else:
            print(payload)

        return 0
    except (FileNotFoundError, ValueError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"Unexpected error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
