import { useEffect, useState } from "react";
import {
  User,
  Target,
  Clock,
  BookOpen,
  Trophy,
  Flame,
  CheckCircle2,
  Circle,
  Plus,
  Pencil,
  GraduationCap,
  CalendarDays
} from "lucide-react";

type Activity = {
  id: number;
  title: string;
  minutes: number;
  date: string;
};

type GoalTask = {
  id: number;
  title: string;
  done: boolean;
};

const STORAGE_KEY = "codevisual-stage15-dashboard";

const todayKey = () => new Date().toISOString().slice(0, 10);

function loadDashboard() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === "object" && parsed.date !== todayKey()) {
        return {
          ...parsed,
          completed: 0,
          date: todayKey(),
          tasks: Array.isArray(parsed.tasks)
            ? parsed.tasks.map((task: GoalTask) => ({ ...task, done: false }))
            : []
        };
      }
      return parsed;
    }
  } catch {
    // Start with fresh dashboard data if saved data is invalid.
  }

  return {
    name: "Learner",
    goal: 60,
    completed: 0,
    date: todayKey(),
    activities: [] as Activity[],
    tasks: [
      { id: 1, title: "Practice Python for 15 minutes", done: false },
      { id: 2, title: "Complete one learning lesson", done: false },
      { id: 3, title: "Try a coding challenge", done: false }
    ] as GoalTask[]
  };
}

