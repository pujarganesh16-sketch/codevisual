import asyncio
import json
import math
import unittest


class AdvancedPythonCompatibilityTests(unittest.TestCase):

    def test_classes_inheritance_and_polymorphism(self):
        class Animal:
            def speak(self):
                return "sound"

        class Dog(Animal):
            def speak(self):
                return "bark"

        self.assertEqual(Dog().speak(), "bark")
        self.assertIsInstance(Dog(), Animal)

    def test_recursion(self):
        def factorial(n):
            return 1 if n <= 1 else n * factorial(n - 1)

        self.assertEqual(factorial(8), 40320)

    def test_decorators(self):
        def double(fn):
            def wrapper(value):
                return fn(value) * 2
            return wrapper

        @double
        def calculate(value):
            return value + 5

        self.assertEqual(calculate(10), 30)

    def test_generators(self):
        def numbers():
            yield from range(5)

        self.assertEqual(list(numbers()), [0, 1, 2, 3, 4])

    def test_comprehensions(self):
        values = [x * x for x in range(10) if x % 2 == 0]
        self.assertEqual(values, [0, 4, 16, 36, 64])

    def test_lambdas_and_closures(self):
        multiplier = 3
        operation = lambda value: value * multiplier
        self.assertEqual(operation(7), 21)

    def test_custom_exceptions(self):
        class ValidationError(Exception):
            pass

        with self.assertRaises(ValidationError):
            raise ValidationError("invalid")

    def test_context_managers(self):
        class Resource:
            def __enter__(self):
                return "ready"

            def __exit__(self, *args):
                return False

        with Resource() as resource:
            self.assertEqual(resource, "ready")

    def test_iterators(self):
        iterator = iter([10, 20, 30])
        self.assertEqual(next(iterator), 10)
        self.assertEqual(next(iterator), 20)

    def test_standard_library(self):
        self.assertEqual(math.factorial(6), 720)
        self.assertEqual(json.loads('{"ok": true}')["ok"], True)

    def test_asyncio(self):
        async def calculate():
            await asyncio.sleep(0)
            return 42

        self.assertEqual(asyncio.run(calculate()), 42)


if __name__ == "__main__":
    unittest.main(verbosity=2)
