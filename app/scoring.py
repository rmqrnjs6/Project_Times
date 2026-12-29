"""Arithmetic reference only; supplied judgments are not fact-checked."""
from dataclasses import dataclass
from decimal import Decimal as D, Context, localcontext, ROUND_HALF_EVEN, ROUND_HALF_UP
from functools import wraps
from fractions import Fraction
from types import MappingProxyType

AXES = ('F', 'S', 'I', 'T', 'C', 'R', 'E')
PAPER_WEIGHTS = MappingProxyType(dict(zip(AXES, map(D, ('0.25', '0.20', '0.10', '0.10', '0.10', '0.10', '0.15')))))
POLICY_VERSION = 'reference-v2'

def reference_precision(function):
    @wraps(function)
    def wrapped(*args, **kwargs):
        with localcontext(Context(prec=28, rounding=ROUND_HALF_EVEN)):
            return function(*args, **kwargs)
    return wrapped

def _as_decimal(value: Fraction) -> D:
    """Round an exact rational only at the public Decimal boundary."""
    return D(value.numerator) / D(value.denominator)

def unit(value):
    if not isinstance(value, D) or not value.is_finite() or not D(0) <= value <= D(1):
        raise ValueError('score must be a finite Decimal in [0, 1]')
    return value

@dataclass(frozen=True)
class Bounds:
    lower: D
    upper: D
    def __post_init__(self):
        if unit(self.lower) > unit(self.upper):
            raise ValueError('lower exceeds upper')

@reference_precision
def fraction_bounds(positive, negative, unknown):
    counts = (positive, negative, unknown)
    if any(type(n) is not int or n < 0 for n in counts):
        raise ValueError('counts must be nonnegative integers')
    total = sum(counts)
    return Bounds(D(positive) / total, D(positive + unknown) / total) if total else None

@reference_precision
def score_bounds(scores, weights=PAPER_WEIGHTS, stage='provisional'):
    if set(scores) != set(AXES) or set(weights) != set(AXES):
        raise ValueError('exactly seven axes are required')
    if stage not in ('provisional', 'reviewed'):
        raise ValueError('invalid stage')
    exact_weights = {axis: Fraction(unit(weights[axis])) for axis in AXES}
    if sum(exact_weights.values()) != 1:
        raise ValueError('weights must sum to one')
    if any(v is not None and not isinstance(v, Bounds) for v in scores.values()):
        raise ValueError('invalid bounds')
    axes = AXES[:-1] if stage == 'provisional' else AXES
    denominator = sum(exact_weights[a] for a in axes)
    if not denominator:
        raise ValueError('active weights must be positive')
    if any(scores[a] is None for a in axes):
        return None
    lower = upper = Fraction(0)
    for axis in axes:
        lo, hi = Fraction(scores[axis].lower), Fraction(scores[axis].upper)
        if axis == 'R':
            lo, hi = 1 - hi, 1 - lo
        lower += lo * exact_weights[axis]
        upper += hi * exact_weights[axis]
    return Bounds(_as_decimal(lower / denominator), _as_decimal(upper / denominator))

@reference_precision
def paired_change(before, after):
    if not before or len(before) != len(after):
        raise ValueError('nonempty paired lists of equal length are required')
    pre = sum(Fraction(unit(v)) for v in before) / len(before)
    post = sum(Fraction(unit(v)) for v in after) / len(after)
    delta = post - pre
    return {'points': _as_decimal(delta * 100),
            'relative_percent': _as_decimal(delta / pre * 100) if pre else None}

@reference_precision
def display(value, places=1):
    if not isinstance(value, D) or not value.is_finite() or type(places) is not int or not 0 <= places <= 6:
        raise ValueError('invalid display input')
    return str(value.quantize(D(1).scaleb(-places), rounding=ROUND_HALF_UP))

@reference_precision
def serialize_bounds(bounds):
    if bounds is None:
        return None
    return {'lower': str(bounds.lower), 'upper': str(bounds.upper),
            'lower_percent': display(bounds.lower * 100),
            'upper_percent': display(bounds.upper * 100)}
