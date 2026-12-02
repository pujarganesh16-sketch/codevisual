import { useState } from "react";

type Preferences = {
  theme: string;
  accent: string;
  textSize: string;
  editorFont: string;
  animations: boolean;
  sound: boolean;
};

const settingsKey = "codevisual-stage29-settings";

const defaults: Preferences = {
  theme: "dark",
  accent: "#38bdf8",
  textSize: "medium",
  editorFont: "Consolas",
  animations: true,
  sound: false
};

function loadPreferences(): Preferences {
  try {
    const saved = localStorage.getItem(settingsKey);
    if (saved) return { ...defaults, ...JSON.parse(saved) };
  } catch (error) {
    console.warn('Could not read saved preferences.', error);
  }
  return defaults;
}

export default function PersonalizationSettings() {
  const [prefs, setPrefs] = useState<Preferences>(loadPreferences);
  const [message, setMessage] = useState("Customize your learning environment.");

  function update<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    setPrefs(current => ({ ...current, [key]: value }));
    setMessage("You have unsaved changes.");
  }

  function save() {
    localStorage.setItem(settingsKey, JSON.stringify(prefs));
    setMessage("✓ Your preferences have been saved on this device.");
  }

  function reset() {
    setPrefs(defaults);
    localStorage.setItem(settingsKey, JSON.stringify(defaults));
    setMessage("Settings restored to their defaults.");
  }

  const textScale = prefs.textSize === "small" ? "12px" :
    prefs.textSize === "large" ? "16px" : "14px";

  return (
    <section className={`cv29-panel cv29-${prefs.theme}`}
      style={{
        "--cv29-accent": prefs.accent,
        "--cv29-text-size": textScale
      } as React.CSSProperties}>
      <div className="cv29-heading">
        <div>
          <span>STAGE 29</span>
          <h2>Settings & Personalization</h2>
          <p>Customize your CODEVISUAL learning experience.</p>
        </div>
        <b>⚙</b>
      </div>

      <div className="cv29-grid">
        <label>
          Appearance
          <select value={prefs.theme}
            onChange={e => update("theme", e.target.value)}>
            <option value="dark">Dark</option>
            <option value="light">Light preview</option>
          </select>
          <small>Changes the appearance of this settings panel.</small>
        </label>

        <label>
          Accent color
          <select value={prefs.accent}
            onChange={e => update("accent", e.target.value)}>
            <option value="#38bdf8">Ocean blue</option>
            <option value="#a78bfa">Purple</option>
            <option value="#34d399">Emerald</option>
            <option value="#fb923c">Orange</option>
            <option value="#f472b6">Pink</option>
          </select>
        </label>

        <label>
          Text size
          <select value={prefs.textSize}
            onChange={e => update("textSize", e.target.value)}>
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </label>

        <label>
          Editor font
          <select value={prefs.editorFont}
            onChange={e => update("editorFont", e.target.value)}>
            <option value="Consolas">Consolas</option>
            <option value="Courier New">Courier New</option>
            <option value="monospace">Monospace</option>
          </select>
        </label>
      </div>

      <div className="cv29-toggles">
        <label>
          <span><strong>Animations</strong><small>Enable interface animation preferences.</small></span>
          <input type="checkbox" checked={prefs.animations}
            onChange={e => update("animations", e.target.checked)} />
        </label>
        <label>
          <span><strong>Sound effects preference</strong><small>Save your preference for future sound features.</small></span>
          <input type="checkbox" checked={prefs.sound}
            onChange={e => update("sound", e.target.checked)} />
        </label>
      </div>

      <div className="cv29-preview" style={{ borderColor: prefs.accent }}>
        <strong style={{ color: prefs.accent }}>Personalization Preview</strong>
        <p style={{ fontSize: textScale, fontFamily: prefs.editorFont }}>
          This is how your selected text settings look.
        </p>
        <code>print("Hello, CODEVISUAL!")</code>
      </div>

      <div className="cv29-actions">
        <button onClick={save}>Save Preferences</button>
        <button className="secondary" onClick={reset}>Reset Settings</button>
      </div>

      <div className="cv29-message">{message}</div>
      <small className="cv29-note">Preferences are stored locally in this browser. Some preferences are previews and do not change every existing platform component.</small>
    </section>
  );
}
