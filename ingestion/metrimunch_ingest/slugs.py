import re
import unicodedata


def slugify(text: str) -> str:
    """ "Sautéed Vegetables & Guac" -> "sauteed-vegetables-and-guac"."""
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    ascii_text = ascii_text.replace("&", " and ").replace("$", " dollar ").replace("'", "")
    return re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")
