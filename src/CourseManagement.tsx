import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Search,
  GraduationCap,
  Clock,
  CheckCircle2,
  Circle,
  Play,
  Lock,
  Award,
  ChevronDown
} from "lucide-react";

type Level = "Beginner" | "Intermediate" | "Advanced";

type Course = {
  id: string;
  title: string;
  description: string;
  level: Level;
  duration: string;
  lessons: string[];
  objectives: string[];
};

type CourseProgress = {
  enrolled: string[];
  completed: Record<string, string[]>;
};

const COURSES: Course[] = [
  {
    id: "python-foundations",
    title: "Python Foundations",
    description: "Start programming with Python and learn the essential building blocks.",
    level: "Beginner",
    duration: "2 hours",
    lessons: [
      "Introduction to Python",
      "Variables and Data Types",
      "Working with Strings",
      "Numbers and Operators",
      "Getting User Input",
      "Your First Python Project"
    ],
    objectives: [
      "Understand basic Python syntax",
      "Create and use variables",
      "Work with common data types",
      "Build a small Python program"
    ]
  },
  {
    id: "python-control-flow",
    title: "Conditions and Loops",
    description: "Make programs smarter using decisions, loops, and logical operators.",
    level: "Beginner",
    duration: "2.5 hours",
    lessons: [
      "Boolean Values",
      "If and Else Statements",
      "Elif Conditions",
      "For Loops",
      "While Loops",
      "Break and Continue"
    ],
    objectives: [
      "Write conditional statements",
      "Repeat tasks with loops",
      "Use logical operators",
      "Solve basic programming problems"
    ]
  },
  {
    id: "python-functions",
    title: "Functions and Modules",
    description: "Organize code into reusable functions and understand Python modules.",
    level: "Intermediate",
    duration: "3 hours",
    lessons: [
      "Creating Functions",
      "Parameters and Arguments",
      "Return Values",
      "Variable Scope",
      "Built-in Modules",
      "Creating Your Own Modules"
    ],
    objectives: [
      "Design reusable functions",
      "Pass information into functions",
      "Return results from functions",
      "Organize code into modules"
    ]
  },
  {
    id: "python-collections",
    title: "Python Data Collections",
    description: "Learn how to store, access, and manipulate groups of data.",
    level: "Intermediate",
    duration: "3.5 hours",
    lessons: [
      "Working with Lists",
      "List Methods",
      "Tuples",
      "Sets",
      "Dictionaries",
      "Nested Collections"
    ],
    objectives: [
      "Choose the right data structure",
      "Manipulate lists and dictionaries",
      "Understand sets and tuples",
      "Work with nested data"
    ]
  },
  {
    id: "python-oop",
    title: "Object-Oriented Python",
    description: "Learn classes, objects, inheritance, and practical object-oriented design.",
    level: "Advanced",
    duration: "4 hours",
    lessons: [
      "Classes and Objects",
      "Constructors",
      "Instance Attributes",
      "Methods",
      "Inheritance",
      "Encapsulation and Polymorphism"
    ],
    objectives: [
      "Create classes and objects",
      "Use constructors and methods",
      "Understand inheritance",
      "Structure larger Python programs"
    ]
  },
  {
    id: "python-projects",
    title: "Advanced Python Projects",
    description: "Apply your knowledge by planning and building practical Python projects.",
    level: "Advanced",
    duration: "5 hours",
    lessons: [
      "Project Planning",
      "Working with Files",
      "Error Handling",
      "Using External Libraries",
      "Building a Command-Line App",
      "Final Python Project"
    ],
    objectives: [
      "Plan a complete programming project",
      "Read and write files",
      "Handle program errors",
      "Build a practical application"
    ]
  }
];

const STORAGE_KEY = "codevisual-stage16-courses";

function loadProgress(): CourseProgress {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        enrolled: Array.isArray(parsed.enrolled) ? parsed.enrolled : [],
        completed: parsed.completed && typeof parsed.completed === "object"
          ? parsed.completed
          : {}
      };
    }
  } catch {
    // Use fresh progress if stored data cannot be read.
  }

  return { enrolled: [], completed: {} };
}