export default function StudentDashboard() {
  const [data, setData] = useState(loadDashboard);
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState(data.name);
  const [newTask, setNewTask] = useState("");

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);


  const completedTasks = data.tasks.filter(
    (task: GoalTask) => task.done
  ).length;

  const progress = Math.min(
    100,
    Math.round((data.completed / Math.max(1, data.goal)) * 100)
  );

  const totalMinutes = data.activities.reduce(
    (sum: number, activity: Activity) => sum + activity.minutes,
    0
  );

  function addLearningSession(minutes: number) {
    const activity: Activity = {
      id: Date.now(),
      title: `Python learning session (${minutes} min)`,
      minutes,
      date: new Date().toLocaleString()
    };

    setData((old: ReturnType<typeof loadDashboard>) => ({
      ...old,
      completed: old.completed + minutes,
      activities: [activity, ...old.activities].slice(0, 20)
    }));
  }

  function saveName() {
    const cleaned = newName.trim();
    if (cleaned) {
      setData((old: ReturnType<typeof loadDashboard>) => ({
        ...old,
        name: cleaned
      }));
    }
    setEditingName(false);
  }

  function toggleTask(id: number) {
    setData((old: ReturnType<typeof loadDashboard>) => ({
      ...old,
      tasks: old.tasks.map((task: GoalTask) =>
        task.id === id ? { ...task, done: !task.done } : task
      )
    }));
  }

  function addTask() {
    if (!newTask.trim()) return;

    setData((old: ReturnType<typeof loadDashboard>) => ({
      ...old,
      tasks: [
        ...old.tasks,
        {
          id: Date.now(),
          title: newTask.trim(),
          done: false
        }
      ]
    }));

    setNewTask("");
  }

  return (
    <section className="student-dashboard">
      <div className="dashboard-heading">
        <div>
          <span className="dashboard-eyebrow">
            <GraduationCap size={15} /> YOUR LEARNING SPACE
          </span>
          <h2>Student Dashboard</h2>
          <p>Track your learning routine and keep moving forward.</p>
        </div>
        <div className="dashboard-date">
          <CalendarDays size={16} />
          {new Date().toLocaleDateString(undefined, {
            weekday: "long",
            month: "short",
            day: "numeric"
          })}
        </div>
      </div>

      <div className="dashboard-profile">
        <div className="dashboard-avatar">
          <User size={27} />
        </div>
        <div className="dashboard-profile-info">
          <span>WELCOME BACK</span>
          {editingName ? (
            <div className="dashboard-name-edit">
              <input
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") saveName();
                }}
                aria-label="Student name"
              />
              <button onClick={saveName}>Save</button>
            </div>
          ) : (
            <h3>
              {data.name}
              <button
                className="dashboard-edit-button"
                onClick={() => {
                  setNewName(data.name);
                  setEditingName(true);
                }}
                aria-label="Edit student name"
              >
                <Pencil size={14} />
              </button>
            </h3>
          )}
          <p>Every step forward makes you a better programmer.</p>
        </div>
      </div>

      <div className="dashboard-stats">
        <div className="dashboard-stat">
          <span className="dashboard-stat-icon purple">
            <Clock size={19} />
          </span>
          <div>
            <strong>{data.completed} min</strong>
            <small>Today's learning</small>
          </div>
        </div>

        <div className="dashboard-stat">
          <span className="dashboard-stat-icon blue">
            <Target size={19} />
          </span>
          <div>
            <strong>{progress}%</strong>
            <small>Daily goal progress</small>
          </div>
        </div>

        <div className="dashboard-stat">
          <span className="dashboard-stat-icon green">
            <CheckCircle2 size={19} />
          </span>
          <div>
            <strong>{completedTasks}/{data.tasks.length}</strong>
            <small>Goals completed</small>
          </div>
        </div>

        <div className="dashboard-stat">
          <span className="dashboard-stat-icon orange">
            <Flame size={19} />
          </span>
          <div>
            <strong>{totalMinutes} min</strong>
            <small>Total tracked time</small>
          </div>
        </div>
      </div>

      <div className="dashboard-main-grid">
        <div className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <h3><Target size={18} /> Daily Learning Goal</h3>
              <p>Build a consistent coding habit.</p>
            </div>
          </div>

          <div className="dashboard-goal-number">
            <strong>{data.completed}</strong>
            <span> / {data.goal} minutes</span>
          </div>

          <div className="dashboard-progress-track">
            <div
              className="dashboard-progress-fill"
              style={{ width: `${progress}%` }}
            />
          </div>

          <p className="dashboard-progress-caption">
            {progress >= 100
              ? "Daily goal completed. Excellent work!"
              : `${Math.max(0, data.goal - data.completed)} minutes remaining`}
          </p>

          <div className="dashboard-session-buttons">
            <button onClick={() => addLearningSession(15)}>
              <Plus size={15} /> Add 15 min
            </button>
            <button onClick={() => addLearningSession(30)}>
              <Plus size={15} /> Add 30 min
            </button>
          </div>

          <label className="dashboard-goal-label">
            Daily target
            <select
              value={data.goal}
              onChange={(event) =>
                setData((old: ReturnType<typeof loadDashboard>) => ({
                  ...old,
                  goal: Number(event.target.value)
                }))
              }
            >
              <option value={30}>30 minutes</option>
              <option value={60}>60 minutes</option>
              <option value={90}>90 minutes</option>
              <option value={120}>120 minutes</option>
            </select>
          </label>
        </div>

        <div className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <h3><BookOpen size={18} /> Today's Learning Plan</h3>
              <p>Check off your learning tasks.</p>
            </div>
          </div>

          <div className="dashboard-task-list">
            {data.tasks.map((task: GoalTask) => (
              <button
                key={task.id}
                className={`dashboard-task ${task.done ? "is-done" : ""}`}
                onClick={() => toggleTask(task.id)}
              >
                {task.done
                  ? <CheckCircle2 size={19} />
                  : <Circle size={19} />}
                <span>{task.title}</span>
              </button>
            ))}
          </div>

          <div className="dashboard-add-task">
            <input
              value={newTask}
              onChange={(event) => setNewTask(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") addTask();
              }}
              placeholder="Add a learning task..."
              aria-label="New learning task"
            />
            <button onClick={addTask} aria-label="Add task">
              <Plus size={18} />
            </button>
          </div>
        </div>
      </div>

      <div className="dashboard-panel dashboard-history">
        <div className="dashboard-panel-heading">
          <div>
            <h3><Trophy size={18} /> Learning History</h3>
            <p>Your recent sessions recorded in this dashboard.</p>
          </div>
        </div>

        {data.activities.length === 0 ? (
          <div className="dashboard-empty">
            <Clock size={24} />
            <strong>No learning sessions recorded yet</strong>
            <span>Use the session buttons above to track your learning time.</span>
          </div>
        ) : (
          <div className="dashboard-activity-list">
            {data.activities.map((activity: Activity) => (
              <div className="dashboard-activity" key={activity.id}>
                <span className="dashboard-activity-icon">
                  <BookOpen size={17} />
                </span>
                <div>
                  <strong>{activity.title}</strong>
                  <small>{activity.date}</small>
                </div>
                <b>{activity.minutes} min</b>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="dashboard-footnote">
        Dashboard data is saved in this browser. Learning time is tracked
        when you add a session; it is not automatically measured.
      </p>
    </section>
  );
}
