import { useState } from "react";

type Profile = {
  name: string;
  email: string;
  goal: string;
};

const profileKey = "codevisual-stage28-profile";

function readProfile(): Profile {
  try {
    const saved = localStorage.getItem(profileKey);
    if (saved) return JSON.parse(saved) as Profile;
  } catch (error) {
    console.warn('Could not read saved profile.', error);
  }
  return { name: "Learner", email: "", goal: "Become a Python developer" };
}

export default function AccountProgress() {
  const [profile, setProfile] = useState<Profile>(readProfile);
  const [message, setMessage] = useState("Your profile is stored on this device.");
  const [saved, setSaved] = useState(false);

  function saveProfile() {
    localStorage.setItem(profileKey, JSON.stringify(profile));
    setSaved(true);
    setMessage("Profile saved on this device.");
  }

  function exportProgress() {
    const data: Record<string, string | null> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith("codevisual-")) {
        data[key] = localStorage.getItem(key);
      }
    }
    data[profileKey] = JSON.stringify(profile);

    const blob = new Blob([JSON.stringify({
      application: "CODEVISUAL",
      version: 1,
      exportedAt: new Date().toISOString(),
      data
    }, null, 2)], { type: "application/json" });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "codevisual-progress-backup.json";
    link.click();
    URL.revokeObjectURL(url);
    setMessage("Progress backup downloaded.");
  }

  function importProgress(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const backup = JSON.parse(String(reader.result));
        if (backup.application !== "CODEVISUAL" || !backup.data ||
            typeof backup.data !== "object") {
          throw new Error("Invalid CODEVISUAL backup file.");
        }

        Object.entries(backup.data).forEach(([key, value]) => {
          if (key.startsWith("codevisual-") && typeof value === "string") {
            localStorage.setItem(key, value);
          }
        });

        setProfile(readProfile());
        setSaved(true);
        setMessage("Backup restored. Refresh the page to update other progress panels.");
      } catch {
        setMessage("Could not restore this file. Please select a valid CODEVISUAL backup.");
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  return (
    <section className="cv28-panel">
      <div className="cv28-heading">
        <div><span>STAGE 28</span><h2>User Accounts & Progress</h2>
          <p>Manage your learner profile and protect your progress with backups.</p></div>
        <b>PROFILE</b>
      </div>

      <div className="cv28-notice">
        <strong>Local learner profile</strong>
        <p>This version stores profile and progress data in your browser. It does not create online accounts or synchronize between devices.</p>
      </div>

      <div className="cv28-form">
        <label>Display name
          <input value={profile.name} onChange={e => {
            setProfile({ ...profile, name: e.target.value }); setSaved(false);
          }} placeholder="Your name" />
        </label>
        <label>Email address
          <input type="email" value={profile.email} onChange={e => {
            setProfile({ ...profile, email: e.target.value }); setSaved(false);
          }} placeholder="you@example.com" />
        </label>
        <label>Learning goal
          <input value={profile.goal} onChange={e => {
            setProfile({ ...profile, goal: e.target.value }); setSaved(false);
          }} placeholder="Your learning goal" />
        </label>
        <button onClick={saveProfile}>Save Profile</button>
      </div>

      <div className="cv28-actions">
        <article>
          <h3>Export your progress</h3>
          <p>Download a JSON backup of CODEVISUAL progress stored in this browser.</p>
          <button onClick={exportProgress}>↓ Download Backup</button>
        </article>
        <article>
          <h3>Restore your progress</h3>
          <p>Import a previously downloaded CODEVISUAL backup.</p>
          <label className="cv28-upload">↑ Choose Backup File
            <input type="file" accept=".json,application/json" onChange={importProgress} />
          </label>
        </article>
      </div>

      <div className="cv28-status">{saved ? "✓ " : "● "}{message}</div>
    </section>
  );
}

