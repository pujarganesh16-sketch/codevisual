export type AlgorithmId =
  | "linear-search" | "binary-search"
  | "bubble-sort" | "selection-sort" | "insertion-sort" | "merge-sort" | "quick-sort"
  | "euclidean-gcd" | "sieve-of-eratosthenes"
  | "fibonacci" | "breadth-first-search" | "depth-first-search" | "dijkstra";

export type AlgorithmCategory = "Searching" | "Sorting" | "Mathematics" | "Recursion & DP" | "Graphs";
export type FibonacciMode = "recursive" | "memoization" | "tabulation";

export interface Complexity {
  best: string;
  average: string;
  worst: string;
  space: string;
}

export interface LearningGuide {
  problem: string;
  why: string;
  logic: string;
  correctness: string;
  limitations: string;
  applications: string;
  example: string;
}

export interface AlgorithmDefinition {
  id: AlgorithmId;
  title: string;
  category: AlgorithmCategory;
  summary: string;
  complexity: Complexity;
  guide: LearningGuide;
  pythonCode: string;
}

export interface AlgorithmInput {
  values: number[];
  target: number;
  gcdA: number;
  gcdB: number;
  sieveLimit: number;
  fibonacciN: number;
  fibonacciMode: FibonacciMode;
  graphSpec: string;
  graphStart: string;
  graphDestination: string;
}

export interface OperationStats {
  comparisons: number;
  swaps: number;
  assignments: number;
  visitedVertices: number;
  recursiveCalls: number;
  distanceUpdates: number;
  divisions: number;
  eliminatedValues: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  weight: number;
}

export interface FibTreeNode {
  id: number;
  parentId: number | null;
  n: number;
  depth: number;
  status: "calling" | "done";
  value?: number;
  cacheHit?: boolean;
}

export type VisualState =
  | {
      type: "array";
      values: number[];
      active: number[];
      sorted: number[];
      low: number | null;
      high: number | null;
      mid: number | null;
      target: number | null;
      pivot: number | null;
      pivotIndex: number | null;
      keyIndex: number | null;
      range: [number, number] | null;
      resultIndex: number | null;
      auxiliary: number[];
    }
  | {
      type: "gcd";
      a: number;
      b: number;
      quotient: number | null;
      remainder: number | null;
      rows: Array<{ a: number; b: number; quotient: number; remainder: number }>;
      result: number | null;
    }
  | {
      type: "sieve";
      limit: number;
      primes: number[];
      eliminated: number[];
      currentPrime: number | null;
      currentMultiple: number | null;
    }
  | {
      type: "fibonacci";
      mode: FibonacciMode;
      n: number;
      tree: FibTreeNode[];
      memo: Record<string, number>;
      table: Array<number | null>;
      currentNodeId: number | null;
      result: number | null;
    }
  | {
      type: "graph";
      nodes: string[];
      edges: GraphEdge[];
      visited: string[];
      order: string[];
      queue: string[];
      stack: string[];
      currentVertex: string | null;
      currentEdge: [string, string] | null;
      distances: Record<string, number>;
      previous: Record<string, string | null>;
      priorityQueue: Array<{ node: string; distance: number }>;
      shortestPath: string[];
      destination: string;
    };

export interface AlgorithmStep {
  index: number;
  codeLine: number;
  message: string;
  explanation: string;
  variables: Record<string, string>;
  stats: OperationStats;
  state: VisualState;
}

export interface AlgorithmTrace {
  definition: AlgorithmDefinition;
  steps: AlgorithmStep[];
  result: string;
  inputSummary: string;
  /** Original array order, retained for stable visual identities during sorting. */
  initialArray: number[] | null;
}

/**
 * Copy only the mutable parts of a visual state. This keeps trace snapshots
 * isolated for deterministic backwards/forwards playback without paying the
 * generic structuredClone cost for the same small, known object shapes.
 */
function snapshotVisualState(state: VisualState): VisualState {
  switch (state.type) {
    case "array":
      return {
        ...state,
        values: [...state.values],
        active: [...state.active],
        sorted: [...state.sorted],
        range: state.range ? [state.range[0], state.range[1]] : null,
        auxiliary: [...state.auxiliary],
      };
    case "gcd":
      return { ...state, rows: state.rows.map((row) => ({ ...row })) };
    case "sieve":
      return { ...state, primes: [...state.primes], eliminated: [...state.eliminated] };
    case "fibonacci":
      return {
        ...state,
        tree: state.tree.map((node) => ({ ...node })),
        memo: { ...state.memo },
        table: [...state.table],
      };
    case "graph":
      return {
        ...state,
        nodes: [...state.nodes],
        edges: state.edges.map((edge) => ({ ...edge })),
        visited: [...state.visited],
        order: [...state.order],
        queue: [...state.queue],
        stack: [...state.stack],
        currentEdge: state.currentEdge ? [state.currentEdge[0], state.currentEdge[1]] : null,
        distances: { ...state.distances },
        previous: { ...state.previous },
        priorityQueue: state.priorityQueue.map((entry) => ({ ...entry })),
        shortestPath: [...state.shortestPath],
      };
  }
}

const arrayCode = {
  linear: `def linear_search(values, target):
    for index, value in enumerate(values):
        if value == target:
            return index
    return -1

result = linear_search(values, target)`,
  binary: `def binary_search(values, target):
    low, high = 0, len(values) - 1
    while low <= high:
        mid = (low + high) // 2
        if values[mid] == target:
            return mid
        if values[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1

result = binary_search(values, target)`,
  bubble: `def bubble_sort(values):
    n = len(values)
    for end in range(n - 1, 0, -1):
        swapped = False
        for index in range(end):
            if values[index] > values[index + 1]:
                values[index], values[index + 1] = values[index + 1], values[index]
                swapped = True
        if not swapped:
            break
    return values`,
  selection: `def selection_sort(values):
    n = len(values)
    for start in range(n):
        minimum = start
        for index in range(start + 1, n):
            if values[index] < values[minimum]:
                minimum = index
        if minimum != start:
            values[start], values[minimum] = values[minimum], values[start]
    return values`,
  insertion: `def insertion_sort(values):
    for index in range(1, len(values)):
        key = values[index]
        position = index - 1
        while position >= 0 and values[position] > key:
            values[position + 1] = values[position]
            position -= 1
        values[position + 1] = key
    return values`,
  merge: `def merge_sort(values):
    if len(values) <= 1:
        return values
    middle = len(values) // 2
    left = merge_sort(values[:middle])
    right = merge_sort(values[middle:])
    merged = []
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            merged.append(left[i])
            i += 1
        else:
            merged.append(right[j])
            j += 1
    merged.extend(left[i:])
    merged.extend(right[j:])
    return merged

result = merge_sort(values)`,
  quick: `def quick_sort(values):
    def partition(low, high):
        pivot = values[high]
        boundary = low - 1
        for index in range(low, high):
            if values[index] <= pivot:
                boundary += 1
                values[boundary], values[index] = values[index], values[boundary]
        values[boundary + 1], values[high] = values[high], values[boundary + 1]
        return boundary + 1

    def sort(low, high):
        if low < high:
            pivot_index = partition(low, high)
            sort(low, pivot_index - 1)
            sort(pivot_index + 1, high)

    sort(0, len(values) - 1)
    return values`,
};

const gcdCode = `def gcd(a, b):
    while b != 0:
        quotient = a // b
        remainder = a % b
        a, b = b, remainder
    return a

result = gcd(a, b)`;

const sieveCode = `def sieve_of_eratosthenes(limit):
    is_prime = [True] * (limit + 1)
    is_prime[0] = is_prime[1] = False
    prime = 2
    while prime * prime <= limit:
        if is_prime[prime]:
            for multiple in range(prime * prime, limit + 1, prime):
                is_prime[multiple] = False
        prime += 1
    return [n for n in range(2, limit + 1) if is_prime[n]]

primes = sieve_of_eratosthenes(limit)`;

const fibonacciCode: Record<FibonacciMode, string> = {
  recursive: `def fib(n):
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)

result = fib(n)`,
  memoization: `def fib(n, memo=None):
    if memo is None:
        memo = {}
    if n in memo:
        return memo[n]
    if n <= 1:
        memo[n] = n
        return n
    memo[n] = fib(n - 1, memo) + fib(n - 2, memo)
    return memo[n]

result = fib(n)`,
  tabulation: `def fib(n):
    if n <= 1:
        return n
    table = [0] * (n + 1)
    table[1] = 1
    for index in range(2, n + 1):
        table[index] = table[index - 1] + table[index - 2]
    return table[n]

result = fib(n)`,
};

const bfsCode = `from collections import deque

def bfs(graph, start):
    visited = {start}
    queue = deque([start])
    order = []
    while queue:
        node = queue.popleft()
        order.append(node)
        for neighbor in sorted(graph[node]):
            if neighbor not in visited:
                visited.add(neighbor)
                queue.append(neighbor)
    return order

result = bfs(graph, start)`;

const dfsCode = `def dfs(graph, start):
    visited = set()
    order = []

    def visit(node):
        visited.add(node)
        order.append(node)
        for neighbor in sorted(graph[node]):
            if neighbor not in visited:
                visit(neighbor)

    visit(start)
    return order

result = dfs(graph, start)`;

