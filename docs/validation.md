# Verification record · 18 December 2026

This is numerical verification and a historical demonstration. No observed drifter trajectory was used to estimate predictive skill.

## Controlled experiments

Tests run with Python 3.12, OpenDrift 1.14.13 and the project lock on Apple Silicon. The uniform and diffusion checks use one hour at 4°N, with 300-second steps. The diffusion test uses 5,000 independent particles, seed 14, zero initial spread and K = 20 m²/s.

| Check | Expected or limit | Measured |
|---|---|---|
| Still water | No displacement | 0 m |
| Uniform east at 1 m/s | 3,600 m, coordinate tolerance 0.000001° plus NumPy relative tolerance | 3,599.99999977 m from start |
| East variance | 144,000 m² ±10.01% | 140,827 m² |
| North variance | 144,000 m² ±10.01% | 140,901 m² |
| Mean squared displacement | 288,000 m² ±7.08% | 281,796 m² |
| Solid rotation, radius 500 m | Decreasing error, under 1 m at 150 s | 30.528 m at 600 s, 1.957 m at 300 s, 0.119 m at 150 s |
| Idealized cosine velocity, quarter cycle | Integral error below 0.05 m | 0.000234 m |
| Constant vertical mixing at 5 m | Variance 0.72 ±0.12 m² after 1 h | Within tolerance for 2,000 particles |

Diffusion limits approximate five standard errors using Gaussian coordinate increments and the two-dimensional chi-square radial law. Conversion to metres in this test uses a local length per degree. A single seed checks implementation consistency. It does not characterize all Monte Carlo variability.

The original framework rotation test missed the target by 72.52 m at 150 s. Inspection showed a half-distance evaluation at the fourth stage. The local stage calculation uses full distance and meets the unchanged threshold. The tests also check exact wet nodes next to a mask, unsupported samples, zero and nonzero initial spread, terminal states, reference stability, a barrier between wet endpoints, data decoding, concurrent replay, empty clouds and out-of-window requests. Reproduce via `uv run pytest -qs`.

## Historical performance on the original smaller grid

One local timing per case in seconds. Includes model and hourly statistics after imports and cache loading. Excludes HTTP encoding, browser drawing and server startup. Rerun with `uv run python -m scripts.benchmark`. Load and thermal conditions will vary.

| Markers | 6 h | 24 h |
|---:|---:|---:|
| 100 | 0.216 | 0.382 |
| 1,000 | 0.450 | 1.506 |
| 2,000 | 0.710 | 2.717 |
| 5,000 | 1.639 | 6.331 |
| 10,000 | 3.220 | 12.589 |

The default 2,000-marker surface experiment ended at 5.25298°N, 0.16296°E with RMS radius 2,520.93 m. All remained active. The seed was 212, horizontal K was 16 m²/s and initial per-axis spread was 450 m. For the current regional field, use the [laboratory checks](labs-validation.md) and [browser verification](browser.md).

## Offline and limits

The cold Python check denied outbound socket connections, DNS lookups and datagram sends in the Python process. Chrome ran against a fresh loopback server with external browser requests blocked. Playback, map selection, zoom, presentation and mixed-depth runs completed. Screens were inspected at 1280×720 and 2560×1440. This is a software isolation check. Physical network disconnection and Windows were not tested.

The cache is a 24-hour slice with only three depth levels. A 48-hour download timed out. Deep releases with mixing may lose many markers below 30 m. The active mean can therefore be affected by survivor selection. These results do not establish accuracy for emergencies, coastal accumulation, larvae or forecasts. No calibrated containment regions are supplied.

## Original release checks

The original checkout passed 31 Python tests, 16 Vitest tests and one Chrome end-to-end test. Ruff checks and formatting, ESLint, TypeScript and the Vite production build passed. A test-only Starlette warning flags eventual migration of TestClient from httpx to httpx2. The installed browser automation Chromium reported a newer security update available. Keep testing local. The browser acceptance run used installed Google Chrome.

Replaying the downloaded DAP responses reproduced the cache byte for byte. A fresh remote preparation depends on the HYCOM server. The interview cache has SHA-256 `00f023cf897c83dc61a77c286c0c3712eedb6dd0de70c0545ce01c56745e752e`.
