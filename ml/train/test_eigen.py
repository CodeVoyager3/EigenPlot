"""Checks for the text Eigen reads and writes, and for his training data. Run: python ml/train/test_eigen.py"""

import unittest

import generate_dataset as data
from eigen_text import from_model, tidy, to_model


class Text(unittest.TestCase):
    def test_powers_survive(self):
        self.assertEqual(to_model("Plot  y = 2^x + x²"), "eigen: plot y = 2**x + x**2")
        self.assertEqual(from_model("y = 2**x ; x**2 + y**2 = 9"), ["y = 2^x", "x^2 + y^2 = 9"])
        self.assertEqual(from_model("none"), [])

    def test_numbers_are_worked_out(self):
        for raw, want in {
            "y = 2**3 + 3*2**2*(x - 2)": "y = 8 + 12*(x - 2)",
            "(x - -3)**2 + (y - 0)**2 = (8/2)**2": "(x + 3)^2 + y^2 = 16",
            "y = (-1 - 3)/(4 - 0)*(x - 0) + 3": "y = -x + 3",
            "y = 50*(1 + 10/100)**x": "y = 50*1.1^x",
            "y = 1/3*x": "y = 1/3*x",
            "y = -x**2": "y = -x^2",
            "y = 2**-x": "y = 2^(-x)",
            "vec(y, -1*sin(x) - 0.2*y)": "vec(y, -sin(x) - 0.2*y)",
            "dy/dx = -0.5*(y - 20)": "dy/dx = -0.5*(y - 20)",
        }.items():
            self.assertEqual(tidy(raw), want)

    def test_nothing_is_run_as_code(self):
        for bad in ("y = __import__('os').getcwd()", "y = [i for i in x]", "y = x.real", "y = 9**9**9**9", "y = 1/0", "y = ((((("):
            self.assertIsInstance(tidy(bad), str)
        self.assertEqual(tidy("y = (lambda: 1)()"), "y = (lambda: 1)()")


class Dataset(unittest.TestCase):
    def test_same_seed_same_data_and_no_repeats(self):
        rows = list(data.rows(1500, 7))
        self.assertEqual(rows, list(data.rows(1500, 7)))
        self.assertEqual(len({r["input"] for r in rows}), 1500)

    def test_the_exam_is_kept_out(self):
        exam = data.exam_sentences()
        for question in ("please draw a circle with area 9 pi", "the integral of cos(x)", "graph the inverse of e^x"):
            self.assertTrue(data.too_close(data.key_words(question), exam), question)
        self.assertFalse(data.too_close(data.key_words("circle with area 20 pi around (3, 1)"), exam))


if __name__ == "__main__":
    unittest.main()