const dijkstraCode = `import heapq

def dijkstra(graph, start, destination):
    distances = {node: float("inf") for node in graph}
    distances[start] = 0
    previous = {node: None for node in graph}
    queue = [(0, start)]
    while queue:
        distance, node = heapq.heappop(queue)
        if distance > distances[node]:
            continue
        for neighbor, weight in sorted(graph[node]):
            candidate = distance + weight
            if candidate < distances[neighbor]:
                distances[neighbor] = candidate
                previous[neighbor] = node
                heapq.heappush(queue, (candidate, neighbor))
    path = []
    if distances[destination] < float("inf"):
        node = destination
        while node is not None:
            path.append(node)
            node = previous[node]
        path.reverse()
    return distances, previous, path

result = dijkstra(graph, start, destination)`;

const guide = (
  problem: string, why: string, logic: string, correctness: string,
  limitations: string, applications: string, example: string,
): LearningGuide => ({ problem, why, logic, correctness, limitations, applications, example });

export const ALGORITHMS: Record<AlgorithmId, AlgorithmDefinition> = {
  "linear-search": {
    id: "linear-search", title: "Linear Search", category: "Searching",
    summary: "Inspect items in order until the target is found or the collection ends.",
    complexity: { best: "O(1)", average: "O(n)", worst: "O(n)", space: "O(1)" },
    guide: guide(
      "Find the position of a target in a collection without requiring the data to be sorted.",
      "It works on unsorted data and is simple when collections are small or searched infrequently.",
      "Start at index zero, compare each value with the target, and stop at the first match.",
      "Every earlier position is checked and rejected before the algorithm moves on. If it reaches a match, that is the first matching index; if it reaches the end, no match exists.",
      "It may inspect every item, so it becomes expensive for large collections with repeated searches.",
      "Small lists, unsorted records, and one-off scans where building an index is not worthwhile.",
      "In [8, 3, 6, 1], searching for 6 checks 8, then 3, then finds 6 at index 2.",
    ), pythonCode: arrayCode.linear,
  },
  "binary-search": {
    id: "binary-search", title: "Binary Search", category: "Searching",
    summary: "Use the middle item to discard half of a sorted search interval each round.",
    complexity: { best: "O(1)", average: "O(log n)", worst: "O(log n)", space: "O(1)" },
    guide: guide(
      "Find a target in a sorted sequence while using far fewer comparisons than a full scan.",
      "Sorted data lets one comparison rule out an entire half of the remaining candidates.",
      "Track low and high boundaries, inspect the middle, and keep only the half that can contain the target.",
      "The sorted order guarantees that values on the discarded side cannot be the target. The interval shrinks until a match is found or becomes empty.",
      "The input must be sorted using the same ordering as the comparisons. It is not suitable for linked structures with slow random access.",
      "Searching sorted arrays, database indexes, and lookup tables.",
      "In [1, 3, 5, 7, 9, 11], target 9 is found by checking 5, then 9.",
    ), pythonCode: arrayCode.binary,
  },
  "bubble-sort": {
    id: "bubble-sort", title: "Bubble Sort", category: "Sorting",
    summary: "Swap adjacent out-of-order values; each pass places a maximum at the end.",
    complexity: { best: "O(n)", average: "O(n²)", worst: "O(n²)", space: "O(1)" },
    guide: guide(
      "Rearrange values into ascending order using adjacent comparisons.",
      "Its local, visible swaps make it a useful first model of sorting and ordering invariants.",
      "Compare neighbors from left to right and swap when the left value is larger. Repeat while a pass makes a swap.",
      "After each complete pass, the largest unsorted value has moved to its final position. When a pass makes no swaps, all adjacent pairs are ordered, so the whole array is sorted.",
      "Quadratic comparisons make it inefficient for large inputs; practical implementations rarely use it for general sorting.",
      "Teaching, tiny inputs, and checking whether a small sequence is already ordered.",
      "[4, 2, 3] becomes [2, 3, 4] after swapping 4 with 2, then 4 with 3.",
    ), pythonCode: arrayCode.bubble,
  },
  "selection-sort": {
    id: "selection-sort", title: "Selection Sort", category: "Sorting",
    summary: "Select the smallest value in the unsorted suffix and place it next.",
    complexity: { best: "O(n²)", average: "O(n²)", worst: "O(n²)", space: "O(1)" },
    guide: guide(
      "Sort an array by repeatedly selecting the smallest remaining element.",
      "It makes at most one swap per outer pass and has predictable comparison counts.",
      "Treat the prefix as sorted, scan the remaining suffix for its minimum, then swap that minimum into the first unsorted position.",
      "At each pass, the selected item is no larger than any item left in the suffix. Extending the sorted prefix preserves order and eventually covers the array.",
      "It still performs quadratic comparisons even on sorted data and is not stable in its usual swap form.",
      "Small arrays, teaching selection logic, and situations where writes are more expensive than comparisons.",
      "[4, 2, 3]: select 2 and place it first, then select 3; result [2, 3, 4].",
    ), pythonCode: arrayCode.selection,
  },
  "insertion-sort": {
    id: "insertion-sort", title: "Insertion Sort", category: "Sorting",
    summary: "Insert each next value into its correct position in an already-sorted prefix.",
    complexity: { best: "O(n)", average: "O(n²)", worst: "O(n²)", space: "O(1)" },
    guide: guide(
      "Build a sorted sequence one element at a time while preserving the order of equal values.",
      "It is adaptive: nearly sorted data requires few shifts, and small arrays are handled efficiently.",
      "Save the next key, shift larger prefix values one place right, then insert the key into the gap.",
      "Before each pass the prefix is sorted. Shifting only values greater than the key creates exactly the position where inserting it keeps that prefix sorted.",
      "Reverse-sorted large inputs require quadratic shifts; array insertion moves many values.",
      "Small or nearly sorted arrays, online sorting as values arrive, and the small-array phase of hybrid sorts.",
      "[3, 1, 2]: insert 1 before 3, then insert 2 between them to get [1, 2, 3].",
    ), pythonCode: arrayCode.insertion,
  },
  "merge-sort": {
    id: "merge-sort", title: "Merge Sort", category: "Sorting",
    summary: "Divide the array, sort each half recursively, and merge the ordered halves.",
    complexity: { best: "O(n log n)", average: "O(n log n)", worst: "O(n log n)", space: "O(n)" },
    guide: guide(
      "Sort large collections with predictable performance by combining smaller sorted sequences.",
      "Dividing a problem into halves reduces recursive subproblems; merging two sorted lists is linear.",
      "Split until each part has at most one element, then repeatedly merge the smallest front item from each half.",
      "A one-item sequence is sorted. Merging two sorted sequences chooses the smallest remaining front item each time, so it preserves sorted order and includes every value exactly once.",
      "The array implementation needs additional memory for merged results. Recursive calls add stack space.",
      "Stable sorting, external sorting of large files, and linked-list sorting.",
      "[4, 1, 3, 2] splits into [4, 1] and [3, 2], then merges to [1, 2, 3, 4].",
    ), pythonCode: arrayCode.merge,
  },
  "quick-sort": {
    id: "quick-sort", title: "Quick Sort", category: "Sorting",
    summary: "Partition around a pivot, then recursively sort the values on each side.",
    complexity: { best: "O(n log n)", average: "O(n log n)", worst: "O(n²)", space: "O(log n) avg; O(n) worst" },
    guide: guide(
      "Sort an array in place by partitioning it into smaller regions around pivots.",
      "It is typically fast in practice, has good cache behavior, and usually needs less auxiliary storage than merge sort.",
      "Choose the last value as pivot, move values less than or equal to it to the left, put the pivot between the two partitions, then recurse.",
      "After partitioning, every value left of the pivot is no greater and every value right is greater. Recursively sorting both sides therefore sorts the whole range.",
      "Poor pivot splits can create quadratic time and deep recursion. This educational implementation uses a deterministic last-element pivot, not a production introsort.",
      "In-memory array sorting and as a partitioning strategy in selection algorithms.",
      "[4, 2, 5, 1] with pivot 1 puts 1 first; the remaining range is sorted recursively.",
    ), pythonCode: arrayCode.quick,
  },
  "euclidean-gcd": {
    id: "euclidean-gcd", title: "Euclidean Algorithm (GCD)", category: "Mathematics",
    summary: "Repeatedly replace (a, b) with (b, a mod b) until the remainder is zero.",
    complexity: { best: "O(1)", average: "O(log min(a,b))", worst: "O(log min(a,b))", space: "O(1)" },
    guide: guide(
      "Find the greatest common divisor: the largest positive integer that divides both inputs.",
      "It avoids testing every possible divisor and remains efficient even for large integers.",
      "Divide a by b, then replace a with b and b with the remainder. Repeat until b is zero.",
      "The common divisors of a and b are exactly the common divisors of b and a mod b. Each nonzero remainder is smaller than the previous divisor, so the process terminates; the final a is the GCD.",
      "Inputs must be integers. This version accepts non-negative inputs and rejects the undefined pair (0, 0).",
      "Fraction reduction, modular arithmetic, cryptography, and ratio simplification.",
      "gcd(48, 18): 48 = 2×18 + 12; 18 = 1×12 + 6; 12 = 2×6 + 0. The GCD is 6.",
    ), pythonCode: gcdCode,
  },
  "sieve-of-eratosthenes": {
    id: "sieve-of-eratosthenes", title: "Sieve of Eratosthenes", category: "Mathematics",
    summary: "Find every prime up to a limit by crossing out multiples of each prime.",
    complexity: { best: "O(n log log n)", average: "O(n log log n)", worst: "O(n log log n)", space: "O(n)" },
    guide: guide(
      "Generate all prime numbers less than or equal to a chosen limit.",
      "Marking multiples avoids trial-dividing each candidate by many smaller numbers.",
      "Start at 2. If a number remains marked prime, cross out its multiples beginning at its square. Continue while p² is within the limit.",
      "Every composite number has a prime factor no larger than its square root, so it is crossed out when that factor is processed. Numbers still marked are therefore prime.",
      "It uses memory proportional to the limit and is best for generating many primes in a bounded range, not testing one huge integer.",
      "Prime tables, number-theory experiments, and preprocessing prime candidates for cryptographic research.",
      "Up to 15: process 2, cross out 4, 6, 8, 10, 12, 14; process 3, cross out 9, 15. Remaining values are prime.",
    ), pythonCode: sieveCode,
  },
  "fibonacci": {
    id: "fibonacci", title: "Fibonacci", category: "Recursion & DP",
    summary: "Compare plain recursion, memoization, and bottom-up tabulation for the same recurrence.",
    complexity: { best: "Depends on strategy", average: "Depends on strategy", worst: "See selected strategy", space: "See selected strategy" },
    guide: guide(
      "Compute F(n), where F(0)=0, F(1)=1, and F(n)=F(n−1)+F(n−2).",
      "The recurrence shows how recursive subproblems can repeat, motivating dynamic programming.",
      "Plain recursion expands both recursive calls. Memoization stores solved values. Tabulation fills a table from the two base cases upward.",
      "The recurrence defines each value from two earlier values. All three strategies use the same base cases and recurrence; they differ only in the order and reuse of computation.",
      "Plain recursion grows exponentially. Memoization uses a cache; tabulation stores the full table. Very large n also produces large integer values.",
      "Teaching recursion and dynamic programming, recurrence analysis, and workloads with overlapping subproblems.",
      "F(5)=F(4)+F(3)=3+2=5. Memoization computes each n once; tabulation builds 0, 1, 1, 2, 3, 5.",
    ), pythonCode: fibonacciCode.recursive,
  },
  "breadth-first-search": {
    id: "breadth-first-search", title: "Breadth-First Search (BFS)", category: "Graphs",
    summary: "Visit a graph layer by layer using a first-in, first-out queue.",
    complexity: { best: "O(V + E)", average: "O(V + E)", worst: "O(V + E)", space: "O(V)" },
    guide: guide(
      "Traverse all vertices reachable from a start vertex in an unweighted graph.",
      "BFS discovers vertices in increasing number of edges from the start and can find shortest paths in unweighted graphs.",
      "Mark the start as visited and enqueue it. Repeatedly dequeue a vertex and enqueue each unvisited neighbor.",
      "The queue processes vertices in discovery order. All vertices at distance d are processed before vertices at distance d+1, so first discovery gives a minimum-edge path length.",
      "It explores only the component reachable from the selected start. Large frontiers can use substantial memory; weighted shortest paths need another algorithm.",
      "Unweighted shortest paths, network broadcasting, level-order exploration, and connectivity checks.",
      "With A connected to B and C, BFS from A visits A first, then its neighbors B and C before deeper vertices.",
    ), pythonCode: bfsCode,
  },
  "depth-first-search": {
    id: "depth-first-search", title: "Depth-First Search (DFS)", category: "Graphs",
    summary: "Explore one path as far as possible before backtracking through recursion.",
    complexity: { best: "O(V + E)", average: "O(V + E)", worst: "O(V + E)", space: "O(V)" },
    guide: guide(
      "Traverse vertices reachable from a start vertex by following paths deeply before returning.",
      "DFS is a foundation for exploring connectivity, detecting cycles, and ordering graph dependencies.",
      "Mark the current vertex, visit it, then recursively explore each neighbor that has not been visited.",
      "The visited set prevents revisiting vertices in cycles. Each reachable vertex is entered once and each adjacency is examined, so the traversal completes without looping indefinitely.",
      "The traversal order depends on neighbor order. Recursive implementations can hit call-stack limits on very deep graphs.",
      "Maze and path exploration, cycle detection, connected components, and topological-sort foundations.",
      "From A, DFS follows the first unvisited neighbor and continues along that branch until it must backtrack.",
    ), pythonCode: dfsCode,
  },
  "dijkstra": {
    id: "dijkstra", title: "Dijkstra's Shortest Path", category: "Graphs",
    summary: "Use a min-priority queue to find shortest paths from one start in a non-negative weighted graph.",
    complexity: { best: "O((V + E) log V)", average: "O((V + E) log V)", worst: "O((V + E) log V)", space: "O(V + E)" },
    guide: guide(
      "Compute shortest-path distances from one source to every reachable vertex in a weighted graph.",
      "When edge weights are non-negative, it efficiently solves routing and cost-minimization problems.",
      "Initialize the source distance to zero and all others to infinity. Repeatedly extract the smallest tentative distance and relax each outgoing edge.",
      "With non-negative edge weights, once the smallest tentative distance is removed from the queue, no later path can improve it. Relaxation preserves the best discovered route to each neighbor.",
      "Negative edge weights are not supported. The result is for one source; all-pairs shortest paths require repeating or using another method.",
      "Road and network routing, packet paths, game maps, and minimum-cost state transitions.",
      "If A→B costs 4 and A→C costs 1 while C→B costs 2, Dijkstra improves B from 4 to 3 through C.",
    ), pythonCode: dijkstraCode,
  },
};

