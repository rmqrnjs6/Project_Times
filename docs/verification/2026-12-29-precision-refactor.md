# Precision refactor verification — 2026-12-29

Base commit: `6d3979346dd14d12fd08118888a25fe9211c785f`.

## Reproduced defects and changes

- A custom Decimal weight vector with an exact sum slightly above 1 was accepted when the sum rounded to 1 under the 28-digit context. Weight validation now uses exact rational arithmetic.
- A nonzero change between two very close Decimal scores was rounded away when each mean was calculated before subtraction. Aggregation and paired differences now round at the final Decimal boundary. The API records `reference-v2`.
- Sparse JavaScript arrays silently skipped validation and accumulation, returning a numeric score for missing axes. Both browser and CommonJS scorers now check each of six own indices and require canonical thousandths. They record `q6-v2`; a regression test compares the two implementations.
- Existing weights, risk inversion, expert exclusion, and unknown/missing semantics remain unchanged. This arithmetic is not a factuality estimator.

## Local verification

Python 3.12.16 and Node 24.24.0; no paid provider requests. Baseline Node tests 11/11; revised 13/13, including comparison of 1,001 synthetic vectors between browser and CommonJS scorers. Worker build passed.

Four new standard-library Python unittest methods passed, including all 3^7 = 2,187 synthetic score vectors checked against a Fraction oracle. Five existing HTTP test functions passed before and after via direct invocation of test_api.py with FastAPI TestClient. Pytest was unavailable, so the original pytest suite was not run via its normal runner. Docker, Spring/PostgreSQL integration, and live AI accuracy were not tested.

```sh
python -m unittest discover -s tests -p 'test_precision_regression.py' -v
cd modules/evaluation-workbench
npm test
npm run build
```

These are local arithmetic, input validation, and mocked adapter tests, not independent evidence of real-world answer accuracy.
