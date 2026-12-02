import { useState } from "react";

const lessons = [
  {
    id: "html",
    title: "HTML Structure",
    description: "Build the structure of a web page using semantic HTML elements.",
    code: '<!DOCTYPE html>\n<html>\n<head>\n  <title>My Website</title>\n</head>\n<body>\n  <header><h1>Welcome!</h1></header>\n  <main>\n    <p>My first web page.</p>\n    <button>Explore</button>\n  </main>\n</body>\n</html>'
  },
  {
    id: "css",
    title: "CSS Styling",
    description: "Use selectors, colors, spacing, borders, and layout to style a page.",
    code: '<!DOCTYPE html>\n<html>\n<head>\n<style>\nbody { font-family: Arial; background: #eef2ff; padding: 30px; }\n.card { background: white; padding: 24px; border-radius: 16px; }\nbutton { background: #6546e8; color: white; padding: 12px 20px; border: 0; border-radius: 8px; }\n</style>\n</head>\n<body>\n<div class="card"><h1>Styled Card</h1><p>CSS makes websites beautiful.</p><button>Continue</button></div>\n</body>\n</html>'
  },
  {
    id: "javascript",
    title: "JavaScript Interaction",
    description: "Add behavior to your page with variables, functions, and events.",
    code: '<!DOCTYPE html>\n<html>\n<body>\n<h1 id="heading">Hello!</h1>\n<button onclick="changeText()">Click me</button>\n<script>\nfunction changeText() {\n  document.getElementById("heading").textContent = "You clicked the button!";\n}\n</script>\n</body>\n</html>'
  },
  {
    id: "forms",
    title: "Forms and Inputs",
    description: "Collect user input with forms, labels, and input controls.",
    code: '<!DOCTYPE html>\n<html>\n<body>\n<h1>Contact Form</h1>\n<form onsubmit="event.preventDefault(); alert(\'Thanks!\')">\n  <label>Name: <input required placeholder="Your name"></label>\n  <button type="submit">Send</button>\n</form>\n</body>\n</html>'
  },
  {
    id: "flexbox",
    title: "CSS Flexbox",
    description: "Arrange elements in rows or columns using the flexible box layout.",
    code: '<!DOCTYPE html>\n<html>\n<head>\n<style>\n.container { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }\n.item { background: #6546e8; color: white; padding: 30px; border-radius: 10px; }\n</style>\n</head>\n<body>\n<div class="container"><div class="item">One</div><div class="item">Two</div><div class="item">Three</div></div>\n</body>\n</html>'
  },
  {
    id: "responsive",
    title: "Responsive Design",
    description: "Use media queries so your website adapts to different screen sizes.",
    code: '<!DOCTYPE html>\n<html>\n<head>\n<style>\n.card { padding: 30px; background: #dbeafe; }\n@media (max-width: 600px) {\n  .card { padding: 12px; background: #fce7f3; }\n}\n</style>\n</head>\n<body><div class="card"><h1>Responsive Page</h1><p>Resize the preview window.</p></div></body>\n</html>'
  }
];

export default function WebDevelopmentAcademy() {
  const [current, setCurrent] = useState(0);
  const [code, setCode] = useState(lessons[0].code);
  const [view, setView] = useState("preview");
  const [completed, setCompleted] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("codevisual-stage27-progress") || "[]");
    } catch {
      return [];
    }
  });

  const lesson = lessons[current];

  const chooseLesson = (index: number) => {
    setCurrent(index);
    setCode(lessons[index].code);
    setView("preview");
  };

  const markComplete = () => {
    const updated = completed.includes(lesson.id) ? completed : [...completed, lesson.id];
    setCompleted(updated);
    localStorage.setItem("codevisual-stage27-progress", JSON.stringify(updated));
  };

  return (
    <div className="cv50-workspace">
      <div className="cv50-heading">
        <div>
          <span className="cv50-eyebrow">FRONTEND DEVELOPMENT</span>
          <h1>Web Development Academy</h1>
          <p>Learn HTML, CSS, and JavaScript with an editable live playground.</p>
        </div>
        <span className="cv50-tag">{completed.length}/{lessons.length} COMPLETED</span>
      </div>

      <div className="cv50-web-layout">
        <aside className="cv50-panel">
          <h2>Learning Path</h2>
          {lessons.map((item, index) => (
            <button key={item.id} className={current === index ? "cv50-lesson active" : "cv50-lesson"} onClick={() => chooseLesson(index)}>
              <span>{completed.includes(item.id) ? "✓" : String(index + 1).padStart(2, "0")}</span>
              {item.title}
            </button>
          ))}
        </aside>

        <section className="cv50-panel">
          <div className="cv50-heading compact">
            <div><h2>{lesson.title}</h2><p>{lesson.description}</p></div>
          </div>
          <div className="cv50-tabs">
            <button className={view === "editor" ? "active" : ""} onClick={() => setView("editor")}>Code Editor</button>
            <button className={view === "preview" ? "active" : ""} onClick={() => setView("preview")}>Live Preview</button>
          </div>
          {view === "editor" ? (
            <textarea className="cv50-editor cv50-web-editor" value={code} onChange={event => setCode(event.target.value)} spellCheck={false} />
          ) : (
            <iframe
              title="Web development live preview"
              className="cv50-preview"
              sandbox="allow-scripts"
              srcDoc={code}
            />
          )}
          <div className="cv50-actions">
            <button className="cv50-secondary" onClick={() => setCode(lesson.code)}>Reset Example</button>
            <button className="cv50-secondary" onClick={() => setView(view === "editor" ? "preview" : "editor")}>
              {view === "editor" ? "Show Preview" : "Edit Code"}
            </button>
            <button className="cv50-primary" onClick={markComplete}>
              {completed.includes(lesson.id) ? "Completed ✓" : "Mark Lesson Complete"}
            </button>
          </div>
          <p className="cv50-note">The preview runs inside a sandboxed iframe. It does not connect to a server or publish your website.</p>
        </section>
      </div>
    </div>
  );
}