const emptyStats = (): OperationStats => ({
  comparisons: 0, swaps: 0, assignments: 0, visitedVertices: 0,
  recursiveCalls: 0, distanceUpdates: 0, divisions: 0, eliminatedValues: 0,
});

const formatVariables = (values: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(values).map(([key, value]) => [
    key,
    value === undefined ? "—" : value === null ? "None" : typeof value === "string" ? value :
      typeof value === "object" ? JSON.stringify(value) : String(value),
  ]));

function createGraph(spec: string, weighted: boolean): { nodes: string[]; edges: GraphEdge[]; adjacency: Map<string, Array<{ node: string; weight: number }>> } {
  const sections = spec.split("|");
  if (sections.length !== 2) throw new Error("Use graph format: A,B,C | A-B:4,B-C:2");
  const nodes = sections[0].split(",").map((part) => part.trim()).filter(Boolean);
  if (!nodes.length || nodes.length > 12 || new Set(nodes).size !== nodes.length || nodes.some((node) => !/^[A-Za-z][A-Za-z0-9_]{0,5}$/.test(node))) {
    throw new Error("List 1–12 unique node names (letters/numbers), before the | symbol.");
  }
  const nodeSet = new Set(nodes);
  const edges: GraphEdge[] = [];
  const edgeKeys = new Set<string>();
  const adjacency = new Map<string, Array<{ node: string; weight: number }>>(nodes.map((node) => [node, []]));
  const rawEdges = sections[1].split(",").map((part) => part.trim()).filter(Boolean);
  for (const raw of rawEdges) {
    const match = raw.match(/^([A-Za-z][A-Za-z0-9_]{0,5})\s*-\s*([A-Za-z][A-Za-z0-9_]{0,5})(?:\s*:\s*(-?\d+(?:\.\d+)?))?$/);
    if (!match) throw new Error(`Invalid edge "${raw}". Use A-B for BFS/DFS or A-B:weight for Dijkstra.`);
    const [, from, to, weightText] = match;
    if (!nodeSet.has(from) || !nodeSet.has(to)) throw new Error(`Edge ${from}-${to} references a node not listed before |.`);
    if (from === to) throw new Error("Self-loop edges are not supported in this learning graph.");
    const edgeKey = from < to ? `${from}|${to}` : `${to}|${from}`;
    if (edgeKeys.has(edgeKey)) throw new Error(`Duplicate edge ${from}-${to} is not supported.`);
    if (edges.length >= 66) throw new Error("A graph with at most 12 vertices can contain up to 66 distinct undirected edges.");
    edgeKeys.add(edgeKey);
    const weight = weightText === undefined ? 1 : Number(weightText);
    if (!Number.isFinite(weight)) throw new Error(`Invalid weight on edge ${raw}.`);
    if (weighted && weight < 0) throw new Error("Dijkstra's algorithm requires non-negative edge weights. Negative edges are rejected.");
    edges.push({ from, to, weight });
    adjacency.get(from)?.push({ node: to, weight });
    adjacency.get(to)?.push({ node: from, weight });
  }
  for (const list of adjacency.values()) list.sort((a, b) => a.node < b.node ? -1 : a.node > b.node ? 1 : 0);
  return { nodes, edges, adjacency };
}

export const DEFAULT_ALGORITHM_INPUT: AlgorithmInput = {
  values: [8, 3, 6, 1, 9, 2, 5], target: 6, gcdA: 48, gcdB: 18,
  sieveLimit: 30, fibonacciN: 6, fibonacciMode: "recursive",
  graphSpec: "A,B,C,D,E,F | A-B:4,A-C:2,B-C:1,B-D:5,C-D:8,C-E:10,D-E:2,D-F:6,E-F:3",
  graphStart: "A", graphDestination: "F",
};

