export type PythonKnowledgeEntry = {
  category: string;
  title: string;
  keywords: string[];
  definition: string;
  purpose: string;
  problem: string;
  mechanism: string;
  syntax: string;
  example: string;
  expectedOutput: string;
  applications: string;
  commonMistakes: string;
  related: string;
  advanced: string;
  /** Language used for code examples; legacy lessons default to Python. */
  codeLanguage?: string;
};

// CODEVISUAL-owned Python lessons. The browser tutor retrieves only the most
// relevant entries for each question; the complete index stays local to the app.
export const PYTHON_KNOWLEDGE: PythonKnowledgeEntry[] = [
  {
    category: "Python Fundamentals", title: "Variables and assignment", keywords: ["variable", "assignment", "name", "binding", "scope"],
    definition: "A variable name is a binding in a namespace that refers to an object; assignment creates or updates that binding.",
    purpose: "Names let programs refer to values and reuse them as computation progresses.",
    problem: "Without names, useful intermediate values would be difficult to store, reuse, and explain.",
    mechanism: "Python evaluates the right-hand expression, then binds the target name to the resulting object. Assignment does not copy an object by itself.",
    syntax: "score = 92\nname = \"Maya\"\nscore += 3",
    example: "score = 92\nscore += 3\nprint(score)", expectedOutput: "95",
    applications: "Store user input, intermediate calculations, configuration, and references to collections or objects.",
    commonMistakes: "Confusing = with ==; assuming assignment copies mutable objects; using a name before it is bound.",
    related: "Namespaces, scope, object identity, mutability, augmented assignment.",
    advanced: "Names are resolved through local, enclosing, global, and built-in scopes (LEGB) for ordinary name lookup."
  },
  {
    category: "Python Fundamentals", title: "Built-in types and conversion", keywords: ["type", "int", "float", "str", "bool", "conversion", "casting"],
    definition: "Python objects have types that determine the operations they support; built-ins include int, float, str, bool, list, tuple, dict, and set.",
    purpose: "Types represent different kinds of data and define meaningful operations and behavior.",
    problem: "Explicit conversion is needed when data arrives in one representation but an operation requires another.",
    mechanism: "Functions such as int(), float(), and str() construct or convert values when the input is valid; conversion may raise ValueError or TypeError.",
    syntax: "age = int(\"21\")\nprice = float(\"9.5\")\nlabel = str(42)",
    example: "age_text = \"21\"\nage = int(age_text)\nprint(age + 1)", expectedOutput: "22",
    applications: "Parse form input, process numeric measurements, format output, and validate data.",
    commonMistakes: "Assuming input() returns a number; confusing conversion with changing the original object; ignoring invalid input.",
    related: "Input/output, exceptions, numeric types, truth-value testing.",
    advanced: "bool is a subclass of int; Python's data model also allows user-defined classes to define conversion protocols."
  },
  {
    category: "Python Fundamentals", title: "Operators and expressions", keywords: ["operator", "arithmetic", "comparison", "logical", "precedence", "expression"],
    definition: "An expression combines values, names, and operators to produce a result.",
    purpose: "Operators express arithmetic, comparisons, membership, identity, and Boolean logic.",
    problem: "They provide a concise, composable way to calculate values and make decisions.",
    mechanism: "Python evaluates operands according to operator precedence and associativity; some operators short-circuit.",
    syntax: "total = price * quantity\nvalid = age >= 18 and active",
    example: "print(7 // 2, 7 % 2, 2 ** 3)", expectedOutput: "3 1 8",
    applications: "Calculations, filtering, validation, branching, and loop conditions.",
    commonMistakes: "Using = instead of ==; overlooking integer floor division; relying on unclear precedence without parentheses.",
    related: "Numbers, conditions, Boolean values, comparison chaining.",
    advanced: "Operators generally dispatch through special methods such as __add__, __eq__, and __contains__."
  },
  {
    category: "Python Fundamentals", title: "Conditions and truth values", keywords: ["if", "elif", "else", "condition", "boolean", "branch", "truthy", "falsy"],
    definition: "Conditional statements select which indented block executes based on the truth value of an expression.",
    purpose: "They let a program respond differently to different data or states.",
    problem: "A program often needs to choose among alternatives rather than execute every statement unconditionally.",
    mechanism: "Python tests an if condition, checks elif branches in order, and executes at most one matching branch; else runs when none match.",
    syntax: "if score >= 50:\n    print(\"Pass\")\nelse:\n    print(\"Retry\")",
    example: "score = 72\nif score >= 50:\n    print(\"Pass\")\nelse:\n    print(\"Retry\")", expectedOutput: "Pass",
    applications: "Input validation, authorization decisions, search outcomes, and business rules.",
    commonMistakes: "Missing the colon or indentation; using = in a condition; writing conditions whose order shadows later branches.",
    related: "Boolean operators, loops, comparisons, pattern matching.",
    advanced: "Objects may define __bool__ or __len__ to customize truth-value testing."
  },
  {
    category: "Python Fundamentals", title: "Loops and iteration", keywords: ["for", "while", "loop", "iteration", "break", "continue", "range"],
    definition: "A loop repeats a block; for iterates over an iterable, while repeats as long as its condition is true.",
    purpose: "Loops process sequences and repeat work without duplicating statements.",
    problem: "They solve repetitive tasks and allow algorithms to process collections of unknown or changing size.",
    mechanism: "A for loop requests items from an iterator; a while loop re-evaluates its condition before each iteration.",
    syntax: "for item in items:\n    process(item)\n\nwhile condition:\n    update_state()",
    example: "for number in range(3):\n    print(number)", expectedOutput: "0\n1\n2",
    applications: "Processing records, searching, simulations, input loops, and algorithm implementations.",
    commonMistakes: "Off-by-one range bounds; forgetting to update a while condition; modifying a collection while iterating over it.",
    related: "Iterables, iterators, comprehensions, break, continue, else on loops.",
    advanced: "Loop else clauses run when iteration ends normally, not when a break exits the loop."
  },
  {
    category: "Python Fundamentals", title: "Strings and text processing", keywords: ["string", "str", "text", "format", "f-string", "slice", "unicode"],
    definition: "A str is an immutable sequence of Unicode code points used to represent text.",
    purpose: "Strings represent names, messages, input, file content, and structured textual data.",
    problem: "Programs need reliable ways to combine, search, parse, compare, and format text.",
    mechanism: "String methods return new strings because string objects cannot be modified in place; indexing and slicing select parts.",
    syntax: "name = \"Maya\"\nmessage = f\"Hello, {name}!\"",
    example: "text = \"python\"\nprint(text.upper(), text[1:4])", expectedOutput: "PYTHON yth",
    applications: "Input parsing, reports, filenames, logs, and serialization formats.",
    commonMistakes: "Trying to mutate a string by index; confusing character positions with encoded byte offsets; inefficient repeated concatenation in loops.",
    related: "Unicode, bytes, slicing, regular expressions, formatting.",
    advanced: "A Python str is not a byte array; encoding and decoding explicitly convert between str and bytes."
  },
  {
    category: "Python Collections", title: "Lists and list methods", keywords: ["list", "append", "extend", "pop", "mutable", "sequence"],
    definition: "A list is a mutable, ordered sequence that can hold references to objects of different types.",
    purpose: "Lists make it easy to collect, index, update, and iterate over related values.",
    problem: "They provide a flexible collection when the number or content of items changes during execution.",
    mechanism: "Lists store references and support indexing, slicing, iteration, and mutating methods such as append and pop.",
    syntax: "items = [10, 20]\nitems.append(30)\nfirst = items[0]",
    example: "numbers = [10, 20]\nnumbers.append(30)\nprint(numbers)", expectedOutput: "[10, 20, 30]",
    applications: "Queues (with suitable complexity considerations), batches, result sets, and ordered collections.",
    commonMistakes: "IndexError from invalid indexes; aliasing one list through another name; confusing append with extend; mutating while iterating.",
    related: "Tuples, slicing, comprehensions, iteration, collections.deque.",
    advanced: "Appending is amortized O(1); inserting or deleting near the front is O(n) because later references shift."
  },
  {
    category: "Python Collections", title: "Tuples and immutable records", keywords: ["tuple", "immutable", "sequence", "unpacking", "namedtuple"],
    definition: "A tuple is an ordered, immutable sequence of references.",
    purpose: "Tuples represent fixed groups of values and can communicate that the sequence structure should not change.",
    problem: "They provide a lightweight record-like sequence when list mutation is not required.",
    mechanism: "Tuple items cannot be rebound by index, though a mutable object stored inside a tuple may itself still change.",
    syntax: "point = (3, 4)\nx, y = point",
    example: "point = (3, 4)\nx, y = point\nprint(x + y)", expectedOutput: "7",
    applications: "Coordinate pairs, multiple return values, fixed records, and dictionary keys when all members are hashable.",
    commonMistakes: "Forgetting the comma in a one-item tuple; assuming nested mutable objects become immutable; confusing parentheses with tuple creation.",
    related: "Sequence unpacking, namedtuple, dataclasses, hashability.",
    advanced: "A tuple is hashable only when all its elements are hashable."
  },
  {
    category: "Python Collections", title: "Sets and uniqueness", keywords: ["set", "unique", "membership", "union", "intersection", "hash"],
    definition: "A set is an unordered collection of distinct hashable elements.",
    purpose: "Sets provide uniqueness and efficient average-case membership tests.",
    problem: "They simplify duplicate removal and set-based relationships such as overlap and difference.",
    mechanism: "Set elements are stored using hashing; equal elements with compatible hashes occupy one set membership.",
    syntax: "unique = set(values)\ncommon = first & second",
    example: "values = {2, 2, 3}\nprint(sorted(values))", expectedOutput: "[2, 3]",
    applications: "Deduplication, membership checks, permissions, and comparing groups.",
    commonMistakes: "Expecting display order; trying to store mutable unhashable values such as lists; using {} for an empty set (that creates a dict).",
    related: "Dictionaries, hashability, equality, union, intersection, difference.",
    advanced: "Average membership is O(1), while worst-case behavior depends on collisions and implementation details."
  },
  {
    category: "Python Collections", title: "Dictionaries and mappings", keywords: ["dictionary", "dict", "mapping", "key", "value", "hash table", "get"],
    definition: "A dict maps hashable keys to values and preserves insertion order as a language guarantee in modern Python.",
    purpose: "Dictionaries associate values with meaningful keys rather than numeric positions.",
    problem: "They make it direct to look up information by identifier, name, or other key.",
    mechanism: "Dictionary lookup uses hashing and equality to locate a key; assigning an existing key replaces its value.",
    syntax: "student = {\"name\": \"Maya\", \"score\": 90}\nscore = student.get(\"score\")",
    example: "scores = {\"Maya\": 90}\nscores[\"Leo\"] = 84\nprint(scores[\"Leo\"])", expectedOutput: "84",
    applications: "Counting, structured records, caches, configuration, indexes, and JSON-like data.",
    commonMistakes: "KeyError for missing keys; using mutable keys; confusing keys() with values(); assuming dict.get inserts a missing key.",
    related: "Sets, hashing, equality, defaultdict, Counter, JSON.",
    advanced: "Keys must be hashable and obey the hash/equality contract: equal keys must have equal hashes."
  },
  {
    category: "Python Collections", title: "Slicing and comprehensions", keywords: ["slice", "slicing", "comprehension", "list comprehension", "dict comprehension"],
    definition: "Slicing selects a range from a sequence; comprehensions construct collections from iterable expressions with optional filters.",
    purpose: "They express common transformation and filtering operations compactly.",
    problem: "They reduce boilerplate when creating a new collection from existing data.",
    mechanism: "A slice uses start:stop:step with stop excluded; a comprehension evaluates its expression for each accepted item.",
    syntax: "part = values[1:4]\nsquares = [n * n for n in values if n > 0]",
    example: "values = [1, 2, 3, 4]\nprint(values[1:3])\nprint([n * n for n in values])", expectedOutput: "[2, 3]\n[1, 4, 9, 16]",
    applications: "Data transformation, filtering, projections, and constructing lookup tables.",
    commonMistakes: "Forgetting the stop index is exclusive; creating unreadably nested comprehensions; modifying the source collection unexpectedly.",
    related: "Iterables, generators, map, filter, unpacking.",
    advanced: "A generator expression yields values lazily, while a list comprehension constructs the result list immediately."
  },
  {
    category: "Python Functions", title: "Function definitions and return values", keywords: ["function", "def", "return", "call", "parameter", "argument"],
    definition: "A function is a callable object created by a def or lambda expression; calling it executes its body with bound arguments.",
    purpose: "Functions package reusable behavior behind a clear interface.",
    problem: "They reduce duplicated logic and make programs easier to test, understand, and compose.",
    mechanism: "Arguments are bound to parameters, the body executes, and return sends a result to the caller; falling off the end returns None.",
    syntax: "def add(left, right):\n    return left + right",
    example: "def add(left, right):\n    return left + right\nprint(add(2, 3))", expectedOutput: "5",
    applications: "Reusable business rules, transformations, APIs, and decomposition of larger algorithms.",
    commonMistakes: "Confusing print with return; calling a function without required arguments; forgetting to return a computed value.",
    related: "Parameters, scope, decorators, closures, first-class functions.",
    advanced: "Functions are objects and can be passed, returned, stored, decorated, and inspected."
  },
  {
    category: "Python Functions", title: "Arguments, defaults, and scope", keywords: ["argument", "parameter", "default", "keyword argument", "scope", "nonlocal", "global"],
    definition: "Python functions support positional and keyword arguments, defaults, and local name bindings governed by lexical scope rules.",
    purpose: "Flexible argument binding lets callers customize behavior while defaults keep common calls concise.",
    problem: "Good function interfaces need to express required and optional inputs clearly.",
    mechanism: "Default expressions are evaluated once when the def statement executes; a mutable default can therefore be shared across calls.",
    syntax: "def greet(name, prefix=\"Hello\"):\n    return f\"{prefix}, {name}\"",
    example: "def greet(name, prefix=\"Hi\"):\n    return f\"{prefix}, {name}\"\nprint(greet(\"Maya\"))", expectedOutput: "Hi, Maya",
    applications: "Configurable utilities, callbacks, command handlers, and APIs with optional settings.",
    commonMistakes: "Using [] or {} as a default when a fresh object is intended; argument-order mistakes; unexpected UnboundLocalError after assignment.",
    related: "LEGB lookup, *args, **kwargs, keyword-only arguments, closures.",
    advanced: "Python determines a local name statically for an entire function block when it is bound there, unless declared global or nonlocal."
  },
  {
    category: "Python Functions", title: "Lambda and higher-order functions", keywords: ["lambda", "higher order", "map", "filter", "sorted", "key function"],
    definition: "A higher-order function accepts a callable, returns a callable, or both; lambda creates a small anonymous function expression.",
    purpose: "Callables let behavior be passed as data and customized at a point of use.",
    problem: "They avoid duplicating algorithms when only the operation or ordering rule changes.",
    mechanism: "A lambda evaluates one expression and returns its value; functions such as sorted accept a key callable.",
    syntax: "sorted(words, key=lambda word: len(word))",
    example: "words = [\"pear\", \"fig\", \"plum\"]\nprint(sorted(words, key=len))", expectedOutput: "['fig', 'pear', 'plum']",
    applications: "Sorting, callbacks, event handling, transformations, and dependency injection.",
    commonMistakes: "Using lambda for complex multi-statement logic; late binding in closures inside loops; confusing map/filter with list comprehensions.",
    related: "Closures, decorators, callable objects, functools, comprehensions.",
    advanced: "A lambda is a function object with the same closure and argument-binding behavior as a def-created function, but a restricted expression body."
  },
  {
    category: "Python Functions", title: "Recursion", keywords: ["recursion", "recursive", "base case", "call stack", "factorial"],
    definition: "Recursion is a technique where a function solves a problem by calling itself on smaller subproblems.",
    purpose: "It can express naturally nested or divide-and-conquer structures clearly.",
    problem: "Some problems are easier to describe in terms of smaller instances of the same problem.",
    mechanism: "Each call creates a new frame; a reachable base case stops further recursive calls and results return through the call stack.",
    syntax: "def solve(n):\n    if n <= 0:\n        return base_value\n    return combine(solve(smaller_n))",
    example: "def factorial(n):\n    if n <= 1:\n        return 1\n    return n * factorial(n - 1)\nprint(factorial(5))", expectedOutput: "120",
    applications: "Tree traversal, parsing, divide-and-conquer algorithms, and combinatorial problems.",
    commonMistakes: "Missing or unreachable base cases; not reducing the problem; exceeding recursion depth; exponential repeated work.",
    related: "Call stack, iteration, memoization, dynamic programming, trees.",
    advanced: "Python does not guarantee tail-call elimination; iterative solutions may be more memory efficient for deep recursion."
  },
  {
    category: "Python Object-Oriented Programming", title: "Classes, objects, and constructors", keywords: ["class", "object", "instance", "__init__", "self", "constructor"],
    definition: "A class defines a type and its behavior; an instance is an object created from that class.",
    purpose: "Classes group data and behavior behind an object-oriented interface.",
    problem: "They organize related state and operations when a program models entities with identity and behavior.",
    mechanism: "Calling a class creates an instance; __init__ initializes it after creation and self refers to that instance by convention.",
    syntax: "class Dog:\n    def __init__(self, name):\n        self.name = name",
    example: "class Dog:\n    def __init__(self, name):\n        self.name = name\npet = Dog(\"Milo\")\nprint(pet.name)", expectedOutput: "Milo",
    applications: "Domain models, reusable components, service objects, and stateful abstractions.",
    commonMistakes: "Forgetting self; confusing class attributes with instance attributes; assuming __init__ is the allocator.",
    related: "Methods, inheritance, dataclasses, properties, special methods.",
    advanced: "Instance creation involves __new__ before __init__; classes are themselves instances of metaclasses."
  },
  {
    category: "Python Object-Oriented Programming", title: "Inheritance and polymorphism", keywords: ["inheritance", "subclass", "super", "polymorphism", "override", "mro"],
    definition: "Inheritance creates a subclass from a base class; polymorphism lets different objects support a common operation through compatible interfaces.",
    purpose: "They support specialization and interchangeable behavior.",
    problem: "Programs can reuse shared behavior while allowing specific types to customize selected operations.",
    mechanism: "Attribute lookup follows the method resolution order; overridden methods can extend base behavior with super().",
    syntax: "class Animal:\n    def speak(self):\n        return \"sound\"\nclass Dog(Animal):\n    def speak(self):\n        return \"woof\"",
    example: "class Animal:\n    def speak(self): return \"sound\"\nclass Dog(Animal):\n    def speak(self): return \"woof\"\nprint(Dog().speak())", expectedOutput: "woof",
    applications: "Plugin interfaces, reusable frameworks, domain hierarchies, and strategy implementations.",
    commonMistakes: "Using inheritance only to share unrelated code; forgetting cooperative super() calls; assuming every subclass must share implementation details.",
    related: "Composition, abstract base classes, protocols, MRO, duck typing.",
    advanced: "Python uses C3 method resolution order for multiple inheritance; composition can be simpler than deep inheritance."
  },
  {
    category: "Python Object-Oriented Programming", title: "Encapsulation, properties, and special methods", keywords: ["encapsulation", "property", "private", "dunder", "special method", "dataclass"],
    definition: "Encapsulation groups state and operations; properties and special methods let classes expose controlled behavior through familiar syntax.",
    purpose: "A class can validate state and integrate naturally with Python operators and protocols.",
    problem: "Direct unrestricted state changes can violate invariants, and custom types need predictable interfaces.",
    mechanism: "Properties use descriptors; special methods such as __len__ and __iter__ are invoked by language operations.",
    syntax: "class Temperature:\n    def __init__(self, c): self._c = c\n    @property\n    def celsius(self): return self._c",
    example: "class Box:\n    def __init__(self, items): self.items = items\n    def __len__(self): return len(self.items)\nprint(len(Box([1, 2])))", expectedOutput: "2",
    applications: "Validated models, collection-like objects, context managers, and value objects.",
    commonMistakes: "Treating a leading underscore as enforced privacy; overusing getters/setters; implementing protocols inconsistently.",
    related: "Descriptors, properties, dataclasses, abstract base classes, data model.",
    advanced: "Double-underscore name mangling reduces accidental subclass collisions but is not a security boundary."
  },
  {
    category: "Advanced Python", title: "Iterators and generators", keywords: ["iterator", "iterable", "generator", "yield", "next", "lazy"],
    definition: "An iterable can produce an iterator; an iterator yields values one at a time, and a generator function creates an iterator using yield.",
    purpose: "Lazy iteration processes data without needing to materialize the entire result.",
    problem: "Large or unbounded data sources may not fit efficiently in memory as complete collections.",
    mechanism: "iter() obtains an iterator, next() advances it, and a generator suspends at yield and resumes on the next request.",
    syntax: "def count_up_to(limit):\n    for value in range(limit):\n        yield value",
    example: "def squares(limit):\n    for n in range(limit):\n        yield n * n\nprint(list(squares(3)))", expectedOutput: "[0, 1, 4]",
    applications: "Streaming files, pipelines, database cursors, and memory-efficient transformations.",
    commonMistakes: "Trying to reuse an exhausted iterator; assuming a generator can be indexed; accidentally materializing a huge generator with list().",
    related: "for loops, comprehensions, itertools, generator expressions, StopIteration.",
    advanced: "Generator.send(), throw(), and close() support coroutine-like control; generator return values become StopIteration.value."
  },
  {
    category: "Advanced Python", title: "Decorators and closures", keywords: ["decorator", "closure", "wrapper", "functools", "wraps", "higher order"],
    definition: "A closure retains access to variables from an enclosing scope; a decorator is a callable that transforms or wraps another callable.",
    purpose: "They add reusable behavior around functions without changing each function body.",
    problem: "Cross-cutting behavior such as timing, caching, authorization, and logging can otherwise be duplicated.",
    mechanism: "A decorator receives a function and returns a replacement callable; closures preserve referenced enclosing bindings.",
    syntax: "from functools import wraps\ndef decorate(func):\n    @wraps(func)\n    def wrapper(*args, **kwargs):\n        return func(*args, **kwargs)\n    return wrapper",
    example: "def announce(func):\n    def wrapper():\n        print(\"Start\")\n        return func()\n    return wrapper\n@announce\ndef greet(): print(\"Hi\")\ngreet()", expectedOutput: "Start\nHi",
    applications: "Instrumentation, caching, validation, retries, and framework registration.",
    commonMistakes: "Forgetting to return the wrapper; losing metadata without functools.wraps; late-bound loop variables in closures.",
    related: "First-class functions, scope, functools, descriptors, context managers.",
    advanced: "Decorator expressions are evaluated when the function definition executes; stacked decorators are applied from the innermost outward."
  },
  {
    category: "Advanced Python", title: "Modules, packages, and imports", keywords: ["module", "package", "import", "__name__", "path", "circular import"],
    definition: "A module is a namespace-backed Python file or extension; a package organizes modules under a package namespace.",
    purpose: "Modules separate code into reusable, maintainable units.",
    problem: "Large programs need boundaries to avoid one enormous file and repeated definitions.",
    mechanism: "The import system finds modules via finders and loaders, creates module objects, and caches them in sys.modules.",
    syntax: "from pathlib import Path\nimport statistics",
    example: "# In a reusable module, guard script-only behavior.\nif __name__ == \"__main__\":\n    print(\"Run directly\")", expectedOutput: "Run directly (when executed as the main script)",
    applications: "Project organization, reuse, dependency boundaries, and third-party libraries.",
    commonMistakes: "Naming a file after a standard-library module; circular imports; confusing the current working directory with sys.path.",
    related: "Packages, virtual environments, importlib, __init__.py, module caching.",
    advanced: "Import hooks and meta path finders can customize imports; namespace packages may span multiple directories."
  },
  {
    category: "Advanced Python", title: "Asynchronous programming", keywords: ["async", "await", "asyncio", "coroutine", "event loop", "concurrency"],
    definition: "Async functions define coroutines; await suspends a coroutine so an event loop can run other tasks while an operation waits.",
    purpose: "Async code improves concurrency for I/O-bound workloads without requiring one thread per waiting task.",
    problem: "Network and disk waits can leave a sequential program idle while other independent work could proceed.",
    mechanism: "An event loop schedules tasks and resumes coroutines when awaited operations become ready; async does not make CPU-bound work automatically parallel.",
    syntax: "import asyncio\nasync def main():\n    await asyncio.sleep(1)\nasyncio.run(main())",
    example: "import asyncio\nasync def main():\n    print(\"ready\")\nasyncio.run(main())", expectedOutput: "ready",
    applications: "Concurrent network clients, web services, asynchronous streams, and high-latency I/O.",
    commonMistakes: "Calling async functions without awaiting or scheduling them; blocking the event loop; using asyncio for CPU-heavy work without offloading.",
    related: "Coroutines, tasks, futures, threading, multiprocessing, cancellation.",
    advanced: "Structured concurrency and cancellation semantics are important; asyncio tasks run cooperatively between suspension points."
  },
  {
    category: "Error Handling and Debugging", title: "Exceptions and traceback interpretation", keywords: ["exception", "traceback", "error", "NameError", "TypeError", "ValueError", "IndexError", "KeyError"],
    definition: "An exception is an object representing an abnormal condition; a traceback records the call stack leading to where it was raised.",
    purpose: "Exceptions report failures and allow callers to handle recoverable conditions.",
    problem: "A failure should be explained and handled without silently producing invalid results.",
    mechanism: "When an exception is raised, stack frames unwind until a matching handler is found; an unhandled exception prints a traceback.",
    syntax: "try:\n    value = int(text)\nexcept ValueError as error:\n    print(error)",
    example: "try:\n    int(\"abc\")\nexcept ValueError:\n    print(\"Invalid number\")", expectedOutput: "Invalid number",
    applications: "Input validation, I/O recovery, network handling, and surfacing programming defects.",
    commonMistakes: "Reading only the final exception line; catching Exception too broadly; suppressing errors without restoring valid state.",
    related: "try/except/else/finally, raise, exception chaining, logging.",
    advanced: "Tracebacks preserve frame information; exception chaining uses __cause__ and __context__ to retain failure relationships."
  },
  {
    category: "Error Handling and Debugging", title: "try, except, else, finally, and raise", keywords: ["try", "except", "else", "finally", "raise", "exception handling"],
    definition: "The try statement handles exceptions raised by a protected block and can run else or finally blocks according to control flow.",
    purpose: "It separates normal processing from recovery and cleanup.",
    problem: "Programs must respond to expected failures and release resources reliably.",
    mechanism: "except handles matching exceptions; else runs if no exception occurred in try; finally runs during normal exit and exception propagation.",
    syntax: "try:\n    result = int(text)\nexcept ValueError:\n    result = 0\nelse:\n    print(\"valid\")\nfinally:\n    cleanup()",
    example: "try:\n    result = int(\"12\")\nexcept ValueError:\n    print(\"invalid\")\nelse:\n    print(result)", expectedOutput: "12",
    applications: "Parsing, file/network operations, transactions, resource cleanup, and domain validation.",
    commonMistakes: "Putting too much code in try; using bare except; returning from finally; catching an exception and continuing with corrupt state.",
    related: "Context managers, exception hierarchy, raise from, logging.",
    advanced: "A finally block can override control flow if it raises or returns; context managers often express cleanup more clearly."
  },
  {
    category: "Error Handling and Debugging", title: "Debugging and systematic diagnosis", keywords: ["debug", "debugging", "breakpoint", "inspect", "trace", "reproduce", "test"],
    definition: "Debugging is a systematic process of reproducing, isolating, and correcting the cause of incorrect behavior.",
    purpose: "A disciplined process prevents guesses from masking the real defect.",
    problem: "Observed symptoms may occur far from the statement that introduced the invalid state.",
    mechanism: "Create a minimal reproduction, inspect inputs and state, locate the first incorrect assumption, change one cause, and verify with regression tests.",
    syntax: "breakpoint()\nprint(repr(value))\nassert condition",
    example: "values = [3, 5]\nbreakpoint()\nprint(sum(values))", expectedOutput: "The debugger pauses at breakpoint(); after continuing, output is 8.",
    applications: "Traceback analysis, test-driven fixes, performance diagnosis, and regression prevention.",
    commonMistakes: "Changing multiple things at once; fixing a symptom; failing to reproduce; not retesting the original failure.",
    related: "Tracebacks, logging, assertions, unit tests, profiling.",
    advanced: "A debugger exposes frames and locals; tracing and profiling hooks can alter timing and should be used carefully."
  },
  {
    category: "Files and Data", title: "File handling and pathlib", keywords: ["file", "open", "read", "write", "pathlib", "path", "with"],
    definition: "File objects provide operations on external data; pathlib represents filesystem paths with composable path objects.",
    purpose: "Programs need to read input, persist results, and work with filesystem locations.",
    problem: "External data must be accessed with correct encoding, modes, and resource cleanup.",
    mechanism: "open() returns a file object; a with statement ensures it is closed when the block exits.",
    syntax: "from pathlib import Path\npath = Path(\"notes.txt\")\nwith path.open(encoding=\"utf-8\") as file:\n    text = file.read()",
    example: "from pathlib import Path\npath = Path(\"example.txt\")\nwith path.open(\"w\", encoding=\"utf-8\") as file:\n    file.write(\"Hello\")", expectedOutput: "Creates or replaces example.txt containing Hello (subject to filesystem permissions).",
    applications: "Configuration, logs, datasets, exports, and user-generated projects.",
    commonMistakes: "Forgetting to close a file; assuming a path is relative to the script; using the wrong encoding or mode; overwriting data accidentally.",
    related: "Context managers, pathlib, permissions, exceptions, serialization.",
    advanced: "Filesystem operations are platform-dependent; resolve, normalize, and validate paths when handling untrusted path input."
  },
  {
    category: "Files and Data", title: "JSON and CSV data formats", keywords: ["json", "csv", "serialization", "loads", "dump", "reader", "writer"],
    definition: "JSON represents structured data using objects, arrays, strings, numbers, booleans, and null; CSV represents tabular rows of text fields.",
    purpose: "They provide interoperable formats for storing and exchanging data.",
    problem: "Applications need standard ways to persist or transfer structured values across tools and languages.",
    mechanism: "json converts supported Python values to and from JSON; csv handles quoting and delimiters through reader/writer abstractions.",
    syntax: "import json\ntext = json.dumps({\"score\": 90})\ndata = json.loads(text)",
    example: "import json\ntext = json.dumps({\"name\": \"Maya\"})\nprint(json.loads(text)[\"name\"])", expectedOutput: "Maya",
    applications: "APIs, configuration, data exports, spreadsheets, and lightweight persistence.",
    commonMistakes: "Assuming JSON supports arbitrary Python objects; mishandling newlines/quoting in CSV; forgetting JSON uses lowercase true/false/null.",
    related: "File I/O, serialization, Unicode, schemas, validation.",
    advanced: "JSON object keys are strings; a custom JSONEncoder or explicit conversion layer is needed for unsupported types."
  },
  {
    category: "Files and Data", title: "Serialization and data validation", keywords: ["serialization", "pickle", "marshal", "encode", "decode", "schema"],
    definition: "Serialization converts in-memory data into a representation that can be stored or transmitted; deserialization reconstructs data.",
    purpose: "It enables persistence, interchange, caching, and communication.",
    problem: "In-memory objects cannot be directly transmitted or stored as their live references.",
    mechanism: "A serializer encodes values into bytes or text; a deserializer parses that representation and may construct objects.",
    syntax: "payload = json.dumps(data).encode(\"utf-8\")\ndata = json.loads(payload.decode(\"utf-8\"))",
    example: "import json\ndata = {\"active\": True}\nencoded = json.dumps(data)\nprint(json.loads(encoded)[\"active\"])", expectedOutput: "True",
    applications: "API payloads, backups, caches, messaging, and file formats.",
    commonMistakes: "Unpickling untrusted data; assuming serialization preserves every Python type; ignoring versioning and schema validation.",
    related: "JSON, pickle, encoding, validation, compatibility.",
    advanced: "pickle can execute code during loading and must never be treated as safe for untrusted input."
  },
  {
    category: "Python Internals", title: "Object references and mutability", keywords: ["reference", "mutability", "mutable", "immutable", "alias", "copy", "id"],
    definition: "Python names refer to objects; mutable objects can change their state, while immutable objects cannot be changed after creation.",
    purpose: "Understanding references explains assignment, aliasing, function arguments, and surprising collection behavior.",
    problem: "Two names can refer to the same mutable object, so a change through one name is visible through the other.",
    mechanism: "Assignment binds another name to an object; shallow copies duplicate the outer container but retain references to nested objects.",
    syntax: "first = [1, 2]\nsecond = first\nsecond.append(3)",
    example: "first = [1, 2]\nsecond = first\nsecond.append(3)\nprint(first)", expectedOutput: "[1, 2, 3]",
    applications: "Debugging shared state, API design, copying nested data, and avoiding accidental mutation.",
    commonMistakes: "Assuming assignment copies; using a shallow copy for nested mutable state; confusing equality with identity.",
    related: "id(), is, ==, copy.copy, copy.deepcopy, tuples, function arguments.",
    advanced: "Python's call model is often described as object-sharing or call-by-assignment; it does not pass variables by reference in the C++ sense."
  },
  {
    category: "Python Internals", title: "Identity, equality, and hashing", keywords: ["identity", "equality", "is", "==", "hash", "hashable"],
    definition: "Equality (==) compares values according to __eq__; identity (is) checks whether two references point to the same object.",
    purpose: "The distinction supports value comparisons, sentinel checks, and hash-based collections.",
    problem: "Equal values do not necessarily have to be the same object.",
    mechanism: "Hash-based dicts and sets use hash values to narrow candidates, then equality to resolve matches.",
    syntax: "same_object = left is right\nsame_value = left == right",
    example: "a = [1, 2]\nb = [1, 2]\nprint(a == b, a is b)", expectedOutput: "True False",
    applications: "Dictionary keys, deduplication, sentinel handling, and testing object sharing.",
    commonMistakes: "Using is for string or number value comparison; defining __eq__ without a compatible __hash__; assuming equal objects are identical.",
    related: "Hashability, dict, set, object identity, special methods.",
    advanced: "When a class overrides __eq__ without defining a compatible __hash__, Python generally makes instances unhashable."
  },
  {
    category: "Python Internals", title: "Namespaces, execution, and memory", keywords: ["namespace", "scope", "LEGB", "memory", "garbage collection", "reference counting", "interpreter"],
    definition: "A namespace maps names to objects; Python executes code in frames and manages object lifetime through implementation-specific memory management.",
    purpose: "These mechanisms explain name lookup, function execution, and resource behavior.",
    problem: "Understanding runtime behavior helps diagnose scope bugs and distinguish language guarantees from CPython details.",
    mechanism: "Python bytecode runs within frames; CPython primarily uses reference counting plus cyclic garbage collection, but these details are implementation-specific.",
    syntax: "locals()\nglobals()\nimport dis\ndis.dis(function_name)",
    example: "value = \"global\"\ndef show():\n    value = \"local\"\n    print(value)\nshow()\nprint(value)", expectedOutput: "local\nglobal",
    applications: "Debugging scope, profiling memory, understanding closures, and diagnosing object lifetime.",
    commonMistakes: "Treating CPython memory behavior as a language guarantee; confusing local namespaces with lexical scope; relying on immediate finalization.",
    related: "LEGB, frames, closures, garbage collection, bytecode, reference counting.",
    advanced: "PyPy and other implementations may use different memory strategies; do not rely on CPython-specific refcount timing for correctness."
  },
  {
    category: "Standard Library and Practical Development", title: "collections, itertools, and functools", keywords: ["collections", "counter", "defaultdict", "deque", "itertools", "functools", "cache"],
    definition: "These standard-library modules provide specialized containers, iterator building blocks, and function utilities.",
    purpose: "They supply tested abstractions for common data-processing patterns.",
    problem: "Handwritten counting, queue, grouping, and caching logic is often more error-prone or inefficient.",
    mechanism: "Counter counts hashable items; deque supports efficient operations at both ends; itertools composes lazy iterators; functools provides tools such as cache and partial.",
    syntax: "from collections import Counter, deque\nfrom functools import lru_cache",
    example: "from collections import Counter\nprint(Counter(\"banana\")[\"a\"])", expectedOutput: "3",
    applications: "Frequency analysis, breadth-first search, pipelines, memoization, and reusable callbacks.",
    commonMistakes: "Using list.pop(0) as a high-volume queue; caching mutable or context-dependent results; materializing infinite iterators.",
    related: "Iterators, generators, hashing, queues, decorators, memoization.",
    advanced: "Cache correctness depends on stable, hashable arguments and appropriate invalidation; lazy iterator recipes can defer work until consumed."
  },
  {
    category: "Standard Library and Practical Development", title: "Dates, regular expressions, testing, and logging", keywords: ["datetime", "regex", "re", "pytest", "unittest", "logging", "test"],
    definition: "The standard library offers datetime for date/time values, re for regular expressions, unittest for tests, and logging for diagnostic events.",
    purpose: "These modules support reliable data handling and maintainable applications.",
    problem: "Time, text-pattern matching, regression checking, and diagnostics require consistent reusable tools.",
    mechanism: "Use timezone-aware datetimes for absolute times, compiled patterns for repeated matching, assertions in tests, and configured loggers for runtime events.",
    syntax: "from datetime import datetime, timezone\nnow = datetime.now(timezone.utc)",
    example: "import re\nmatch = re.fullmatch(r\"[A-Z]{2}[0-9]{3}\", \"AB123\")\nprint(match is not None)", expectedOutput: "True",
    applications: "Input validation, scheduling, test suites, observability, and troubleshooting.",
    commonMistakes: "Using naive datetimes for global time; writing overly complex regexes; testing only the happy path; using print for long-term diagnostics.",
    related: "time zones, pytest, unittest.mock, logging levels, regular-expression groups.",
    advanced: "Regex backtracking can be costly for pathological patterns; deterministic tests should control clocks, randomness, and external dependencies."
  },
  {
    category: "Standard Library and Practical Development", title: "HTTP APIs and SQLite", keywords: ["api", "http", "requests", "url", "sqlite", "database", "sql"],
    definition: "HTTP APIs exchange requests and responses over HTTP; sqlite3 provides an embedded relational database through SQL.",
    purpose: "They connect Python programs to services and persist structured relational data.",
    problem: "Applications need interoperable communication and durable queries beyond in-memory variables.",
    mechanism: "HTTP clients send method, URL, headers, and body; SQLite executes SQL statements and supports transactions in a local database file.",
    syntax: "import sqlite3\nwith sqlite3.connect(\"app.db\") as connection:\n    connection.execute(\"CREATE TABLE IF NOT EXISTS item (name TEXT)\")",
    example: "import sqlite3\nwith sqlite3.connect(\":memory:\") as db:\n    db.execute(\"CREATE TABLE item (name TEXT)\")\n    db.execute(\"INSERT INTO item VALUES (?)\", (\"Maya\",))\n    print(db.execute(\"SELECT name FROM item\").fetchone()[0])", expectedOutput: "Maya",
    applications: "Service integrations, dashboards, local apps, prototypes, and structured storage.",
    commonMistakes: "Not checking HTTP status; embedding untrusted input in SQL; forgetting transaction boundaries; assuming network calls always succeed.",
    related: "JSON, SQL, transactions, parameterized queries, timeouts, authentication.",
    advanced: "Use parameterized SQL, explicit timeouts, least-privilege credentials, and transaction management; never interpolate user values into SQL text."
  },
  {
    category: "Computer Science Through Python", title: "Searching algorithms", keywords: ["linear search", "binary search", "search", "sorted", "algorithm"],
    definition: "Searching algorithms locate an item or insertion position in a collection.",
    purpose: "They provide a principled way to find information with known performance trade-offs.",
    problem: "Repeatedly scanning data can become expensive as collection size grows.",
    mechanism: "Linear search checks elements one by one (O(n)); binary search halves a sorted search interval each step (O(log n)).",
    syntax: "from bisect import bisect_left\nposition = bisect_left(sorted_values, target)",
    example: "values = [2, 4, 7, 9]\ntarget = 7\nprint(target in values)", expectedOutput: "True",
    applications: "Indexes, lookup tables, sorted records, and search features.",
    commonMistakes: "Applying binary search to unsorted data; off-by-one boundary errors; ignoring duplicate-value behavior.",
    related: "Sorting, bisect, hash tables, complexity analysis.",
    advanced: "Binary search can find lower or upper bounds; its logarithmic comparison count assumes random access and sorted ordering."
  },
  {
    category: "Computer Science Through Python", title: "Sorting algorithms", keywords: ["sort", "sorting", "bubble sort", "merge sort", "quicksort", "key"],
    definition: "A sorting algorithm rearranges items according to an ordering relation.",
    purpose: "Sorted data enables ordered display, efficient searching, grouping, and simpler downstream processing.",
    problem: "Unordered collections may require repeated scans or complex comparison logic.",
    mechanism: "Python's sorted() returns a new list and list.sort() sorts in place. Both guarantee stable ordering; CPython implements sorting with Timsort.",
    syntax: "ordered = sorted(records, key=lambda item: item.score, reverse=True)",
    example: "values = [4, 1, 3]\nprint(sorted(values))", expectedOutput: "[1, 3, 4]",
    applications: "Ranking, reports, merging records, and preparing data for binary search.",
    commonMistakes: "Expecting list.sort() to return a new list; comparing incomparable values; using a non-transitive custom ordering.",
    related: "Comparison functions, key functions, stability, binary search, complexity.",
    advanced: "CPython's Timsort exploits existing ordered runs. Stability is a Python sorting guarantee, while Timsort is an implementation detail rather than a language requirement."
  },
  {
    category: "Computer Science Through Python", title: "Big-O complexity and problem-solving", keywords: ["big o", "complexity", "time complexity", "space complexity", "algorithm analysis"],
    definition: "Asymptotic complexity describes how resource use grows with input size, ignoring constant factors and lower-order terms.",
    purpose: "It helps compare algorithm scalability and identify bottlenecks.",
    problem: "An algorithm that works on a small example may become impractical for large inputs.",
    mechanism: "Count dominant operations or storage as n grows; distinguish worst-case, average-case, and best-case assumptions.",
    syntax: "# One loop over n items: O(n)\n# Two nested loops over n items: often O(n^2)",
    example: "def contains(items, target):\n    for item in items:\n        if item == target:\n            return True\n    return False", expectedOutput: "Worst-case time O(n), extra space O(1).",
    applications: "Selecting data structures, designing algorithms, and evaluating performance at scale.",
    commonMistakes: "Treating Big-O as exact runtime; ignoring input constraints; multiplying sequential loops incorrectly; overlooking space complexity.",
    related: "Search, sorting, hash tables, recursion, graph traversal.",
    advanced: "Amortized analysis explains operations such as list append; practical performance also depends on constants, memory locality, and workload."
  },
  {
    category: "Computer Science Through Python", title: "Trees, graphs, and traversal", keywords: ["tree", "graph", "node", "edge", "bfs", "dfs", "traversal"],
    definition: "A graph models vertices connected by edges; a tree is a connected acyclic graph with additional hierarchical interpretations.",
    purpose: "They represent relationships, dependencies, routes, and nested structures.",
    problem: "Many problems involve exploring relationships rather than processing a simple linear sequence.",
    mechanism: "Breadth-first search explores by distance using a queue; depth-first search explores paths using a stack or recursion.",
    syntax: "from collections import deque\nqueue = deque([start])",
    example: "graph = {\"A\": [\"B\"], \"B\": [\"A\", \"C\"], \"C\": [\"B\"]}\nprint(graph[\"A\"])", expectedOutput: "['B']",
    applications: "Routing, dependency resolution, social networks, syntax trees, and hierarchical data.",
    commonMistakes: "Not tracking visited nodes; assuming every graph is connected; confusing directed and undirected edges.",
    related: "Queues, stacks, recursion, shortest paths, topological sorting.",
    advanced: "Adjacency lists use O(V + E) space; BFS finds shortest paths in unweighted graphs when edges have equal cost."
  },
];

