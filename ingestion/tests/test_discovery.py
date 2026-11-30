from datetime import date
from pathlib import Path

import pytest

from metrimunch_ingest.discovery import NoUsableDocumentError, select_latest


class FakeReader:
    def __init__(self, dates: dict[str, date | None]) -> None:
        self.dates = dates

    def effective_date(self, pdf_path: Path) -> date | None:
        return self.dates[pdf_path.name]


def files(tmp_path: Path, contents: dict[str, bytes]) -> list[Path]:
    paths = []
    for name, data in contents.items():
        path = tmp_path / name
        path.write_bytes(data)
        paths.append(path)
    return paths


def test_the_newest_stated_date_wins_regardless_of_file_name(tmp_path: Path) -> None:
    # The file named "latest" is actually older, and the US guide has no Australian date.
    paths = files(tmp_path, {"latest.pdf": b"a", "261029.pdf": b"b", "us-guide.pdf": b"c"})
    reader = FakeReader(
        {"latest.pdf": date(2026, 1, 28), "261029.pdf": date(2026, 10, 29), "us-guide.pdf": None}
    )
    selection = select_latest(reader, paths)
    assert selection.chosen.path.name == "261029.pdf"
    assert selection.warnings == ["us-guide.pdf: no effective date found; ignored."]


def test_two_different_files_with_the_same_date_are_flagged(tmp_path: Path) -> None:
    paths = files(tmp_path, {"one.pdf": b"a", "two.pdf": b"b"})
    reader = FakeReader({"one.pdf": date(2026, 11, 3), "two.pdf": date(2026, 11, 3)})
    assert "same date" in select_latest(reader, paths).warnings[0]


def test_no_usable_document_is_an_error(tmp_path: Path) -> None:
    paths = files(tmp_path, {"menu.pdf": b"a"})
    with pytest.raises(NoUsableDocumentError):
        select_latest(FakeReader({"menu.pdf": None}), paths)
