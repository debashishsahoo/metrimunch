from metrimunch_ingest.extract.pdf_lines import Word, group_into_lines, parse_numbers


def words(*texts: str) -> tuple[Word, ...]:
    return tuple(Word(text, float(i * 10), float(i * 10 + 8), 0.0) for i, text in enumerate(texts))


def test_detached_signs_join_their_numbers() -> None:
    assert parse_numbers(words("+", "15", "-", "0.5", "+0.3", "−", "27")) == [
        15.0,
        -0.5,
        0.3,
        -27.0,
    ]


def test_thousands_separators_are_accepted() -> None:
    assert parse_numbers(words("2,760", "659")) == [2760.0, 659.0]


def test_a_word_that_is_not_a_number_rejects_the_run() -> None:
    assert parse_numbers(words("12", "Cheese")) is None
    assert parse_numbers(words("+", "-", "3")) is None
    assert parse_numbers(words("12", "+")) is None


def test_words_on_the_same_baseline_form_one_line_in_reading_order() -> None:
    raw = [
        {"text": "Grilled", "x0": 50, "x1": 80, "top": 100.0},
        {"text": "455", "x0": 300, "x1": 320, "top": 101.5},
        {"text": "Mild", "x0": 20, "x1": 45, "top": 100.2},
        {"text": "Next", "x0": 20, "x1": 45, "top": 120.0},
    ]
    lines = group_into_lines(3, raw)
    assert [line.text for line in lines] == ["Mild Grilled 455", "Next"]
    assert lines[0].page == 3
