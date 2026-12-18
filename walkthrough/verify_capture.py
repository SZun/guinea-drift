import json
import unittest
from pathlib import Path


class Evidence(unittest.TestCase):
    def test_readouts(self):
        results = json.loads(Path("measurements.json").read_text())
        for key, value in {
            "mixed": "6.61 km",
            "mass": "0.20 kg",
            "connect": "841 / 1000",
            "members": "2.59 km",
            "restored": "6.61 km",
            "experiment20": "Pinned RMS",
        }.items():
            self.assertIn(value, results[key])
