"""Tests for low-level validation helpers used by persistence and routes."""

from __future__ import annotations

import unittest

from backend.utils.validation import sanitize_search_query, sanitize_thread_id


class ValidationTests(unittest.TestCase):
    """Verify request and persistence validation behavior."""

    def test_sanitize_thread_id_accepts_safe_values(self) -> None:
        """UUID-like identifiers should remain valid after normalization."""

        self.assertEqual(
            sanitize_thread_id("550e8400-e29b-41d4-a716-446655440000"),
            "550e8400-e29b-41d4-a716-446655440000",
        )

    def test_sanitize_thread_id_rejects_path_traversal(self) -> None:
        """Unsafe file-system traversal tokens must be rejected."""

        with self.assertRaises(ValueError):
            sanitize_thread_id("../secrets")

    def test_sanitize_search_query_collapses_whitespace(self) -> None:
        """Search queries should be normalized before cache-key creation."""

        self.assertEqual(sanitize_search_query("  gemma   3   27b  "), "gemma 3 27b")


if __name__ == "__main__":
    unittest.main()