export default function CourseManagement() {
  const [progress, setProgress] = useState<CourseProgress>(loadProgress);
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("All");
  const [selectedCourse, setSelectedCourse] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  }, [progress]);

  const filteredCourses = useMemo(() => {
    const query = search.trim().toLowerCase();

    return COURSES.filter((course) => {
      const matchesLevel = level === "All" || course.level === level;
      const matchesSearch =
        !query ||
        course.title.toLowerCase().includes(query) ||
        course.description.toLowerCase().includes(query) ||
        course.lessons.some((lesson) => lesson.toLowerCase().includes(query));

      return matchesLevel && matchesSearch;
    });
  }, [search, level]);

  const enrolledCourses = COURSES.filter((course) =>
    progress.enrolled.includes(course.id)
  );

  const completedLessons = Object.values(progress.completed)
    .reduce((total, lessons) => total + lessons.length, 0);

  function isEnrolled(courseId: string) {
    return progress.enrolled.includes(courseId);
  }

  function getCompleted(course: Course) {
    return progress.completed[course.id] || [];
  }

  function getPercentage(course: Course) {
    return Math.round(
      (getCompleted(course).length / course.lessons.length) * 100
    );
  }

  function enroll(courseId: string) {
    setProgress((old) => ({
      ...old,
      enrolled: old.enrolled.includes(courseId)
        ? old.enrolled
        : [...old.enrolled, courseId]
    }));
    setSelectedCourse(courseId);
  }

  function toggleLesson(courseId: string, lesson: string) {
    setProgress((old) => {
      const current = old.completed[courseId] || [];
      const updated = current.includes(lesson)
        ? current.filter((item) => item !== lesson)
        : [...current, lesson];

      return {
        ...old,
        completed: {
          ...old.completed,
          [courseId]: updated
        }
      };
    });
  }

  const activeCourse = COURSES.find(
    (course) => course.id === selectedCourse
  );

  return (
    <section className="course-management">
      <div className="course-heading">
        <div>
          <span className="course-eyebrow">
            <GraduationCap size={15} /> YOUR LEARNING PATH
          </span>
          <h2>Course Management</h2>
          <p>Choose a course, follow its lessons, and track your progress.</p>
        </div>
        <div className="course-heading-icon">
          <BookOpen size={25} />
        </div>
      </div>

      <div className="course-overview">
        <div className="course-overview-card">
          <BookOpen size={19} />
          <div>
            <strong>{enrolledCourses.length}</strong>
            <span>Enrolled courses</span>
          </div>
        </div>
        <div className="course-overview-card">
          <CheckCircle2 size={19} />
          <div>
            <strong>{completedLessons}</strong>
            <span>Lessons completed</span>
          </div>
        </div>
        <div className="course-overview-card">
          <Award size={19} />
          <div>
            <strong>{enrolledCourses.filter((course) => getPercentage(course) === 100).length}</strong>
            <span>Courses completed</span>
          </div>
        </div>
      </div>

      <div className="course-toolbar">
        <div className="course-search">
          <Search size={17} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search courses or lessons..."
            aria-label="Search courses"
          />
        </div>

        <div className="course-filter">
          <GraduationCap size={16} />
          <select
            value={level}
            onChange={(event) => setLevel(event.target.value)}
            aria-label="Filter by difficulty"
          >
            <option value="All">All levels</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
          <ChevronDown size={14} />
        </div>
      </div>

      {activeCourse && isEnrolled(activeCourse.id) && (
        <div className="course-detail-panel">
          <div className="course-detail-heading">
            <div>
              <span className="course-eyebrow">YOUR COURSE</span>
              <h3>{activeCourse.title}</h3>
              <p>{activeCourse.description}</p>
            </div>
            <button
              className="course-close-button"
              onClick={() => setSelectedCourse(null)}
            >
              Close
            </button>
          </div>

          <div className="course-detail-columns">
            <div>
              <h4>Course lessons</h4>
              <div className="course-lesson-list">
                {activeCourse.lessons.map((lesson, index) => {
                  const done = getCompleted(activeCourse).includes(lesson);

                  return (
                    <button
                      key={lesson}
                      className={`course-lesson ${done ? "completed" : ""}`}
                      onClick={() => toggleLesson(activeCourse.id, lesson)}
                    >
                      {done
                        ? <CheckCircle2 size={18} />
                        : <Circle size={18} />}
                      <span>{index + 1}. {lesson}</span>
                      <small>{done ? "Completed" : "Mark done"}</small>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="course-objectives">
              <h4>What you will learn</h4>
              {activeCourse.objectives.map((objective) => (
                <p key={objective}>
                  <CheckCircle2 size={15} /> {objective}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="course-section-title">
        <div>
          <h3>Explore Python Courses</h3>
          <p>{filteredCourses.length} courses available</p>
        </div>
      </div>

      {filteredCourses.length === 0 ? (
        <div className="course-no-results">
          No courses match your search. Try another keyword or level.
        </div>
      ) : (
        <div className="course-grid">
          {filteredCourses.map((course) => {
            const enrolled = isEnrolled(course.id);
            const percentage = getPercentage(course);

            return (
              <article className="course-card" key={course.id}>
                <div className={`course-card-top ${course.level.toLowerCase()}`}>
                  <span className="course-card-icon">
                    <BookOpen size={24} />
                  </span>
                  <span className={`course-level ${course.level.toLowerCase()}`}>
                    {course.level}
                  </span>
                </div>

                <div className="course-card-content">
                  <h3>{course.title}</h3>
                  <p>{course.description}</p>

                  <div className="course-meta">
                    <span><Clock size={14} /> {course.duration}</span>
                    <span><BookOpen size={14} /> {course.lessons.length} lessons</span>
                  </div>

                  {enrolled && (
                    <div className="course-card-progress">
                      <div className="course-progress-label">
                        <span>Your progress</span>
                        <strong>{percentage}%</strong>
                      </div>
                      <div className="course-progress-track">
                        <div style={{ width: `${percentage}%` }} />
                      </div>
                    </div>
                  )}

                  {enrolled ? (
                    <button
                      className="course-action enrolled"
                      onClick={() => setSelectedCourse(course.id)}
                    >
                      <Play size={16} /> Continue learning
                    </button>
                  ) : (
                    <button
                      className="course-action"
                      onClick={() => enroll(course.id)}
                    >
                      <GraduationCap size={16} /> Enroll in course
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="course-note">
        <Lock size={15} />
        Course enrollment and lesson progress are saved in this browser.
        Lesson completion is tracked when you mark a lesson as done.
      </div>
    </section>
  );
}
