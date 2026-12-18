"""Decode a bounded local raster and write a normalized PNG thumbnail."""
import sys
from PIL import Image, UnidentifiedImageError

try:
    with Image.open(sys.argv[1]) as image:
        if image.format != sys.argv[3] or image.width * image.height > 16_000_000:
            sys.exit(2)
        image.load()
        image.thumbnail((384, 384))
        thumbnail = image.convert("RGBA")
except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError):
    sys.exit(2)

# A storage write failure is retryable and must never mark the original ready.
thumbnail.save(sys.argv[2], "PNG")
