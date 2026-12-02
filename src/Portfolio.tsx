import { useEffect, useState } from "react";
import {
  Code2,
  Download,
  FolderPlus,
  Sparkles,
  Trophy,
  Trash2,
  UserRound
} from "lucide-react";

type Project = {
  id: number;
  title: string;
  description: string;
  code: string;
  createdAt: string;
};

type Profile = {
  name: string;
  bio: string;
};

const PROJECT_KEY = "codevisual-stage19-projects";
const PROFILE_KEY = "codevisual-stage19-profile";

export default function Portfolio() {
  const [projects, setProjects] = useState<Project[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(PROJECT_KEY) || "[]");
    } catch {
      return [];
    }
  });

  const [profile, setProfile] = useState<Profile>(() => {
    try {
      return JSON.parse(
        localStorage.getItem(PROFILE_KEY) ||
        '{"name":"Python Developer","bio":"Learning Python and building projects."}'
      );
    } catch {
      return {
        name: "Python Developer",
        bio: "Learning Python and building projects."
      };
    }
  });

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [code, setCode] = useState("");

  useEffect(() => {
    localStorage.setItem(PROJECT_KEY, JSON.stringify(projects));
  }, [projects]);

  useEffect(() => {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  }, [profile]);

  function addProject() {
    if (!title.trim() || !description.trim()) {
      alert("Please enter a project title and description.");
      return;
    }

    const project: Project = {
      id: Date.now(),
      title: title.trim(),
      description: description.trim(),
      code: code.trim(),
      createdAt: new Date().toLocaleDateString()
    };

    setProjects(previous => [project, ...previous]);
    setTitle("");
    setDescription("");
    setCode("");
  }

  function deleteProject(id: number) {
    if (window.confirm("Delete this project from your portfolio?")) {
      setProjects(previous => previous.filter(project => project.id !== id));
    }
  }

  function escapeHtml(value: string) {
    return value.replace(/[&<>"']/g, character => {
      const entities: Record<string, string> = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      };
      return entities[character];
    });
  }

  function exportPortfolio() {
    const cards = projects.map(project => `
      <article class="project">
        <h2>${escapeHtml(project.title)}</h2>
        <p>${escapeHtml(project.description)}</p>
        <small>Created: ${escapeHtml(project.createdAt)}</small>
        <pre><code>${escapeHtml(project.code || "No code preview added.")}</code></pre>
      </article>
    `).join("");

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(profile.name)} - Python Portfolio</title>
<style>
body{font-family:Arial,sans-serif;background:#101827;color:#e5e7eb;margin:0;padding:40px}
main{max-width:950px;margin:auto}
h1{color:#67e8f9}
.project{background:#1e293b;padding:22px;margin:20px 0;border-radius:14px}
pre{background:#0b1220;padding:16px;border-radius:8px;overflow:auto}
small{color:#94a3b8}
</style>
</head>
<body>
<main>
<h1>${escapeHtml(profile.name)}</h1>
<p>${escapeHtml(profile.bio)}</p>
<h2>My Python Projects</h2>
${cards || "<p>No projects added yet.</p>"}
</main>
</body>
</html>`;

    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "codevisual-portfolio.html";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="portfolio-stage">
      <div className="portfolio-heading">
        <div>
          <span className="portfolio-eyebrow">YOUR DEVELOPER SPACE</span>
          <h2><Sparkles size={25} /> Python Portfolio</h2>
          <p>Build your identity. Save your work. Showcase your progress.</p>
        </div>
        <button className="portfolio-export" onClick={exportPortfolio}>
          <Download size={17} /> Export Portfolio
        </button>
      </div>

      <div className="portfolio-stats">
        <div className="portfolio-stat">
          <Code2 size={21} />
          <strong>{projects.length}</strong>
          <span>Saved Projects</span>
        </div>
        <div className="portfolio-stat">
          <Trophy size={21} />
          <strong>{projects.length > 0 ? "Active" : "Ready"}</strong>
          <span>Developer Status</span>
        </div>
        <div className="portfolio-stat">
          <Sparkles size={21} />
          <strong>{projects.length * 10}</strong>
          <span>Portfolio Points</span>
        </div>
      </div>

      <div className="portfolio-grid">
        <div className="portfolio-panel">
          <h3><UserRound size={19} /> Developer Profile</h3>

          <label htmlFor="portfolio-name">Display name</label>
          <input
            id="portfolio-name"
            value={profile.name}
            onChange={event =>
              setProfile(previous => ({
                ...previous,
                name: event.target.value
              }))
            }
            placeholder="Your developer name"
          />

          <label htmlFor="portfolio-bio">About you</label>
          <textarea
            id="portfolio-bio"
            value={profile.bio}
            onChange={event =>
              setProfile(previous => ({
                ...previous,
                bio: event.target.value
              }))
            }
            placeholder="Write a short introduction..."
            rows={4}
          />
          <p className="portfolio-save-note">Profile saves automatically.</p>
        </div>

        <div className="portfolio-panel">
          <h3><FolderPlus size={19} /> Add a Project</h3>

          <label htmlFor="project-title">Project title</label>
          <input
            id="project-title"
            value={title}
            onChange={event => setTitle(event.target.value)}
            placeholder="Example: Calculator App"
          />

          <label htmlFor="project-description">Description</label>
          <textarea
            id="project-description"
            value={description}
            onChange={event => setDescription(event.target.value)}
            placeholder="What does your project do?"
            rows={2}
          />

          <label htmlFor="project-code">Python code (optional)</label>
          <textarea
            id="project-code"
            className="portfolio-code-input"
            value={code}
            onChange={event => setCode(event.target.value)}
            placeholder="print('Hello, CODEVISUAL!')"
            rows={5}
          />

          <button className="portfolio-add" onClick={addProject}>
            <FolderPlus size={17} /> Save Project
          </button>
        </div>
      </div>

      <div className="portfolio-project-heading">
        <div>
          <h3><Code2 size={20} /> My Projects</h3>
          <p>Your saved Python creations appear here.</p>
        </div>
        <span>{projects.length} PROJECTS</span>
      </div>

      {projects.length === 0 ? (
        <div className="portfolio-empty">
          <FolderPlus size={36} />
          <h3>Your portfolio is waiting</h3>
          <p>Add your first Python project using the form above.</p>
        </div>
      ) : (
        <div className="portfolio-projects">
          {projects.map(project => (
            <article className="portfolio-project-card" key={project.id}>
              <div className="portfolio-card-top">
                <span className="portfolio-python-icon"><Code2 size={20} /></span>
                <button
                  className="portfolio-delete"
                  onClick={() => deleteProject(project.id)}
                  aria-label={`Delete ${project.title}`}
                  title="Delete project"
                >
                  <Trash2 size={17} />
                </button>
              </div>
              <h4>{project.title}</h4>
              <p>{project.description}</p>
              {project.code && (
                <details className="portfolio-code-preview">
                  <summary>View Python code</summary>
                  <pre><code>{project.code}</code></pre>
                </details>
              )}
              <span className="portfolio-date">Added {project.createdAt}</span>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
