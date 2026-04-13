from __future__ import annotations

from time import perf_counter


PRICING = {
    "gpt-4o": (2.50, 10.0),
    "gemini-2.5-flash": (0.15, 0.60),
}


def estimate_tokens(text: str) -> int:
    """Estimate token usage with a lightweight character-based heuristic."""

    return max(1, len(text) // 4)


def estimate_cost(model: str, prompt_tokens: int, completion_tokens: int) -> float:
    """Estimate request cost using coarse per-million token pricing."""

    input_price, output_price = PRICING.get(model, (0.0, 0.0))
    return round(
        (prompt_tokens / 1_000_000) * input_price
        + (completion_tokens / 1_000_000) * output_price,
        6,
    )


class Timer:
    """Simple monotonic timer used for latency metrics."""

    def __init__(self) -> None:
        self.started = perf_counter()

    def elapsed_ms(self) -> int:
        """Return elapsed wall time in milliseconds."""

        return int((perf_counter() - self.started) * 1000)
