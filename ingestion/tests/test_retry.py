"""Retrying network calls, without real waiting."""

from __future__ import annotations

import pytest

from metrimunch_ingest.retry import AccessRefusedError, TemporaryError, with_retries


class Flaky:
    def __init__(self, failures: list[Exception]) -> None:
        self.failures = failures
        self.calls = 0

    def __call__(self) -> str:
        self.calls += 1
        if self.failures:
            raise self.failures.pop(0)
        return "ok"


def test_retries_temporary_errors_with_growing_waits() -> None:
    waits: list[float] = []
    call = Flaky([TemporaryError("timeout"), TemporaryError("502")])
    result = with_retries(call, attempts=3, base_delay_s=2, sleep=waits.append, jitter=lambda: 0)
    assert result == "ok"
    assert call.calls == 3
    assert waits == [2, 4]


def test_adds_jitter_so_runs_do_not_retry_in_lockstep() -> None:
    waits: list[float] = []
    with_retries(
        Flaky([TemporaryError("timeout")]), base_delay_s=2, sleep=waits.append, jitter=lambda: 0.5
    )
    assert waits == [3]


def test_gives_up_after_the_last_attempt() -> None:
    call = Flaky([TemporaryError("1"), TemporaryError("2"), TemporaryError("3")])
    with pytest.raises(TemporaryError, match="3"):
        with_retries(call, attempts=3, sleep=lambda _: None)


def test_never_retries_a_refusal() -> None:
    call = Flaky([AccessRefusedError("403 Forbidden")])
    with pytest.raises(AccessRefusedError):
        with_retries(call, attempts=5, sleep=lambda _: None)
    assert call.calls == 1
