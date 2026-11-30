"""Retrying flaky network calls politely.

Only for sources whose terms allow automated access. A refusal is never
retried: if a site answers 403, 429 or with a CAPTCHA, it has said no, and
the run stops and records that instead of trying again.
"""

from __future__ import annotations

import random
import time
from collections.abc import Callable


class AccessRefusedError(Exception):
    """The source refused us (403, 429, a CAPTCHA or a login wall). Never retried."""


class TemporaryError(Exception):
    """A failure worth trying again: a timeout, a dropped connection, a 5xx."""


def with_retries[T](
    call: Callable[[], T],
    *,
    attempts: int = 3,
    base_delay_s: float = 2.0,
    sleep: Callable[[float], None] = time.sleep,
    jitter: Callable[[], float] = random.random,
) -> T:
    """Calls `call`, retrying temporary errors with exponential backoff and jitter.

    Waits base, 2×base, 4×base… plus up to one base of random jitter, so
    several runs don't retry in lockstep. `sleep` and `jitter` are
    injectable so tests don't wait.
    """
    if attempts < 1:
        raise ValueError("attempts must be at least 1")
    for attempt in range(1, attempts + 1):
        try:
            return call()
        except AccessRefusedError:
            raise
        except TemporaryError:
            if attempt == attempts:
                raise
            sleep(base_delay_s * 2 ** (attempt - 1) + base_delay_s * jitter())
    raise AssertionError("unreachable")