const KNOWLEDGE_STOP_WORDS = new Set([
  "a", "about", "after", "again", "all", "also", "am", "an", "and", "any", "are", "as", "at",
  "be", "because", "been", "before", "being", "but", "by", "can", "could", "did", "do", "does",
  "doing", "down", "during", "each", "explain", "for", "from", "get", "give", "had", "has", "have",
  "he", "her", "here", "hers", "him", "his", "how", "i", "if", "in", "into", "is", "it", "its",
  "just", "me", "more", "most", "my", "of", "on", "one", "or", "our", "please", "show", "so",
  "some", "such", "than", "that", "the", "their", "them", "then", "there", "these", "they", "this",
  "those", "through", "to", "too", "under", "up", "us", "very", "want", "was", "we", "were", "what",
  "when", "where", "which", "while", "who", "why", "will", "with", "would", "you", "your", "vs", "versus",
]);

function normalizeKnowledgeToken(token: string): string {
  let normalized = token.toLowerCase();
  if (normalized.length > 5 && normalized.endsWith("ies")) normalized = `${normalized.slice(0, -3)}y`;
  else if (normalized.length > 4 && normalized.endsWith("sses")) normalized = normalized.slice(0, -2);
  else if (normalized.length > 4 && normalized.endsWith("s") && !normalized.endsWith("ss")) normalized = normalized.slice(0, -1);
  return normalized;
}

