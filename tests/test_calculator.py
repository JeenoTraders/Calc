import unittest
from calculator import evaluate


class CalculatorTests(unittest.TestCase):
    def test_basic_operations(self):
        self.assertEqual(evaluate('1+2*3'), 7)
        self.assertEqual(evaluate('(1+2)*3'), 9)
        self.assertEqual(evaluate('2**3'), 8)
        self.assertAlmostEqual(evaluate('10/4'), 2.5)

    def test_unary(self):
        self.assertEqual(evaluate('-5+3'), -2)

    def test_functions_and_consts(self):
        self.assertAlmostEqual(evaluate('sqrt(16)'), 4)
        self.assertAlmostEqual(evaluate('sin(0)'), 0)
        self.assertAlmostEqual(evaluate('pi'), 3.141592653589793)

    def test_invalid(self):
        with self.assertRaises(ValueError):
            evaluate("__import__('os').system('ls')")


if __name__ == '__main__':
    unittest.main()
