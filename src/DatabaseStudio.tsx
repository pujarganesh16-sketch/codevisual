import { useState } from "react";

type Student = {
  id: number;
  name: string;
  course: string;
  score: number;
};

const initialRows: Student[] = [
  { id: 1, name: "Aarav", course: "Python", score: 92 },
  { id: 2, name: "Diya", course: "Web Development", score: 88 },
  { id: 3, name: "Kabir", course: "Database", score: 76 },
  { id: 4, name: "Meera", course: "Python", score: 95 },
  { id: 5, name: "Ishaan", course: "Web Development", score: 81 },
  { id: 6, name: "Anaya", course: "Database", score: 89 }
];

const presets = [
  { label: "Show all students", query: "SELECT * FROM students;" },
  { label: "Filter by course", query: "SELECT * FROM students WHERE course = 'Python';" },
  { label: "Sort by score", query: "SELECT * FROM students ORDER BY score DESC;" },
  { label: "Top three students", query: "SELECT * FROM students ORDER BY score DESC LIMIT 3;" },
  { label: "Count students", query: "SELECT COUNT(*) FROM students;" },
  { label: "Find names", query: "SELECT name, score FROM students WHERE score >= 85;" }
];

export default function DatabaseStudio() {
  const [query, setQuery] = useState("SELECT * FROM students;");
  const [result, setResult] = useState<Student[]>(initialRows);
  const [columns, setColumns] = useState<string[]>(["id", "name", "course", "score"]);
  const [message, setMessage] = useState("Sample students table loaded. Run a query to explore the data.");
  const [hasRun, setHasRun] = useState(false);
  const [selectedLesson, setSelectedLesson] = useState("SELECT");

  const lessons = [
    { name: "SELECT", description: "Retrieve columns and rows from a table." },
    { name: "WHERE", description: "Filter records using conditions such as =, >, <, and LIKE." },
    { name: "ORDER BY", description: "Sort query results in ascending or descending order." },
    { name: "LIMIT", description: "Restrict the number of returned records." },
    { name: "COUNT", description: "Count the number of records that match a query." },
    { name: "JOIN", description: "Combine related records from two or more tables." },
    { name: "INSERT", description: "Learn the SQL syntax for adding a record." },
    { name: "UPDATE", description: "Learn the SQL syntax for changing records." },
    { name: "DELETE", description: "Learn the SQL syntax for deleting records." }
  ];

  const execute = () => {
    const sql = query.trim().replace(/;$/, "");
    const normalized = sql.toLowerCase();

    if (!normalized.startsWith("select ")) {
      setMessage("Learning simulation only: INSERT, UPDATE, and DELETE are not executed. Try a SELECT query to explore the sample data safely.");
      setHasRun(true);
      return;
    }

    if (/\bjoin\b/.test(normalized)) {
      setMessage("JOIN concept: JOIN combines rows from related tables using a matching key. This sample workspace contains one table, so multi-table JOIN execution is not available yet.");
      setResult([]);
      setColumns([]);
      setHasRun(true);
      return;
    }

    if (!/\bfrom\s+students\b/.test(normalized)) {
      setMessage("This simulator supports the sample table named students. Try: SELECT * FROM students;");
      setHasRun(true);
      return;
    }

    let rows = [...initialRows];

    const whereMatch = sql.match(/\bwhere\s+(.+?)(?=\s+order\s+by\b|\s+limit\b|$)/i);
    if (whereMatch) {
      const condition = whereMatch[1].trim();
      const match = condition.match(/^(id|name|course|score)\s*(=|!=|>=|<=|>|<|like)\s*('?[^']*?'?|\d+(?:\.\d+)?)$/i);

      if (!match) {
        setMessage("Unsupported WHERE condition. Try: WHERE course = 'Python' or WHERE score >= 85");
        setHasRun(true);
        return;
      }

      const [, field, operator, rawValue] = match;
      const value = rawValue.replace(/^'|'$/g, "");
      rows = rows.filter(row => {
        const actual = row[field.toLowerCase() as keyof Student];
        if (operator.toLowerCase() === "like") {
          const pattern = value.replace(/%/g, "").toLowerCase();
          return String(actual).toLowerCase().includes(pattern);
        }
        if (typeof actual === "number") {
          const expected = Number(value);
          if (operator === "=") return actual === expected;
          if (operator === "!=") return actual !== expected;
          if (operator === ">") return actual > expected;
          if (operator === "<") return actual < expected;
          if (operator === ">=") return actual >= expected;
          if (operator === "<=") return actual <= expected;
        } else {
          const a = String(actual).toLowerCase();
          const b = value.toLowerCase();
          if (operator === "=") return a === b;
          if (operator === "!=") return a !== b;
          if (operator === "like") return a.includes(b.replace(/%/g, ""));
        }
        return false;
      });
    }

    const orderMatch = sql.match(/\border\s+by\s+(id|name|course|score)(?:\s+(asc|desc))?/i);
    if (orderMatch) {
      const [, field, direction] = orderMatch;
      const key = field.toLowerCase() as keyof Student;
      rows.sort((a, b) => {
        const av = a[key];
        const bv = b[key];
        const comparison = typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv));
        return direction?.toLowerCase() === "desc" ? -comparison : comparison;
      });
    }

    const countRequested = /\bcount\s*\(/i.test(sql);
    if (countRequested) {
      setColumns(["count"]);
      setResult([{ id: 1, name: String(rows.length), course: "", score: rows.length }]);
      setMessage(`Query executed. ${rows.length} matching record(s) counted.`);
      setHasRun(true);
      return;
    }

    const limitMatch = sql.match(/\blimit\s+(\d+)/i);
    if (limitMatch) rows = rows.slice(0, Number(limitMatch[1]));

    const selectMatch = sql.match(/^select\s+(.+?)\s+from\b/i);
    const selected = selectMatch?.[1].trim() || "*";
    const available = ["id", "name", "course", "score"];
    const requestedColumns = selected === "*"
      ? available
      : selected.split(",").map(item => item.trim().toLowerCase());

    if (requestedColumns.some(item => !available.includes(item))) {
      setMessage("Unknown column. Available columns: id, name, course, score.");
      setHasRun(true);
      return;
    }

    setColumns(requestedColumns);
    setResult(rows);
    setMessage(`Query executed successfully. ${rows.length} record(s) returned.`);
    setHasRun(true);
  };

  function resetDatabase() {
    setQuery("SELECT * FROM students;");
    setResult(initialRows);
    setColumns(["id", "name", "course", "score"]);
    setMessage("Sample students table loaded. Run a query to explore the data.");
    setHasRun(false);
    setSelectedLesson("SELECT");
  }

  const examples = lessons.find(item => item.name === selectedLesson)?.description || "";

  const choosePreset = (preset: typeof presets[number]) => {
    setQuery(preset.query);
    setSelectedLesson(preset.query.includes("COUNT") ? "COUNT" : preset.query.includes("WHERE") ? "WHERE" : preset.query.includes("ORDER BY") ? "ORDER BY" : "SELECT");
    setHasRun(false);
  };

  return (
    <div className="cv50-workspace">
      <div className="cv50-heading">
        <div>
          <span className="cv50-eyebrow">DATABASE LEARNING ENVIRONMENT</span>
          <h1>Database Studio</h1>
          <p>Practice SQL queries using a safe sample database.</p>
        </div>
        <span className="cv50-tag">SQL PLAYGROUND</span>
      </div>

      <div className="cv50-grid">
        <section className="cv50-panel">
          <h2>SQL Query Editor</h2>
          <textarea className="cv50-editor cv50-sql-editor" value={query} onChange={event => setQuery(event.target.value)} spellCheck={false} />
          <div className="cv50-actions">
            <button className="cv50-primary" onClick={execute}>Run SQL Query</button>
            <button className="cv50-secondary" onClick={resetDatabase}>Reset Workspace</button>
          </div>
          <h3>Query Examples</h3>
          <div className="cv50-preset-list">
            {presets.map(preset => (
              <button key={preset.label} className="cv50-preset" onClick={() => choosePreset(preset)}>{preset.label}</button>
            ))}
          </div>
          <div className="cv50-message">{message}</div>
        </section>

        <section className="cv50-panel">
          <h2>SQL Concepts</h2>
          <div className="cv50-concept-list">
            {lessons.map(item => (
              <button key={item.name} className={selectedLesson === item.name ? "cv50-concept active" : "cv50-concept"} onClick={() => setSelectedLesson(item.name)}>{item.name}</button>
            ))}
          </div>
          <div className="cv50-concept-detail">
            <h3>{selectedLesson}</h3>
            <p>{examples}</p>
            <pre>{selectedLesson === "JOIN"
              ? "SELECT students.name, results.score\nFROM students\nJOIN results ON students.id = results.student_id;"
              : selectedLesson === "INSERT"
              ? "INSERT INTO students (id, name, course, score)\nVALUES (7, 'Riya', 'Python', 91);"
              : selectedLesson === "UPDATE"
              ? "UPDATE students\nSET score = 95\nWHERE id = 1;"
              : selectedLesson === "DELETE"
              ? "DELETE FROM students\nWHERE id = 1;"
              : `SELECT * FROM students\n${selectedLesson === "WHERE" ? "WHERE score >= 85;" : selectedLesson === "ORDER BY" ? "ORDER BY score DESC;" : selectedLesson === "LIMIT" ? "LIMIT 3;" : selectedLesson === "COUNT" ? "WHERE course = 'Python';" : ";"}`}</pre>
          </div>
        </section>
      </div>

      <section className="cv50-panel cv50-results">
        <div className="cv50-heading compact">
          <div><h2>Query Results</h2><p>{hasRun ? `${result.length} displayed row(s)` : "Sample table: students"}</p></div>
        </div>
        {columns.length > 0 ? (
          <div className="cv50-table-wrap">
            <table className="cv50-table">
              <thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
              <tbody>
                {result.map((row, index) => (
                  <tr key={`${row.id}-${index}`}>
                    {columns.map(column => <td key={column}>{column === "count" ? row.name : String(row[column as keyof Student])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="cv50-note">No result table is available for this query.</p>}
      </section>
      <p className="cv50-note">This is a local SQL learning simulator. Queries do not connect to or modify a real database. SELECT supports the sample students table; JOIN and data-changing statements are currently demonstrations.</p>
    </div>
  );
}