function knowledgeTokens(value: string): string[] {
  return (value.toLowerCase().match(/[a-z][a-z0-9_+#.-]*/g) ?? [])
    .map(normalizeKnowledgeToken)
    .filter((token) => token.length > 1 && !KNOWLEDGE_STOP_WORDS.has(token));
}

function knowledgeDocument(entry: PythonKnowledgeEntry): {
  fields: Array<{ text: string; weight: number }>;
  tokens: string[];
} {
  const fields = [
    { text: entry.title, weight: 5.5 },
    { text: entry.keywords.join(" "), weight: 4.5 },
    { text: entry.category, weight: 1.2 },
    { text: entry.definition, weight: 1.5 },
    { text: entry.purpose, weight: 0.8 },
    { text: entry.problem, weight: 0.7 },
    { text: entry.mechanism, weight: 1.2 },
    { text: entry.syntax, weight: 0.6 },
    { text: entry.example, weight: 0.6 },
    { text: entry.expectedOutput, weight: 0.4 },
    { text: entry.applications, weight: 0.8 },
    { text: entry.commonMistakes, weight: 0.7 },
    { text: entry.related, weight: 0.9 },
    { text: entry.advanced, weight: 0.8 },
  ];
  return { fields, tokens: fields.flatMap((field) => knowledgeTokens(field.text)) };
}

/** BM25-style local retrieval over all authored knowledge fields, with stronger title/keyword matches. */
export function retrievePythonKnowledge(query: string, limit = 5): PythonKnowledgeEntry[] {
  const queryTokens = [...new Set(knowledgeTokens(query))];
  if (!queryTokens.length) return [];

  const documents = PYTHON_KNOWLEDGE.map((entry) => ({ entry, ...knowledgeDocument(entry) }));
  const documentFrequency = new Map<string, number>();
  for (const document of documents) {
    for (const token of new Set(document.tokens)) {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    }
  }

  const averageLength = documents.reduce((sum, document) => sum + document.tokens.length, 0) / Math.max(1, documents.length);
  const k1 = 1.35;
  const b = 0.72;
  const ranked = documents.map((document) => {
    let score = 0;
    const documentLength = document.tokens.length;
    for (const token of queryTokens) {
      const df = documentFrequency.get(token) ?? 0;
      if (!df) continue;
      const idf = Math.log(1 + (documents.length - df + 0.5) / (df + 0.5));
      let tokenScore = 0;
      for (const field of document.fields) {
        const fieldTokens = knowledgeTokens(field.text);
        const termFrequency = fieldTokens.filter((candidate) => candidate === token).length;
        if (!termFrequency) continue;
        const lengthNorm = 1 - b + b * (documentLength / Math.max(1, averageLength));
        const bm25 = (termFrequency * (k1 + 1)) / (termFrequency + k1 * lengthNorm);
        tokenScore += idf * bm25 * field.weight;
      }
      score += tokenScore;
    }

    const normalizedQuery = query.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const normalizedTitle = document.entry.title.toLowerCase();
    if (normalizedQuery && normalizedTitle.includes(normalizedQuery)) score += 12;
    for (const phrase of document.entry.keywords) {
      const normalizedPhrase = phrase.toLowerCase();
      if (normalizedPhrase.length > 3 && normalizedQuery.includes(normalizedPhrase)) score += 5;
    }
    return { entry: document.entry, score };
  }).sort((left, right) => right.score - left.score || left.entry.title.localeCompare(right.entry.title));

  return ranked.filter((item) => item.score > 0).slice(0, Math.max(1, limit)).map((item) => item.entry);
}

export function formatKnowledge(entries: PythonKnowledgeEntry[]): string {
  return entries.map((entry) => [
    `### ${entry.category}: ${entry.title}`,
    `Definition: ${entry.definition}`,
    `Purpose: ${entry.purpose}`,
    `Problem solved: ${entry.problem}`,
    `How it works: ${entry.mechanism}`,
    `Syntax: ${entry.syntax}`,
    `Example:\n${entry.example}`,
    `Expected output: ${entry.expectedOutput}`,
    `Applications: ${entry.applications}`,
    `Common mistakes: ${entry.commonMistakes}`,
    `Related: ${entry.related}`,
    `Advanced detail: ${entry.advanced}`,
  ].join("\n")).join("\n\n").slice(0, 9000);
}
