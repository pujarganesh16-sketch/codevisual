import { useState } from "react";

const requiredFeatures = [
  { name: "Python Code Studio", key: "studio" },
  { name: "Python Learning Academy", key: "academy" },
  { name: "Coding Challenges", key: "challenges" },
  { name: "Project Builder", key: "projects" },
  { name: "Python Portfolio", key: "portfolio" },
  { name: "Interview Preparation", key: "interview" },
  { name: "Advanced Python Academy", key: "advanced" },
  { name: "Python Code Review", key: "review" },
  { name: "Execution History", key: "history" },
  { name: "Database Learning Studio", key: "database" },
  { name: "Web Development Academy", key: "web" },
  { name: "User Progress Profile", key: "profile" },
  { name: "Settings & Personalization", key: "settings" }
];

export default function ReleaseCenter() {
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState("Run the checks before preparing your release.");

  const storageAvailable = (() => {
    try {
      const key = "__codevisual_test__";
      localStorage.setItem(key, "ok");
      localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  })();

  const completed = Object.values(checks).filter(Boolean).length;
  const checkedAll = completed === requiredFeatures.length;

  function exportBackup() {
    try {
      const data: Record<string, string | null> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("codevisual-")) {
          data[key] = localStorage.getItem(key);
        }
      }

      const blob = new Blob([JSON.stringify({
        application: "CODEVISUAL",
        type: "release-backup",
        exportedAt: new Date().toISOString(),
        data
      }, null, 2)], { type: "application/json" });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "codevisual-final-backup.json";
      link.click();
      URL.revokeObjectURL(url);
      setMessage("Your local CODEVISUAL progress backup was downloaded.");
    } catch {
      setMessage("Backup could not be created. Check browser storage permissions.");
    }
  }

  function toggle(key: string) {
    setChecks(current => ({ ...current, [key]: !current[key] }));
  }

  return (
    <section className="cv30-panel">
      <div className="cv30-heading">
        <div>
          <span>STAGE 30</span>
          <h2>Final Integration & Professional Release</h2>
          <p>Review your platform, verify features and prepare your release.</p>
        </div>
        <b>✓</b>
      </div>

      <div className="cv30-status-grid">
        <article>
          <strong>{completed}/{requiredFeatures.length}</strong>
          <span>Manual feature checks</span>
        </article>
        <article>
          <strong>{storageAvailable ? "Available" : "Unavailable"}</strong>
          <span>Browser storage</span>
        </article>
        <article>
          <strong>{checkedAll && storageAvailable ? "Reviewed" : "Pending"}</strong>
          <span>Release checklist</span>
        </article>
      </div>

      <div className="cv30-progress">
        <div style={{ width: `${completed / requiredFeatures.length * 100}%` }} />
      </div>

      <h3>Platform verification checklist</h3>
      <p className="cv30-help">Test each section in your application, then tick the box. These checks are manual confirmations, not automatic feature detection.</p>

      <div className="cv30-checklist">
        {requiredFeatures.map(feature => (
          <label key={feature.key}>
            <input type="checkbox" checked={!!checks[feature.key]}
              onChange={() => toggle(feature.key)} />
            <span>{feature.name}</span>
            <small>{checks[feature.key] ? "Checked" : "Not checked"}</small>
          </label>
        ))}
      </div>

      <div className="cv30-build">
        <h3>Build verification</h3>
        <p>Run the following command in your project terminal:</p>
        <code>npm run build</code>
        <p>A successful production build confirms that Vite compiled the project. It does not replace browser testing or deployment checks.</p>
      </div>

      <div className="cv30-actions">
        <button onClick={exportBackup}>↓ Export Final Progress Backup</button>
        <button className="secondary" onClick={() => {
          setChecks({});
          setMessage("Checklist has been reset.");
        }}>Reset Checklist</button>
      </div>

      <div className="cv30-message">{message}</div>

      <div className="cv30-release-note">
        <strong>Before publishing CODEVISUAL</strong>
        <ul>
          <li>Test every major feature in the browser.</li>
          <li>Check mobile and desktop layouts.</li>
          <li>Verify that API keys and secrets are not exposed in frontend files.</li>
          <li>Configure hosting, backend authentication and database services if required.</li>
          <li>Set up production environment variables and error monitoring.</li>
        </ul>
      </div>
    </section>
  );
}
