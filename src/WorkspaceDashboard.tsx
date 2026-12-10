import { useState } from "react";
import {
  ArrowUpRight, BookOpen, Bot, BriefcaseBusiness, Braces,
  Bug, ClipboardCheck, Code2, Database, FlaskConical, FolderKanban,
  Globe, GraduationCap, History, Library, MessageCircle, Network,
  Rocket, Search, Settings, Sigma, TrendingUp, Trophy, Users, Workflow, X
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Workspace = {
  name: string;
  description: string;
  category: string;
  page: string;
  icon: LucideIcon;
  color: string;
};

type Props = {
  onNavigate: (page: string) => void;
  onOpenTutor?: () => void;
};

const workspaces: Workspace[] = [
  { name: "Python Code Studio", description: "Write, run and trace Python code.", category: "Build", page: "studio", icon: Code2, color: "violet" },
  { name: "Python Learning Academy", description: "Learn Python step by step.", category: "Learn", page: "academy", icon: BookOpen, color: "blue" },
  { name: "Advanced Python", description: "Explore advanced Python concepts.", category: "Learn", page: "advanced", icon: Braces, color: "cyan" },
  { name: "Learning Center", description: "Continue your learning journey.", category: "Learn", page: "learning", icon: GraduationCap, color: "blue" },
  { name: "Coding Challenges", description: "Test your coding skills.", category: "Learn", page: "challenges", icon: Trophy, color: "orange" },
  { name: "Interview Preparation", description: "Prepare for coding interviews.", category: "Learn", page: "interview", icon: MessageCircle, color: "pink" },
  { name: "AI Tutor", description: "Get guidance while learning code.", category: "Learn", page: "tutor", icon: Bot, color: "cyan" },
  { name: "Algorithm Visualizer", description: "Watch algorithms work step by step.", category: "Visualize", page: "algorithms", icon: Workflow, color: "violet" },
  { name: "Mathematics Visualizer", description: "Explore interactive mathematics, functions and experiments.", category: "Visualize", page: "mathematics", icon: Sigma, color: "violet" },
  { name: "Data Structures", description: "Explore common data structures.", category: "Visualize", page: "structures", icon: Network, color: "blue" },
  { name: "Operating Systems Lab", description: "Simulate processes, scheduling, memory, concurrency and kernel services.", category: "Visualize", page: "os", icon: FlaskConical, color: "cyan" },
  { name: "Algorithm Playground", description: "Experiment with algorithm behavior.", category: "Visualize", page: "playground", icon: FlaskConical, color: "orange" },
  { name: "Python Project Builder", description: "Build guided Python projects.", category: "Build", page: "projects", icon: FolderKanban, color: "green" },
  { name: "Portfolio", description: "Showcase your coding projects.", category: "Build", page: "portfolio", icon: BriefcaseBusiness, color: "pink" },
  { name: "Database Studio", description: "Practice database and SQL concepts.", category: "Build", page: "database", icon: Database, color: "cyan" },
  { name: "Web Development", description: "Learn HTML, CSS and JavaScript.", category: "Build", page: "web", icon: Globe, color: "orange" },
  { name: "Debugging Center", description: "Find and understand code issues.", category: "Developer", page: "debugging", icon: Bug, color: "pink" },
  { name: "Code Review", description: "Review Python code quality.", category: "Developer", page: "review", icon: ClipboardCheck, color: "green" },
  { name: "Execution History", description: "Revisit previous code runs.", category: "Developer", page: "history", icon: History, color: "blue" },
  { name: "Course Management", description: "Manage learning courses.", category: "System", page: "courses", icon: Library, color: "violet" },
  { name: "Student Dashboard", description: "Explore student learning tools.", category: "System", page: "students", icon: Users, color: "cyan" },
  { name: "Account Progress", description: "Review your learning progress.", category: "System", page: "progress", icon: TrendingUp, color: "green" },
  { name: "Settings & Personalization", description: "Customize your workspace.", category: "System", page: "settings", icon: Settings, color: "orange" },
  { name: "Release Center", description: "Review the project release checklist.", category: "System", page: "release", icon: Rocket, color: "pink" }
];

const categories = ["All", "Learn", "Visualize", "Build", "Developer", "System"];

export default function WorkspaceDashboard({ onNavigate, onOpenTutor }: Props) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("codevisual-stage46-recent");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const openWorkspace = (page: string) => {
    const updated = [page, ...recent.filter((item) => item !== page)].slice(0, 5);
    setRecent(updated);
    try {
      localStorage.setItem("codevisual-stage46-recent", JSON.stringify(updated));
    } catch {
      // Dashboard navigation still works if browser storage is unavailable.
    }
    if (page === "tutor") onOpenTutor?.();
    else onNavigate(page);
  };

  const filtered = workspaces.filter((workspace) => {
    const matchesSearch = (workspace.name + " " + workspace.description + " " + workspace.category)
      .toLowerCase().includes(search.toLowerCase());
    const matchesCategory = category === "All" || workspace.category === category;
    return matchesSearch && matchesCategory;
  });

  return (
    <section className="cv46-dashboard">
      <div className="cv46-hero">
        <div className="cv67-code-atmosphere" aria-hidden="true">
          <div className="cv67-light-field" />
          <div className="cv67-stream cv67-back"><div className="cv67-sheet">
            <span>const pipeline = await compile(source);</span><span>for (const node of graph.nodes) &#123;</span><span>  node.state = evaluate(node.input);</span><span>  await scheduler.flush(node);</span><span>&#125;</span><span>function transform(matrix, vector) &#123;</span><span>  return matrix.multiply(vector);</span><span>&#125;</span><span>const output = render(frame, scene);</span><span>cache.set(output.key, output);</span><span>if (cache.has(request.id)) return cache.get(request.id);</span><span>stream.on("data", processChunk);</span><span>await runtime.initialize(config);</span><span>return pipeline.execute(context);</span><span>const result = await Promise.all(tasks);</span><span>yield* sequence.iterate();</span><span>buffer.flush();</span><span>process.nextTick(resolve);</span>
          </div><div className="cv67-sheet">
            <span>const pipeline = await compile(source);</span><span>for (const node of graph.nodes) &#123;</span><span>  node.state = evaluate(node.input);</span><span>  await scheduler.flush(node);</span><span>&#125;</span><span>function transform(matrix, vector) &#123;</span><span>  return matrix.multiply(vector);</span><span>&#125;</span><span>const output = render(frame, scene);</span><span>cache.set(output.key, output);</span><span>if (cache.has(request.id)) return cache.get(request.id);</span><span>stream.on("data", processChunk);</span><span>await runtime.initialize(config);</span><span>return pipeline.execute(context);</span><span>const result = await Promise.all(tasks);</span><span>yield* sequence.iterate();</span><span>buffer.flush();</span><span>process.nextTick(resolve);</span>
          </div></div>
          <div className="cv67-stream cv67-mid"><div className="cv67-sheet">
            <span>class ExecutionEngine:</span><span>    def __init__(self, runtime):</span><span>        self.runtime = runtime</span><span>        self.queue = deque()</span><span>    async def run(self, program):</span><span>        state = await self.prepare(program)</span><span>        while state.has_next():</span><span>            instruction = state.next()</span><span>            await self.step(instruction)</span><span>        return state.result</span><span>def resolve_dependencies(graph):</span><span>    for edge in graph.edges:</span><span>        edge.target.update(edge.source)</span><span>    return graph.optimize()</span><span>memory.release_unused()</span><span>await engine.commit(snapshot)</span><span>return response.serialize()</span><span>yield event.payload</span><span>context.switch(next_task)</span>
          </div><div className="cv67-sheet">
            <span>class ExecutionEngine:</span><span>    def __init__(self, runtime):</span><span>        self.runtime = runtime</span><span>        self.queue = deque()</span><span>    async def run(self, program):</span><span>        state = await self.prepare(program)</span><span>        while state.has_next():</span><span>            instruction = state.next()</span><span>            await self.step(instruction)</span><span>        return state.result</span><span>def resolve_dependencies(graph):</span><span>    for edge in graph.edges:</span><span>        edge.target.update(edge.source)</span><span>    return graph.optimize()</span><span>memory.release_unused()</span><span>await engine.commit(snapshot)</span><span>return response.serialize()</span><span>yield event.payload</span><span>context.switch(next_task)</span>
          </div></div>
          <div className="cv67-stream cv67-front"><div className="cv67-sheet">
            <span>async function executeStep(state) &#123;</span><span>  const current = state.pointer;</span><span>  const value = await evaluate(current);</span><span>  state.memory.set(current.name, value);</span><span>  state.pointer += 1;</span><span>  return &#123; value, state &#125;;</span><span>&#125;</span><span>const trace = await interpreter.trace(code);</span><span>trace.frames.forEach(drawFrame);</span><span>const next = scheduler.nextReady();</span><span>if (next) await next.resume();</span><span>export function observe(target) &#123;</span><span>  return target.snapshot();</span><span>&#125;</span><span>renderer.update(scene.graph);</span><span>await animation.frame(delta);</span><span>events.dispatch("complete");</span><span>return state.commit();</span><span>runtime.tick(clock.now());</span>
          </div><div className="cv67-sheet">
            <span>async function executeStep(state) &#123;</span><span>  const current = state.pointer;</span><span>  const value = await evaluate(current);</span><span>  state.memory.set(current.name, value);</span><span>  state.pointer += 1;</span><span>  return &#123; value, state &#125;;</span><span>&#125;</span><span>const trace = await interpreter.trace(code);</span><span>trace.frames.forEach(drawFrame);</span><span>const next = scheduler.nextReady();</span><span>if (next) await next.resume();</span><span>export function observe(target) &#123;</span><span>  return target.snapshot();</span><span>&#125;</span><span>renderer.update(scene.graph);</span><span>await animation.frame(delta);</span><span>events.dispatch("complete");</span><span>return state.commit();</span><span>runtime.tick(clock.now());</span>
          </div></div>
          <div className="cv67-stream cv67-soft"><div className="cv67-sheet">
            <span>pipeline.configure(environment);</span><span>await source.map(parseToken);</span><span>const memory = allocate(heapSize);</span><span>graph.connect(previous, current);</span><span>await worker.postMessage(payload);</span><span>response.status = "ready";</span><span>for await (const item of stream) await consume(item);</span><span>scheduler.flushPending();</span><span>model.update(parameters);</span><span>scene.render(camera);</span><span>return output.toBuffer();</span><span>await storage.persist(snapshot);</span><span>network.resume(channel);</span><span>cache.revalidate(key);</span><span>engine.release(resource);</span><span>process.complete(transaction);</span><span>state.transition("idle");</span><span>yield event.payload;</span>
          </div><div className="cv67-sheet">
            <span>pipeline.configure(environment);</span><span>await source.map(parseToken);</span><span>const memory = allocate(heapSize);</span><span>graph.connect(previous, current);</span><span>await worker.postMessage(payload);</span><span>response.status = "ready";</span><span>for await (const item of stream) await consume(item);</span><span>scheduler.flushPending();</span><span>model.update(parameters);</span><span>scene.render(camera);</span><span>return output.toBuffer();</span><span>await storage.persist(snapshot);</span><span>network.resume(channel);</span><span>cache.revalidate(key);</span><span>engine.release(resource);</span><span>process.complete(transaction);</span><span>state.transition("idle");</span><span>yield event.payload;</span>
          </div></div>
          <div className="cv67-focus-glint" />
        </div>
        <div className="cv46-hero-copy">
          <span className="cv46-eyebrow">CODEVISUAL / COMMAND CENTER</span>
          <h1>Your workspace.<br /><span>Your next breakthrough.</span></h1>
          <p>One place to learn, experiment, build and master programming.</p>
          <button className="cv46-primary" onClick={() => openWorkspace("studio")}>
            Open Python Studio <ArrowUpRight size={17} aria-hidden="true" />
          </button>
        </div>

      </div>

      <div className="cv46-stats">
        <div><strong>{workspaces.length.toString().padStart(2, "0")}</strong><span>AVAILABLE WORKSPACES</span></div>
        <div><strong>{categories.length - 1}</strong><span>LEARNING CATEGORIES</span></div>
        <div><strong>{recent.length.toString().padStart(2, "0")}</strong><span>RECENTLY OPENED</span></div>
      </div>

      <div className="cv46-section-heading">
        <div><span className="cv46-eyebrow">EXPLORE YOUR TOOLS</span><h2>Workspace directory</h2></div>
        <span className="cv46-result-count">{filtered.length} WORKSPACES</span>
      </div>

      <div className="cv46-toolbar">
        <div className="cv46-search">
          <Search size={17} strokeWidth={1.9} aria-hidden="true" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search tools, topics or workspaces..."
            aria-label="Search workspaces"
          />
          {search && <button onClick={() => setSearch("")} aria-label="Clear search"><X size={16} aria-hidden="true" /></button>}
        </div>
        <div className="cv46-filters" aria-label="Workspace categories">
          {categories.map((item) => (
            <button
              key={item}
              className={category === item ? "cv46-filter-active" : ""}
              onClick={() => setCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="cv46-grid">
        {filtered.map((workspace) => (
          <button
            key={workspace.page}
            className="cv46-card"
            onClick={() => openWorkspace(workspace.page)}
          >
            <span className={"cv46-card-icon cv46-" + workspace.color}><workspace.icon size={21} strokeWidth={1.8} aria-hidden="true" /></span>
            <span className="cv46-card-category">{workspace.category}</span>
            <strong>{workspace.name}</strong>
            <span className="cv46-card-description">{workspace.description}</span>
            <span className="cv46-card-open">OPEN WORKSPACE <ArrowUpRight size={16} aria-hidden="true" /></span>
          </button>
        ))}
        {filtered.length === 0 && (
          <div className="cv46-empty">
            <strong>No matching workspace</strong>
            <span>Try another search or category.</span>
            <button onClick={() => { setSearch(""); setCategory("All"); }}>Clear filters</button>
          </div>
        )}
      </div>

      <div className="cv46-bottom-grid">
        <div className="cv46-quick-panel">
          <span className="cv46-eyebrow">QUICK LAUNCH</span>
          <h3>Jump straight in</h3>
          <div className="cv46-quick-actions">
            <button onClick={() => openWorkspace("studio")}><Code2 size={17} aria-hidden="true" /> <span>Write Python</span><ArrowUpRight size={16} aria-hidden="true" /></button>
            <button onClick={() => openWorkspace("academy")}><BookOpen size={17} aria-hidden="true" /> <span>Learn Python</span><ArrowUpRight size={16} aria-hidden="true" /></button>
            <button onClick={() => openWorkspace("projects")}><FolderKanban size={17} aria-hidden="true" /> <span>Build a project</span><ArrowUpRight size={16} aria-hidden="true" /></button>
          </div>
        </div>
        <div className="cv46-recent-panel">
          <span className="cv46-eyebrow">YOUR ACTIVITY</span>
          <h3>Recently opened</h3>
          {recent.length > 0 ? recent.map((page) => {
            const item = workspaces.find((workspace) => workspace.page === page);
            return item ? (
              <button className="cv46-recent-item" key={page} onClick={() => openWorkspace(page)}>
                <span><item.icon size={18} aria-hidden="true" /></span><strong>{item.name}</strong><ArrowUpRight size={16} aria-hidden="true" />
              </button>
            ) : null;
          }) : <p className="cv46-no-recent">Your recently opened workspaces will appear here.</p>}
        </div>
      </div>
    </section>
  );
}


