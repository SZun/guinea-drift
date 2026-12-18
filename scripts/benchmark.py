"""Measure warm in-process model and active-statistics cost independently of HTTP."""

from time import perf_counter

from drift.api import CACHE, load
from drift.config import Run
from drift.model import simulate
from drift.stats import summarize


def main():
    ds = load(CACHE)
    print(ds.attrs["sha256"])
    for count in (100, 1000, 5000, 10000, 2000):
        for hours in (6, 24):
            c = Run(
                lon=-0.2,
                lat=5.16,
                start="2022-05-08T09:00Z",
                hours=hours,
                count=count,
                spread_m=450,
                kh_m2_s=16,
                seed=212,
            )
            start = perf_counter()
            result = simulate(c, ds)
            stats = summarize(result)[-1]
            print(count, hours, round(perf_counter() - start, 3), stats, flush=True)


if __name__ == "__main__":
    main()
