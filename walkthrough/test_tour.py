import unittest

from story import chapters


class Tour(unittest.TestCase):
    def test_coverage(self):
        keys = {c[0] for c in chapters}
        self.assertFalse(
            {
                "map",
                "layers",
                "research",
                "checks",
                "compare",
                "debris",
                "larvae",
                "ensemble",
                "exchange",
                "lessons",
                "tide",
                "question",
                "depth",
                "buoy",
                "paths",
                "python",
                "roms",
            }
            - keys
        )
        self.assertEqual(len(keys), len(chapters))
        self.assertTrue(any("buoy" in line for *_, lines in chapters for line in lines))

    def test_map_explains_coastal_estimates(self):
        _, _, description, narration = chapters[0]
        self.assertIn("display only", description)
        self.assertIn("coastal", " ".join(narration))
        self.assertIn("estimates", " ".join(narration))

    def test_browser_tools(self):
        for key in ("python", "roms"):
            _, _, description, narration = next(c for c in chapters if c[0] == key)
            self.assertIn("browser", description.lower())
            self.assertNotIn("notebook", " ".join(narration))
        self.assertIn("Run Python", chapters[-1][2])

    def test_speech(self):
        from pronunciation import spoken

        self.assertEqual(spoken("ðə bˈɔɪ hæd"), "ðə bˈuːi hæd")
        self.assertEqual(spoken("ðə bˈɔɪ."), "ðə bˈuːi.")
        self.assertEqual(spoken("kˈɑːvɛɹˌiəns"), "kˌoʊvˈɛɹiəns")
        self.assertEqual(spoken("dɹˈɪft"), "dɹˈɪft")
