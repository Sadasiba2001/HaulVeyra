import math
import time
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar

current_deadline: ContextVar[float] = ContextVar('current_deadline', default=math.inf)


@contextmanager
def execution_budget(seconds: float) -> Iterator[None]:
    token = current_deadline.set(min(current_deadline.get(), time.monotonic() + seconds))
    try:
        yield
    finally:
        current_deadline.reset(token)


def get_remaining_seconds() -> float:
    return max(0.0, current_deadline.get() - time.monotonic())
