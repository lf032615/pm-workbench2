# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
import pytest

# Module imports
from plane.utils.plan_expression import (
    PlanExpressionError,
    Predecessor,
    ensure_no_self_reference,
    format_expression,
    parse_expression,
)


@pytest.mark.unit
class TestParsePredecessorExpression:
    def test_single_fs_with_lag(self):
        assert parse_expression("3FS+2D") == [Predecessor(3, "FS", 2)]

    def test_negative_lag(self):
        assert parse_expression("12SS-1D") == [Predecessor(12, "SS", -1)]

    def test_bare_type_has_zero_lag(self):
        assert parse_expression("5FF") == [Predecessor(5, "FF", 0)]

    def test_bare_number_means_fs(self):
        assert parse_expression("7") == [Predecessor(7, "FS", 0)]

    def test_multiple_clauses(self):
        parsed = parse_expression("3FS+2D, 5SS")
        assert parsed == [Predecessor(3, "FS", 2), Predecessor(5, "SS", 0)]

    def test_case_and_spaces_are_tolerated(self):
        assert parse_expression("  3fs + 2d  ") == [Predecessor(3, "FS", 2)]

    def test_chinese_separator(self):
        assert parse_expression("3FS，5SF+1D") == [Predecessor(3, "FS", 0), Predecessor(5, "SF", 1)]

    def test_empty_expression_clears_predecessors(self):
        assert parse_expression("") == []
        assert parse_expression("   ") == []
        assert parse_expression(None) == []

    def test_duplicate_clause_keeps_last(self):
        assert parse_expression("3FS+2D,3SS") == [Predecessor(3, "SS", 0)]

    @pytest.mark.parametrize("expression", ["3XX", "3FS+", "FS+2D", "3FS+2H", "3.5FS"])
    def test_invalid_expressions_are_rejected(self, expression):
        with pytest.raises(PlanExpressionError):
            parse_expression(expression)

    def test_zero_or_negative_id_is_rejected(self):
        with pytest.raises(PlanExpressionError):
            parse_expression("0FS")

    def test_unknown_work_item_id_is_rejected(self):
        with pytest.raises(PlanExpressionError):
            parse_expression("9FS", allowed_sequence_ids={3, 5})


@pytest.mark.unit
class TestFormatAndGuards:
    def test_format_round_trip(self):
        parsed = parse_expression("3FS+2D,5SS-1D")
        assert format_expression(parsed) == "3FS+2D,5SS-1D"

    def test_format_drops_zero_lag(self):
        assert format_expression([Predecessor(3, "FS", 0)]) == "3FS"

    def test_self_reference_is_rejected(self):
        with pytest.raises(PlanExpressionError):
            ensure_no_self_reference([Predecessor(3, "FS", 0)], 3)

    def test_self_reference_guard_allows_others(self):
        assert ensure_no_self_reference([Predecessor(4, "FS", 0)], 3)