export function createAlgorithmTrace(id: AlgorithmId, input: AlgorithmInput): AlgorithmTrace {
  const definition = id === "fibonacci"
    ? { ...ALGORITHMS[id], pythonCode: fibonacciCode[input.fibonacciMode] }
    : ALGORITHMS[id];
  const steps: AlgorithmStep[] = [];
  const stats = emptyStats();
  let result = "";
  let inputSummary: string;
  const pythonLineCount = definition.pythonCode.trimEnd().split("\n").length;

  const emit = (state: VisualState, codeLine: number, message: string, explanation: string, variables: Record<string, unknown>) => {
    if (!Number.isInteger(codeLine) || codeLine < 1 || codeLine > pythonLineCount) {
      throw new Error(`${id}: code line ${codeLine} is outside the ${pythonLineCount}-line Python implementation.`);
    }
    steps.push({
      index: steps.length,
      codeLine,
      message,
      explanation,
      variables: formatVariables(variables),
      stats: { ...stats },
      state: snapshotVisualState(state),
    });
  };

  if (["linear-search", "binary-search", "bubble-sort", "selection-sort", "insertion-sort", "merge-sort", "quick-sort"].includes(id)) {
    let values = [...input.values];
    if (values.length > 32 || values.some((value) => !Number.isSafeInteger(value))) {
      throw new Error("Use at most 32 whole-number values, each within the safe integer range.");
    }
    const state: Extract<VisualState, { type: "array" }> = {
      type: "array", values: [...values], active: [], sorted: [], low: null, high: null,
      mid: null, target: null, pivot: null, pivotIndex: null, keyIndex: null, range: null, resultIndex: null, auxiliary: [],
    };
    const emitArray = (line: number, message: string, explanation: string, variables: Record<string, unknown>) =>
      emit(state, line, message, explanation, variables);

    if (id === "linear-search" || id === "binary-search") {
      if (!Number.isSafeInteger(input.target)) throw new Error("Enter a valid whole-number search target.");
      if (id === "binary-search" && values.some((value, index) => index > 0 && values[index - 1] > value)) {
        throw new Error("Binary Search requires an ascending sorted array. Sort your input first.");
      }
      state.target = input.target;
      inputSummary = `[${values.join(", ")}] · target ${input.target}`;
      if (id === "linear-search") {
        emitArray(1, "Begin at the first item.", "The loop will inspect values in their original order. No sorting is required.", { values, target: input.target, index: 0 });
        for (let index = 0; index < values.length; index++) {
          state.active = [index];
          emitArray(2, `Read index ${index}: ${values[index]}.`, "enumerate supplies both the current index and value, so the algorithm checks one element at a time.", { index, value: values[index], target: input.target });
          stats.comparisons++;
          emitArray(3, `Compare ${values[index]} with target ${input.target}.`, "This equality test is the only comparison needed for each candidate.", { index, value: values[index], target: input.target, match: values[index] === input.target });
          if (values[index] === input.target) {
            state.resultIndex = index;
            state.sorted = [index];
            emitArray(4, `Found ${input.target} at index ${index}.`, "The function returns immediately on the first match.", { index, result: index, target: input.target });
            result = `Found ${input.target} at index ${index}.`;
            break;
          }
        }
        if (state.resultIndex === null) {
          state.active = [];
          emitArray(5, `Target ${input.target} was not found.`, "The loop finished without returning an index, so the function returns -1.", { result: -1, target: input.target });
          result = `${input.target} was not found.`;
        }
      } else {
        let low = 0;
        let high = values.length - 1;
        state.low = low; state.high = high; state.range = low <= high ? [low, high] : null;
        emitArray(2, "Set the initial search interval.", "low and high include every possible index. The input is already validated as sorted.", { low, high, target: input.target });
        while (true) {
          const hasCandidates = low <= high;
          emitArray(3, hasCandidates ? `Check the active interval ${low}–${high}.` : "The search interval is empty; stop.", "The loop continues while low is no greater than high. Once low crosses high, no candidate index remains.", { low, high, hasCandidates });
          if (!hasCandidates) break;
          const mid = Math.floor((low + high) / 2);
          state.low = low; state.high = high; state.mid = mid; state.active = [mid]; state.range = [low, high];
          emitArray(4, `Choose middle index ${mid}.`, "The midpoint divides the remaining interval into a left and right half.", { low, high, mid, middleValue: values[mid], target: input.target });
          stats.comparisons++;
          emitArray(5, `Compare ${values[mid]} with ${input.target}.`, "If they are equal, the search is complete. Otherwise sorted order tells us which half cannot contain the target.", { low, high, mid, value: values[mid], target: input.target });
          if (values[mid] === input.target) {
            state.resultIndex = mid; state.sorted = [mid];
            emitArray(6, `Found ${input.target} at index ${mid}.`, "The middle value matches, so return its index.", { low, high, mid, result: mid });
            result = `Found ${input.target} at index ${mid}.`;
            break;
          }
          stats.comparisons++;
          emitArray(7, `Check whether ${values[mid]} is less than ${input.target}.`, "The equality test failed. This ordering test determines which half can be discarded.", { low, high, mid, midpointValue: values[mid], target: input.target });
          if (values[mid] < input.target) {
            const discardedFrom = low;
            const discardedThrough = mid;
            low = mid + 1;
            state.low = low;
            state.range = low <= high ? [low, high] : null;
            emitArray(8, `Discard indices ${discardedFrom} through ${discardedThrough}.`, "The middle value is too small. Every value at or to its left is also too small, so the remaining search interval begins at mid + 1.", { low, high, mid, midpointValue: values[mid], remainingRange: state.range });
          } else {
            const discardedFrom = mid;
            const discardedThrough = high;
            high = mid - 1;
            state.high = high;
            state.range = low <= high ? [low, high] : null;
            emitArray(10, `Discard indices ${discardedFrom} through ${discardedThrough}.`, "The middle value is too large. Every value at or to its right is also too large, so the remaining search interval ends at mid - 1.", { low, high, mid, midpointValue: values[mid], remainingRange: state.range });
          }
        }
        if (state.resultIndex === null) {
          state.active = []; state.range = null;
          emitArray(11, `Target ${input.target} was not found.`, "low has crossed high, so no candidate indices remain.", { low, high, result: -1 });
          result = `${input.target} was not found.`;
        }
      }
    } else {
      inputSummary = `[${values.join(", ")}]`;
      emitArray(1, "Start with a copy of the input array.", "The trace keeps a snapshot after every meaningful operation. The Python function mutates and returns the list.", { values: values.join(", ") });
      if (id === "bubble-sort") {
        for (let end = values.length - 1; end > 0; end--) {
          let swapped = false;
          for (let index = 0; index < end; index++) {
            state.active = [index, index + 1];
            stats.comparisons++;
            emitArray(6, `Compare ${values[index]} and ${values[index + 1]}.`, "Adjacent values are compared. The right side of each completed pass contains its final maximum values.", { end, index, left: values[index], right: values[index + 1], swapped });
            if (values[index] > values[index + 1]) {
              [values[index], values[index + 1]] = [values[index + 1], values[index]];
              stats.swaps++; stats.assignments += 2; swapped = true;
              state.values = [...values];
              emitArray(7, `Swap positions ${index} and ${index + 1}.`, "The larger neighbor moves one position to the right. This is an actual swap in the Python code.", { end, index, left: values[index], right: values[index + 1], swapped });
              emitArray(8, "Set swapped = True.", "This flag records that the pass changed the array, so another pass may be necessary.", { end, index, swapped });
            }
          }
          state.sorted = Array.from({ length: values.length - end }, (_, i) => end + i);
          if (!swapped) {
            state.sorted = values.map((_, index) => index);
            emitArray(9, "Check the early-exit condition: swapped is False.", "Every adjacent pair was already ordered. The early-exit condition proves the entire list is sorted.", { end, swapped });
            emitArray(10, "Break out of the outer loop.", "No further pass can change the array, so sorting is complete.", { end, swapped });
            break;
          }
        }
      } else if (id === "selection-sort") {
        for (let start = 0; start < values.length; start++) {
          let minimum = start;
          state.active = [minimum];
          emitArray(4, `Begin pass ${start + 1} with index ${start} as the minimum.`, "The unsorted suffix begins at start. Until a smaller value is found, the first suffix value is the current minimum.", { start, minimum });
          for (let index = start + 1; index < values.length; index++) {
            state.active = [minimum, index]; stats.comparisons++;
            emitArray(6, `Compare ${values[index]} with current minimum ${values[minimum]}.`, "Each remaining value is checked against the smallest value seen so far in this suffix.", { start, index, minimum, candidate: values[index], minimumValue: values[minimum] });
            if (values[index] < values[minimum]) {
              minimum = index; state.active = [minimum];
              emitArray(7, `New minimum: ${values[minimum]} at index ${minimum}.`, "The scan has found a smaller candidate, so remember its index for the end-of-pass swap.", { start, index, minimum, minimumValue: values[minimum] });
            }
          }
          if (minimum !== start) {
            [values[start], values[minimum]] = [values[minimum], values[start]];
            stats.swaps++; stats.assignments += 2; state.values = [...values]; state.active = [start, minimum];
            emitArray(9, `Place ${values[start]} into position ${start}.`, "The smallest suffix value moves to the first unsorted position, extending the sorted prefix by one.", { start, minimum, placed: values[start] });
          }
          state.sorted = Array.from({ length: start + 1 }, (_, i) => i);
        }
      } else if (id === "insertion-sort") {
        state.sorted = values.length ? [0] : [];
        for (let index = 1; index < values.length; index++) {
          const key = values[index]; let position = index - 1;
          state.keyIndex = index; state.active = [index];
          emitArray(3, `Take ${key} as the key.`, "The prefix before index is already sorted. Save this value while larger prefix items shift right.", { index, key, position });
          while (position >= 0) {
            stats.comparisons++;
            state.active = [position, position + 1];
            emitArray(5, `Compare ${values[position]} with key ${key}.`, "Check the rightmost value in the sorted prefix. Shift it only when it is greater than the key.", { index, key, position, candidate: values[position] });
            if (values[position] <= key) break;
            values[position + 1] = values[position]; stats.assignments++;
            state.values = [...values];
            emitArray(6, `Shift ${values[position]} one place right.`, "The gap moves left by one. Values smaller than or equal to the key remain before it.", { index, key, position, movedValue: values[position] });
            position--;
            emitArray(7, `Move the insertion position left to ${position}.`, "The next comparison checks the preceding value in the sorted prefix.", { index, key, position });
          }
          values[position + 1] = key; stats.assignments++; state.values = [...values];
          state.active = [position + 1]; state.keyIndex = position + 1;
          state.sorted = Array.from({ length: index + 1 }, (_, i) => i);
          emitArray(8, `Insert ${key} at index ${position + 1}.`, "The saved key fills the gap. The prefix from index zero through this position is sorted again.", { index, key, position, insertedAt: position + 1 });
        }
      } else if (id === "merge-sort") {
        const working = [...values];
        const mergeSort = (low: number, high: number): number[] => {
          stats.recursiveCalls++;
          emitArray(2, `Check the length of range ${low}–${high - 1}.`, "A range containing zero or one value is already sorted and forms the recursion base case.", { low, high, length: high - low });
          if (high - low <= 1) {
            if (high - low === 1) state.sorted = Array.from(new Set([...state.sorted, low]));
            emitArray(3, `Return the base range [${working.slice(low, high).join(", ")}].`, "A single value needs no sorting, so it can be returned directly.", { low, high, values: working.slice(low, high).join(", ") });
            return working.slice(low, high);
          }
          const middle = Math.floor((low + high) / 2);
          state.range = [low, high - 1]; state.active = [middle];
          emitArray(4, `Split range ${low}–${high - 1} at ${middle}.`, "The recursive call divides the current slice into two smaller slices. Each slice is processed independently.", { low, middle, high });
          state.range = [low, middle - 1];
          emitArray(5, `Recursively sort the left range ${low}–${middle - 1}.`, "The left recursive call returns a sorted copy of the left slice.", { low, middle, high, side: "left" });
          const left = mergeSort(low, middle);
          state.range = [middle, high - 1];
          emitArray(6, `Recursively sort the right range ${middle}–${high - 1}.`, "The right recursive call returns a sorted copy of the right slice.", { low, middle, high, side: "right" });
          const right = mergeSort(middle, high);
          state.range = [low, high - 1];
          const merged: number[] = []; let i = 0; let j = 0;
          state.auxiliary = [];
          while (i < left.length && j < right.length) {
            stats.comparisons++;
            emitArray(10, `Compare ${left[i]} and ${right[j]}.`, "Both halves are already sorted. Choosing the smaller front value preserves order in the merged range.", { left: left.join(", "), right: right.join(", "), i, j, leftValue: left[i], rightValue: right[j], low, high });
            if (left[i] <= right[j]) {
              merged.push(left[i]); state.auxiliary = [...merged]; stats.assignments++;
              emitArray(11, `Append ${left[i]} from the left half.`, "The left front is no greater than the right front, so it is the next smallest output value.", { chosen: left[i], i, j, merged: merged.join(", ") });
              i++; stats.assignments++;
              emitArray(12, "Advance the left pointer.", "The next comparison uses the next unmerged value from the left half.", { i, j, merged: merged.join(", ") });
            } else {
              merged.push(right[j]); state.auxiliary = [...merged]; stats.assignments++;
              emitArray(14, `Append ${right[j]} from the right half.`, "The right front is smaller, so it is the next output value.", { chosen: right[j], i, j, merged: merged.join(", ") });
              j++; stats.assignments++;
              emitArray(15, "Advance the right pointer.", "The next comparison uses the next unmerged value from the right half.", { i, j, merged: merged.join(", ") });
            }
          }
          const leftTail = left.slice(i);
          const rightTail = right.slice(j);
          merged.push(...leftTail); state.auxiliary = [...merged]; stats.assignments += leftTail.length;
          emitArray(16, `Append the remaining left values: [${leftTail.join(", ")}].`, "When the right half is exhausted, the remaining left values are already in sorted order.", { low, high, leftTail: leftTail.join(", "), merged: merged.join(", ") });
          merged.push(...rightTail); state.auxiliary = [...merged]; stats.assignments += rightTail.length;
          emitArray(17, `Append the remaining right values: [${rightTail.join(", ")}].`, "When the left half is exhausted, append the remaining ordered right values.", { low, high, rightTail: rightTail.join(", "), merged: merged.join(", ") });
          for (let offset = 0; offset < merged.length; offset++) working[low + offset] = merged[offset];
          state.values = [...working]; state.range = [low, high - 1]; state.active = Array.from({ length: high - low }, (_, offset) => low + offset);
          state.sorted = [...new Set([...state.sorted.filter((index) => index < low || index >= high), ...Array.from({ length: high - low }, (_, offset) => low + offset)])];
          emitArray(18, `Return merged range ${low}–${high - 1}: [${merged.join(", ")}].`, "The completed sorted sequence is returned to the parent call.", { low, high, merged: merged.join(", ") });
          return merged;
        };
        mergeSort(0, values.length);
        values = [...working];
        state.values = [...working]; state.sorted = values.map((_, index) => index);
      } else {
        const sort = (low: number, high: number): void => {
          stats.recursiveCalls++;
          if (low >= high) return;
          const pivot = values[high]; let boundary = low - 1;
          state.pivot = pivot; state.pivotIndex = high; state.range = [low, high];
          emitArray(3, `Choose ${pivot} as pivot for ${low}–${high}.`, "This implementation chooses the final value in the current range as the pivot.", { low, high, pivot });
          emitArray(4, `Initialize boundary = ${boundary}.`, "The boundary starts immediately before the range; qualifying values extend the left partition.", { low, high, pivot, boundary });
          for (let index = low; index < high; index++) {
            stats.comparisons++; state.active = [index, high];
            emitArray(6, `Compare ${values[index]} with pivot ${pivot}.`, "Values no greater than the pivot belong in the left partition. Larger values stay to its right.", { low, high, index, pivot, value: values[index], boundary });
            if (values[index] <= pivot) {
              boundary++;
              emitArray(7, `Advance the left boundary to ${boundary}.`, "This expands the region containing values no greater than the pivot.", { low, high, index, boundary, pivot });
              [values[boundary], values[index]] = [values[index], values[boundary]];
              if (boundary !== index) stats.swaps++;
              stats.assignments += 2; state.values = [...values];
              emitArray(8, `Place ${values[boundary]} inside the left partition.`, "The tuple assignment positions this value at the expanded boundary. A self-assignment is possible when the value is already in place.", { low, high, index, boundary, pivot });
            }
          }
          const pivotIndex = boundary + 1;
          [values[pivotIndex], values[high]] = [values[high], values[pivotIndex]];
          if (pivotIndex !== high) stats.swaps++;
          stats.assignments += 2; state.values = [...values];
          state.active = [pivotIndex]; state.pivotIndex = pivotIndex; state.sorted = [...state.sorted, pivotIndex];
          emitArray(9, `Place pivot ${pivot} at its final index ${pivotIndex}.`, "All left values are no greater and all right values are greater. This pivot will not move again.", { low, high, pivot, pivotIndex });
          emitArray(10, `Return pivot index ${pivotIndex}.`, "The partition function gives the recursive sorter the pivot's final location.", { low, high, pivot, pivotIndex });
          emitArray(14, `Partition range ${low}–${high}.`, "The pivot index divides this range into two independent subranges.", { low, high, pivotIndex });
          emitArray(15, `Sort left range ${low}–${pivotIndex - 1}.`, "All values in this subrange must be placed before the pivot.", { low, high, pivotIndex });
          sort(low, pivotIndex - 1);
          emitArray(16, `Sort right range ${pivotIndex + 1}–${high}.`, "All values in this subrange must be placed after the pivot.", { low, high, pivotIndex });
          sort(pivotIndex + 1, high);
        };
        sort(0, values.length - 1);
        state.values = [...values]; state.sorted = values.map((_, index) => index);
      }
      state.active = []; state.pivot = null; state.pivotIndex = null; state.keyIndex = null; state.range = null;
      state.values = [...values]; state.sorted = values.map((_, index) => index);
      emitArray(definition.pythonCode.split("\n").length, "Sorting is complete.", "The final array is in ascending order. The visual trace preserves each comparison, movement, split, or merge that produced it.", { result: values.join(", ") });
      result = `[${state.values.join(", ")}]`;
    }
  } else if (id === "euclidean-gcd") {
    const a0 = input.gcdA; const b0 = input.gcdB;
    if (a0 < 0 || b0 < 0 || !Number.isSafeInteger(a0) || !Number.isSafeInteger(b0) || (a0 === 0 && b0 === 0)) throw new Error("Enter two non-negative safe integers; they cannot both be zero.");
    const state: Extract<VisualState, { type: "gcd" }> = { type: "gcd", a: a0, b: b0, quotient: null, remainder: null, rows: [], result: null };
    let a = a0; let b = b0; inputSummary = `a = ${a0}, b = ${b0}`;
    emit(state, 1, "Start with the two non-negative integers.", "The algorithm preserves the greatest common divisor while reducing the second value.", { a, b });
    while (true) {
      state.quotient = null; state.remainder = null;
      const hasDivisor = b !== 0;
      stats.comparisons++;
      emit(state, 2, hasDivisor ? `Check b = ${b}: continue.` : "Check b = 0: the loop terminates.", "The loop repeats only while the second value is nonzero. Each nonzero remainder is smaller than the previous divisor.", { a, b, condition: hasDivisor });
      if (!hasDivisor) break;
      const quotient = Math.floor(a / b);
      state.a = a; state.b = b; state.quotient = quotient;
      stats.divisions++; stats.assignments++;
      emit(state, 3, `${a} // ${b} = ${quotient}.`, "Integer division calculates the whole-number quotient before the remainder is computed.", { a, b, quotient });
      const remainder = a % b;
      state.remainder = remainder; stats.divisions++; stats.assignments++;
      state.rows.push({ a, b, quotient, remainder });
      emit(state, 4, `${a} % ${b} = ${remainder}; so ${a} = ${b} × ${quotient} + ${remainder}.`, "The remainder is what is left after quotient groups of b. The common divisors of (a, b) are exactly those of (b, remainder).", { a, b, quotient, remainder });
      a = b; b = remainder; state.a = a; state.b = b; stats.assignments += 2;
      emit(state, 5, `Replace the pair with (${a}, ${b}).`, "The new second value is strictly smaller than the previous divisor whenever it is nonzero, so the process must terminate.", { a, b });
    }
    state.result = a;
    emit(state, 6, `The GCD is ${a}.`, "The second value is zero. Every common divisor is now a divisor of a, so a is the greatest common divisor.", { a, b, result: a });
    result = `GCD(${a0}, ${b0}) = ${a}`;
  } else if (id === "sieve-of-eratosthenes") {
    const limit = input.sieveLimit;
    if (!Number.isInteger(limit) || limit < 2 || limit > 100) throw new Error("Choose a whole-number limit from 2 to 100.");
    const composite = Array(limit + 1).fill(false) as boolean[];
    const state: Extract<VisualState, { type: "sieve" }> = { type: "sieve", limit, primes: [], eliminated: [], currentPrime: null, currentMultiple: null };
    inputSummary = `All integers from 2 through ${limit}`;
    emit(state, 2, `Create a number grid from 2 to ${limit}.`, "Each number begins as a possible prime. We will cross out composite numbers using their prime factors.", { limit });
    emit(state, 3, "Mark 0 and 1 as not prime.", "Neither zero nor one is a prime number, so both are excluded before the sieve begins.", { excluded: "0, 1" });
    let prime = 2;
    state.currentPrime = prime;
    emit(state, 4, "Start the first candidate at 2.", "Two is the smallest prime and begins the outer loop.", { prime });
    while (true) {
      const withinBoundary = prime * prime <= limit;
      state.currentPrime = prime;
      emit(state, 5, withinBoundary ? `Check ${prime}² = ${prime * prime} ≤ ${limit}: continue.` : `Check ${prime}² = ${prime * prime} > ${limit}: stop.`, "The outer loop continues only while prime squared is no greater than the limit. The final false check ends the sieve.", { prime, square: prime * prime, limit, withinBoundary });
      if (!withinBoundary) break;
      stats.comparisons++;
      emit(state, 6, `Check whether ${prime} is still marked prime.`, "Only values not crossed out are used to eliminate their multiples.", { prime, isPrime: !composite[prime] });
      if (!composite[prime]) {
        for (let multiple = prime * prime; multiple <= limit; multiple += prime) {
          emit(state, 7, `Visit multiple ${multiple} in the inner loop.`, "The inner loop advances in steps of the current prime, starting at its square.", { prime, multiple, limit });
          const wasAlreadyComposite = composite[multiple];
          composite[multiple] = true;
          state.currentMultiple = multiple;
          stats.assignments++;
          if (!wasAlreadyComposite) {
            state.eliminated = state.eliminated.concat(multiple);
            stats.eliminatedValues++;
          }
          emit(state, 8, wasAlreadyComposite ? `Confirm ${multiple} remains crossed out.` : `Cross out ${multiple}, a multiple of ${prime}.`, wasAlreadyComposite ? "This multiple was already marked by a smaller prime. The Python assignment still executes, while the unique eliminated-values counter does not double-count it." : "Start at p squared because smaller multiples already have a smaller prime factor and were handled earlier.", { prime, multiple, limit, alreadyComposite: wasAlreadyComposite });
        }
      }
      state.primes = Array.from({ length: Math.max(0, limit - 1) }, (_, index) => index + 2).filter((value) => !composite[value]);
      prime++;
      state.currentPrime = prime; state.currentMultiple = null;
      emit(state, 9, `Advance the candidate to ${prime}.`, "Increment the candidate before checking the outer-loop condition again.", { prime, limit });
    }
    state.currentPrime = null; state.currentMultiple = null;
    state.primes = Array.from({ length: limit - 1 }, (_, index) => index + 2).filter((value) => !composite[value]);
    emit(state, 10, `The remaining numbers are prime: ${state.primes.join(", ")}.`, "Every composite number up to the limit has a prime factor no larger than its square root, so it has been crossed out.", { primes: state.primes.join(", "), count: state.primes.length });
    result = state.primes.join(", ");
  } else if (id === "fibonacci") {
    const n = input.fibonacciN; const mode = input.fibonacciMode;
    const max = mode === "recursive" ? 8 : 40;
    if (!Number.isInteger(n) || n < 0 || n > max) throw new Error(`Choose n from 0 to ${max} for ${mode === "recursive" ? "plain recursion" : mode}. Plain recursion is capped because its call tree grows exponentially.`);
    const state: Extract<VisualState, { type: "fibonacci" }> = { type: "fibonacci", mode, n, tree: [], memo: {}, table: Array(n + 1).fill(null) as Array<number | null>, currentNodeId: null, result: null };
    inputSummary = `F(${n}) · ${mode}`;
    if (mode === "recursive" || mode === "memoization") {
      let nextId = 1;
      const tree: FibTreeNode[] = [];
      const calculate = (value: number, parentId: number | null, depth: number): number => {
        const idNow = nextId++;
        const node: FibTreeNode = { id: idNow, parentId, n: value, depth, status: "calling" };
        tree.push(node); state.tree = [...tree]; state.currentNodeId = idNow; stats.recursiveCalls++;
        emit(state, 1, `Call fib(${value}).`, "A recursive call creates a new subproblem. The tree makes repeated subproblems visible.", { n: value, callId: idNow, parentId, depth, memoSize: Object.keys(state.memo).length });
        if (mode === "memoization") {
          emit(state, 2, "Check whether the memo dictionary needs initialization.", "Only the first call receives None; child calls reuse the same dictionary.", { n: value, memoProvided: parentId !== null });
          if (parentId === null) emit(state, 3, "Create an empty memo dictionary.", "This shared dictionary stores solved subproblems for later calls.", { memo: "{}" });
          emit(state, 4, `Check whether F(${value}) is already cached.`, "Memoization reuses a stored result instead of expanding the same subproblem again.", { n: value, cached: Object.prototype.hasOwnProperty.call(state.memo, value), memo: JSON.stringify(state.memo) });
          if (Object.prototype.hasOwnProperty.call(state.memo, value)) {
            node.status = "done"; node.value = state.memo[value]; node.cacheHit = true; state.tree = [...tree]; state.currentNodeId = idNow;
            emit(state, 5, `Reuse cached F(${value}) = ${node.value}.`, "The cached answer is returned immediately, so no child calls are needed.", { n: value, result: node.value, cacheHit: true });
            return node.value;
          }
        }
        const baseLine = mode === "recursive" ? 2 : 6;
        emit(state, baseLine, `Check the base case for n = ${value}.`, "F(0)=0 and F(1)=1. These are the stopping conditions that anchor the recurrence.", { n: value, baseCase: value <= 1 });
        if (value <= 1) {
          node.status = "done"; node.value = value; state.tree = [...tree]; state.currentNodeId = idNow;
          if (mode === "memoization") {
            state.memo[String(value)] = value;
            emit(state, 7, `Cache the base value F(${value}) = ${value}.`, "Memoization stores base results too, so later requests for zero or one can reuse them.", { n: value, memo: JSON.stringify(state.memo) });
          }
          emit(state, mode === "recursive" ? 3 : 8, `Return ${value} from the base case.`, "No further recursive calls are necessary for zero or one.", { n: value, result: value });
          return value;
        }
        const left = calculate(value - 1, idNow, depth + 1);
        const right = calculate(value - 2, idNow, depth + 1);
        const total = left + right;
        if (mode === "memoization") {
          state.memo[String(value)] = total;
          emit(state, 9, `Store F(${value}) = ${left} + ${right} = ${total}.`, "Both subproblems are solved. Save their sum so later calls can reuse it.", { n: value, left, right, result: total, memo: JSON.stringify(state.memo) });
        } else {
          emit(state, 4, `Add ${left} + ${right} to obtain ${total}.`, "The recurrence combines the two child results to calculate the parent value.", { n: value, left, right, result: total });
        }
        node.status = "done"; node.value = total; state.tree = [...tree]; state.currentNodeId = idNow;
        emit(state, mode === "recursive" ? 4 : 10, `Return F(${value}) = ${total}.`, "The completed value flows back to the caller. Every internal node is the sum of its two children.", { n: value, result: total, callId: idNow });
        return total;
      };
      state.memo = {};
      const answer = calculate(n, null, 0);
      state.result = answer; state.currentNodeId = null;
      emit(state, mode === "recursive" ? 6 : 12, `F(${n}) = ${answer}.`, mode === "recursive" ? "The full call tree finishes, including repeated calculations." : "The final answer is returned after each distinct subproblem has been cached.", { n, result: answer, recursiveCalls: stats.recursiveCalls, memoEntries: Object.keys(state.memo).length });
      result = `F(${n}) = ${answer}`;
    } else {
      emit(state, 2, `Check the base case for n = ${n}.`, "The first two Fibonacci values provide the foundation for the table.", { n });
      if (n <= 1) {
        state.result = n;
        emit(state, 3, `Return ${n} from the base case.`, "The base case is already the answer, so the table loop is not needed.", { n, result: n });
      } else {
        state.table = Array(n + 1).fill(0) as Array<number | null>;
        emit(state, 4, "Create the table filled with zeros.", "The Python list multiplication initializes every position to zero; later entries are overwritten with their Fibonacci values from left to right.", { table: JSON.stringify(state.table) });
        state.table[1] = 1;
        emit(state, 5, "Set table[1] = 1.", "F(1) is the second base value.", { index: 1, value: 1, table: JSON.stringify(state.table) });
        for (let index = 2; index <= n; index++) {
          state.table[index] = (state.table[index - 1] ?? 0) + (state.table[index - 2] ?? 0);
          stats.assignments++;
          emit(state, 7, `Set table[${index}] = ${state.table[index - 1]} + ${state.table[index - 2]} = ${state.table[index]}.`, "The loop builds each answer from the two previously completed table entries. No recursive calls are needed.", { index, previous: state.table[index - 1], beforePrevious: state.table[index - 2], value: state.table[index], table: JSON.stringify(state.table) });
        }
        state.result = state.table[n];
      }
      if (n > 1) {
        emit(state, 8, `Return F(${n}) = ${state.result}.`, "The answer is already stored at table[n]. The table shows every value computed from left to right.", { n, result: state.result, table: JSON.stringify(state.table) });
      }
      emit(state, 10, `Assign the returned value to result: ${state.result}.`, "The caller receives the Fibonacci value produced by the function.", { n, result: state.result });
      result = `F(${n}) = ${state.result}`;
    }
  } else {
    const parsed = createGraph(input.graphSpec, id === "dijkstra");
    const { nodes, edges, adjacency } = parsed;
    const start = input.graphStart.trim(); const destination = input.graphDestination.trim();
    if (!nodes.includes(start)) throw new Error(`Start vertex ${start || "(empty)"} is not in the graph.`);
    if (id === "dijkstra" && !nodes.includes(destination)) throw new Error(`Destination ${destination || "(empty)"} is not in the graph.`);
    const state: Extract<VisualState, { type: "graph" }> = {
      type: "graph", nodes, edges, visited: [], order: [], queue: [], stack: [], currentVertex: null,
      currentEdge: null, distances: {}, previous: {}, priorityQueue: [], shortestPath: [], destination,
    };
    inputSummary = `Start: ${start}${id === "dijkstra" ? ` · destination: ${destination}` : ""} · ${nodes.length} vertices, ${edges.length} edges`;
    if (id === "breadth-first-search") {
      const queue = [start]; const visited = new Set([start]); state.queue = [...queue]; state.visited = [...visited];
      stats.visitedVertices++;
      emit(state, 4, `Mark ${start} as visited.`, "Mark the start before placing it in the queue so a cycle cannot enqueue it again.", { start, visited: [...visited].join(", ") });
      emit(state, 5, `Initialize the queue with ${start}.`, "The start is now waiting at the front of the FIFO queue.", { start, queue: queue.join(" → "), visited: [...visited].join(", ") });
      while (queue.length) {
        emit(state, 7, `Check the queue: ${queue.length} vertex${queue.length === 1 ? "" : "es"} waiting.`, "BFS continues while the FIFO queue is not empty.", { queue: queue.join(" → ") });
        const node = queue.shift() as string; state.queue = [...queue]; state.currentVertex = node; state.currentEdge = null;
        emit(state, 8, `Dequeue ${node}.`, "The earliest discovered vertex is processed first. This FIFO order is what produces breadth-first layers.", { node, queue: queue.join(" → ") || "empty" });
        state.order.push(node);
        emit(state, 9, `Visit ${node}.`, "Record this vertex in traversal order before exploring its neighbors.", { node, order: state.order.join(" → ") });
        for (const edge of adjacency.get(node) ?? []) {
          const neighbor = edge.node; state.currentEdge = [node, neighbor];
          emit(state, 10, `Inspect edge ${node}–${neighbor}.`, "The adjacency list provides the neighbors of the current vertex. Neighbor order is alphabetical for a reproducible trace.", { node, neighbor, queue: queue.join(" → ") || "empty" });
          stats.comparisons++;
          emit(state, 11, `Check whether ${neighbor} was visited.`, "An already visited neighbor is skipped, avoiding cycles and duplicate queue entries.", { neighbor, visited: visited.has(neighbor) });
          if (!visited.has(neighbor)) {
            visited.add(neighbor); state.visited = [...visited]; stats.visitedVertices++;
            emit(state, 12, `Mark ${neighbor} as visited.`, "Marking before enqueueing ensures two different parents cannot enqueue the same vertex.", { neighbor, visited: [...visited].join(", ") });
            queue.push(neighbor); state.queue = [...queue];
            emit(state, 13, `Enqueue ${neighbor}.`, "The newly discovered vertex waits at the back of the queue until all earlier vertices are processed.", { neighbor, queue: queue.join(" → ") });
          }
        }
        state.currentEdge = null;
      }
      emit(state, 7, "The queue is empty; BFS stops.", "No discovered vertex remains waiting to be processed, so the reachable component has been fully traversed.", { queue: "empty" });
      const unreachable = nodes.filter((node) => !visited.has(node));
      state.currentVertex = null; state.currentEdge = null;
      emit(state, 14, "BFS traversal is complete.", unreachable.length ? `Only the component reachable from ${start} was traversed. Unreachable vertices: ${unreachable.join(", ")}.` : "Every vertex is reachable from the selected start.", { order: state.order.join(" → "), unreachable: unreachable.join(", ") || "none" });
      result = `Traversal: ${state.order.join(" → ")}${unreachable.length ? ` · unreachable: ${unreachable.join(", ")}` : ""}`;
    } else if (id === "depth-first-search") {
      const visited = new Set<string>(); const stack: string[] = [];
      const visit = (node: string): void => {
        visited.add(node); state.visited = [...visited]; stack.push(node); state.stack = [...stack]; state.currentVertex = node; stats.visitedVertices++;
        emit(state, 6, `Mark ${node} visited.`, "The recursion enters this vertex and records it before exploring any neighbor.", { node, stack: stack.join(" → "), visited: [...visited].join(", ") });
        state.order.push(node);
        emit(state, 7, `Append ${node} to traversal order.`, "DFS records a vertex when first entering it, producing a depth-first discovery order.", { node, order: state.order.join(" → ") });
        for (const edge of adjacency.get(node) ?? []) {
          const neighbor = edge.node; state.currentEdge = [node, neighbor];
          emit(state, 8, `Inspect edge ${node}–${neighbor}.`, "Explore neighbors in the deterministic adjacency-list order.", { node, neighbor, stack: stack.join(" → ") });
          stats.comparisons++;
          emit(state, 9, `Check whether ${neighbor} is unvisited.`, "If the neighbor is new, recursion follows that edge before returning to the current vertex.", { neighbor, visited: visited.has(neighbor) });
          if (!visited.has(neighbor)) {
            stats.recursiveCalls++;
            emit(state, 10, `Recursively visit ${neighbor}.`, "This call pushes a deeper frame. When it returns, execution resumes at the next neighbor of ${node}.", { node, neighbor, stack: stack.join(" → ") });
            visit(neighbor);
          }
        }
        stack.pop(); state.stack = [...stack]; state.currentVertex = stack.length ? stack[stack.length - 1] : null; state.currentEdge = null;
        emit(state, 10, `Finish ${node} and backtrack.`, "All neighbors of this vertex have been considered, so its recursive call returns to its parent.", { finished: node, stack: stack.join(" → ") || "empty" });
      };
      stats.recursiveCalls++;
      emit(state, 12, `Start DFS at ${start}.`, "The nested visit function explores one branch deeply before returning to try another branch.", { start });
      visit(start);
      const unreachable = nodes.filter((node) => !visited.has(node));
      state.currentEdge = null;
      emit(state, 13, "DFS traversal is complete.", unreachable.length ? `Only the component reachable from ${start} was traversed. Unreachable vertices: ${unreachable.join(", ")}.` : "Every vertex is reachable from the selected start.", { order: state.order.join(" → "), unreachable: unreachable.join(", ") || "none" });
      result = `Traversal: ${state.order.join(" → ")}${unreachable.length ? ` · unreachable: ${unreachable.join(", ")}` : ""}`;
    } else {
      const distances: Record<string, number> = Object.fromEntries(nodes.map((node) => [node, Number.POSITIVE_INFINITY]));
      const previous: Record<string, string | null> = Object.fromEntries(nodes.map((node) => [node, null]));
      const queue: Array<{ node: string; distance: number }> = [{ node: start, distance: 0 }];
      distances[start] = 0; state.distances = { ...distances }; state.previous = { ...previous }; state.priorityQueue = [...queue];
      emit(state, 4, "Initialize every distance to infinity.", "Before exploring edges, no route is known. The source is the only vertex with a known distance of zero.", { start, distances: JSON.stringify(distances) });
      emit(state, 5, `Set distance[${start}] = 0.`, "The source is zero distance from itself.", { start, distance: 0 });
      emit(state, 6, "Initialize every predecessor to None.", "Predecessor links will later reconstruct the shortest path.", { previous: JSON.stringify(previous) });
      emit(state, 7, `Insert (${start}, 0) into the priority queue.`, "The min-priority queue always removes the vertex with the smallest tentative distance.", { queue: `${start}: 0` });
      while (queue.length) {
        state.currentEdge = null;
        emit(state, 8, `Check the priority queue: ${queue.length} entry${queue.length === 1 ? "" : "ies"} waiting.`, "Dijkstra continues while a tentative route remains in the min-priority queue.", { queue: queue.map((item) => `${item.node}:${item.distance}`).join(", ") });
        queue.sort((a, b) => a.distance - b.distance || (a.node < b.node ? -1 : a.node > b.node ? 1 : 0));
        const entry = queue.shift() as { node: string; distance: number };
        state.priorityQueue = [...queue]; state.currentVertex = entry.node; state.currentEdge = null;
        emit(state, 9, `Extract ${entry.node} with distance ${entry.distance}.`, "The smallest tentative route is selected next. Queue entries can become stale when a better route is discovered later.", { node: entry.node, distance: entry.distance, queue: queue.map((item) => `${item.node}:${item.distance}`).join(", ") || "empty" });
        stats.comparisons++;
        const isStale = entry.distance > distances[entry.node];
        emit(state, 10, isStale ? `The queue entry for ${entry.node} is stale.` : `The queue entry for ${entry.node} is current.`, "Compare the extracted distance with the best recorded distance before expanding this vertex.", { node: entry.node, queued: entry.distance, best: distances[entry.node], stale: isStale });
        if (isStale) {
          emit(state, 11, `Continue without expanding ${entry.node}.`, "A shorter route was already recorded, so this outdated queue entry must not relax edges again.", { node: entry.node, queued: entry.distance, best: distances[entry.node] });
          continue;
        }
        state.visited = Array.from(new Set([...state.visited, entry.node])); stats.visitedVertices++;
        for (const edge of adjacency.get(entry.node) ?? []) {
          const neighbor = edge.node; state.currentEdge = [entry.node, neighbor];
          emit(state, 12, `Inspect ${entry.node}–${neighbor} (weight ${edge.weight}).`, "Relaxing an edge asks whether reaching the neighbor through the current vertex gives a shorter route.", { node: entry.node, neighbor, weight: edge.weight, currentDistance: entry.distance });
          const candidate = entry.distance + edge.weight;
          emit(state, 13, `Candidate distance to ${neighbor}: ${candidate}.`, "Add the current best distance to the edge weight to form a new possible route.", { neighbor, candidate, known: distances[neighbor] });
          stats.comparisons++;
          emit(state, 14, `Compare ${candidate} with current distance ${Number.isFinite(distances[neighbor]) ? distances[neighbor] : "∞"}.`, "Only a strictly shorter path should replace the known best distance.", { neighbor, candidate, known: Number.isFinite(distances[neighbor]) ? distances[neighbor] : "∞" });
          if (candidate < distances[neighbor]) {
            distances[neighbor] = candidate; previous[neighbor] = entry.node;
            state.distances = { ...distances }; state.previous = { ...previous }; stats.distanceUpdates++;
            emit(state, 15, `Update distance[${neighbor}] = ${candidate}.`, "The shorter path becomes the best known route to this neighbor.", { neighbor, distance: candidate, previous: entry.node, distances: JSON.stringify(distances) });
            emit(state, 16, `Set previous[${neighbor}] = ${entry.node}.`, "Remember the vertex immediately before this neighbor on the best-known route.", { neighbor, previous: entry.node });
            queue.push({ node: neighbor, distance: candidate });
            state.priorityQueue = [...queue].sort((a, b) => a.distance - b.distance || (a.node < b.node ? -1 : a.node > b.node ? 1 : 0));
            emit(state, 17, `Push (${neighbor}, ${candidate}) into the priority queue.`, "The updated candidate is added so it can be expanded in increasing distance order.", { queue: state.priorityQueue.map((item) => `${item.node}:${item.distance}`).join(", ") });
          }
        }
      }
      state.currentEdge = null;
      emit(state, 8, "The priority queue is empty; shortest-distance exploration is complete.", "No tentative route remains. The computed distances can now be used to reconstruct the requested path.", { queue: "empty" });
      const reversePath: string[] = [];
      emit(state, 18, "Create an empty path list.", "Predecessor links will be followed backward from the destination to the source.", { destination });
      if (Number.isFinite(distances[destination])) {
        emit(state, 19, `Check that ${destination} has a finite distance.`, "A finite distance means the destination is reachable and a predecessor chain exists.", { destination, distance: distances[destination] });
        let cursor: string | null = destination;
        state.currentVertex = cursor;
        emit(state, 20, `Start path reconstruction at ${destination}.`, "Begin with the destination and repeatedly move to its recorded predecessor.", { node: cursor });
        while (true) {
          const hasPredecessor = cursor !== null;
          emit(state, 21, hasPredecessor ? `Check that ${cursor} is not None.` : "The predecessor chain reached None; stop.", "The reconstruction loop follows predecessor links until the source's None predecessor is reached.", { node: cursor, hasPredecessor });
          if (cursor === null) break;
          reversePath.push(cursor); state.shortestPath = [...reversePath];
          emit(state, 22, `Append ${cursor} to the reverse path.`, "This node is the current end of the best-known route; the predecessor chain moves toward the source.", { node: cursor, reversePath: reversePath.join(" ← ") });
          cursor = previous[cursor]; state.currentVertex = cursor;
          emit(state, 23, `Move to the predecessor ${cursor ?? "None"}.`, "A None predecessor marks the source and terminates path reconstruction.", { predecessor: cursor });
        }
        state.currentVertex = null;
        reversePath.reverse(); state.shortestPath = [...reversePath];
        emit(state, 24, `Reverse the path into travel order: ${reversePath.join(" → ")}.`, "The predecessor chain was collected from destination to source, so reverse it to display the route in forward order.", { path: reversePath.join(" → ") });
      } else {
        emit(state, 19, `No finite distance reaches ${destination}.`, "The destination remains at infinity, so no predecessor chain can lead back to the source.", { destination, distance: "∞" });
      }
      const path = [...state.shortestPath];
      state.currentVertex = null; state.currentEdge = null; state.priorityQueue = [];
      emit(state, 25, "Return distances, predecessors, and path.", "The algorithm has computed shortest distances and reconstructed the requested destination path when one exists.", { start, destination, path: path.join(" → ") || "none", distance: Number.isFinite(distances[destination]) ? distances[destination] : "∞", distances: JSON.stringify(distances) });
      emit(state, 27, "Assign the Dijkstra result.", "The caller receives the distances, predecessor map, and reconstructed path.", { start, destination, path: path.join(" → ") || "none" });
      result = path.length ? `${path.join(" → ")} · total cost ${distances[destination]}` : `${destination} is unreachable from ${start}.`;
    }
  }

  if (!steps.length) throw new Error("No algorithm steps were generated.");
  const arrayAlgorithms: AlgorithmId[] = [
    "linear-search", "binary-search", "bubble-sort", "selection-sort",
    "insertion-sort", "merge-sort", "quick-sort",
  ];
  return {
    definition,
    steps,
    result,
    inputSummary,
    initialArray: arrayAlgorithms.includes(id) ? [...input.values] : null,
  };
}

export function complexityFor(id: AlgorithmId, mode: FibonacciMode): Complexity {
  if (id !== "fibonacci") return ALGORITHMS[id].complexity;
  if (mode === "recursive") return { best: "O(1)", average: "O(2ⁿ)", worst: "O(2ⁿ)", space: "O(n) call stack" };
  if (mode === "memoization") return { best: "O(1)", average: "O(n)", worst: "O(n)", space: "O(n) cache + stack" };
  return { best: "O(1)", average: "O(n)", worst: "O(n)", space: "O(n) table" };
}
