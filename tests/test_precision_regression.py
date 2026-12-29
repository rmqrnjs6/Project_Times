"""Exact arithmetic regression suite; no API, package install or model calls."""
import unittest
from decimal import Decimal as D, localcontext
from fractions import Fraction
from itertools import product

from app.scoring import AXES, Bounds, PAPER_WEIGHTS, fraction_bounds, paired_change, score_bounds


class PrecisionRegressionTests(unittest.TestCase):
    def test_actual_weight_sum_not_rounded_to_one(self):
        weights = dict(PAPER_WEIGHTS)
        weights['F'] = D('0.25000000000000000000000000001')
        with self.assertRaises(ValueError):
            score_bounds(dict.fromkeys(AXES, Bounds(D(0), D(0))), weights)

    def test_tiny_nonzero_change_survives_cancellation(self):
        before = D('0.99999999999999999999999999991')
        after = D('0.99999999999999999999999999992')
        self.assertEqual(paired_change([before], [after])['points'], D('1e-27'))
        self.assertGreater(paired_change([before], [after])['relative_percent'], 0)

    def test_context_isolation_and_exact_oracle(self):
        values = (D('0'), D('0.1234567890123456789012345678'), D('1'))
        with localcontext() as ctx:
            ctx.prec = 28
            for xs in product(values, repeat=7):
                scores = {axis: Bounds(v, v) for axis, v in zip(AXES, xs)}
                expected = sum(Fraction(PAPER_WEIGHTS[a]) * (1 - Fraction(v) if a == 'R' else Fraction(v))
                               for a, v in zip(AXES, xs))
                expected_decimal = D(expected.numerator) / D(expected.denominator)
                self.assertEqual(score_bounds(scores, stage='reviewed'), Bounds(expected_decimal, expected_decimal))

    def test_unknown_expert_risk_and_zero_baseline(self):
        self.assertEqual(fraction_bounds(6, 2, 2), Bounds(D('.6'), D('.8')))
        scores = dict.fromkeys(AXES, Bounds(D(1), D(1)))
        scores['R'] = Bounds(D('.2'), D('.7'))
        self.assertEqual(score_bounds(scores, stage='reviewed'), Bounds(D('.93'), D('.98')))
        scores['E'] = None
        self.assertIsNone(score_bounds(scores, stage='reviewed'))
        self.assertIsNotNone(score_bounds(scores))
        self.assertIsNone(paired_change([D(0)], [D(1)])['relative_percent'])


if __name__ == '__main__':
    unittest.main()
