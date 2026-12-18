import type { WebDevFiles, WebDevLessonId } from "./webDevelopmentStudioCore";

export interface WebDevLesson {
  id: WebDevLessonId;
  title: string;
  description: string;
  understand: string;
  deeper: string;
  topics: string[];
  challenge: string;
  hint: string;
  expected: string;
  starter: WebDevFiles;
}

export const WEB_DEV_LESSONS: WebDevLesson[] = [
  {
    id: "html",
    title: "HTML Structure",
    description: "Build a meaningful page structure with semantic HTML.",
    understand: "HTML describes the content and meaning of a page. Elements such as header, nav, main, article, and footer help browsers and assistive technology understand how the content is organized.",
    deeper: "Prefer semantic elements when they describe the content better than a generic div. Use headings in a logical order, give form controls labels, and provide useful alternative text for meaningful images.",
    topics: ["Document structure", "Elements and attributes", "Headings and paragraphs", "Links and images", "Lists and tables", "Semantic sections", "Navigation"],
    challenge: "Add a navigation list with links to the About and Projects sections. Give each destination a matching id.",
    hint: "Use a nav element containing ul, li, and a elements. The href value should match the id of the destination section.",
    expected: "The page has a clear header, working in-page navigation, a main content area, and a footer.",
    starter: {
      html: `<!doctype html>\n<html lang="en">\n<head>\n  <title>My profile</title>\n</head>\n<body>\n  <header>\n    <p>MY PORTFOLIO</p>\n    <h1>Hello, I'm Alex.</h1>\n  </header>\n  <main>\n    <section id="about">\n      <h2>About me</h2>\n      <p>I enjoy turning ideas into useful websites.</p>\n    </section>\n    <section id="projects">\n      <h2>Projects</h2>\n      <ul><li>Personal portfolio</li><li>Weather dashboard</li></ul>\n    </section>\n  </main>\n  <footer><p>Made while learning HTML.</p></footer>\n</body>\n</html>`,
      css: `body {\n  margin: 0;\n  padding: 40px;\n  font-family: system-ui, sans-serif;\n  color: #172033;\n  background: #f4f7fb;\n}\nheader, main, footer { max-width: 760px; margin: 0 auto 24px; }\nsection { padding: 20px; background: white; border-radius: 14px; margin: 16px 0; }`,
      javascript: `const heading = document.querySelector("h1");\nconsole.log("Page heading:", heading?.textContent);`,
    },
  },
  {
    id: "css",
    title: "CSS Styling",
    description: "Use selectors, the box model, typography, color, and motion to shape a page.",
    understand: "CSS controls how HTML looks. Selectors choose which elements to style, while declarations set properties such as color, spacing, borders, and layout.",
    deeper: "The box model includes content, padding, border, and margin. Use box-sizing: border-box for predictable sizing, keep contrast readable, and use :focus-visible so keyboard users can see where they are.",
    topics: ["Selectors", "Colors and backgrounds", "Typography", "Borders", "Margin and padding", "Box model", "Positioning", "Pseudo-classes", "Transitions and animation"],
    challenge: "Give the card a visible focus state, add a subtle hover transition, and create a second card with a different accent color.",
    hint: "Try :hover and :focus-visible selectors, and transition: transform 180ms ease, box-shadow 180ms ease.",
    expected: "The card has clear hierarchy, comfortable spacing, visible focus styling, and a gentle hover response.",
    starter: {
      html: `<main class="page">\n  <article class="card">\n    <span class="eyebrow">DESIGN NOTES</span>\n    <h1>Make it clear.</h1>\n    <p>Good styling makes useful information easier to understand.</p>\n    <a class="action" href="#details">Explore the details</a>\n  </article>\n</main>`,
      css: `* { box-sizing: border-box; }\nbody { margin: 0; font-family: system-ui, sans-serif; background: #10172a; color: #172033; }\n.page { min-height: 100vh; display: grid; place-items: center; padding: 24px; }\n.card { max-width: 440px; padding: 34px; border-radius: 22px; background: #fff; box-shadow: 0 24px 70px #0005; }\n.eyebrow { color: #6854cf; font-size: 12px; font-weight: 800; letter-spacing: .14em; }\nh1 { margin: 12px 0; font-size: clamp(30px, 7vw, 48px); }\np { color: #566079; line-height: 1.7; }\n.action { display: inline-block; margin-top: 12px; padding: 12px 16px; border-radius: 10px; background: #6854cf; color: white; text-decoration: none; }\n.action:hover, .action:focus-visible { background: #4735a9; transform: translateY(-2px); }\n.action { transition: background 180ms ease, transform 180ms ease; }`,
      javascript: `document.querySelector(".action")?.addEventListener("click", () => {\n  console.log("The styled link was activated.");\n});`,
    },
  },
  {
    id: "javascript",
    title: "JavaScript Interaction",
    description: "Make web pages respond to clicks, input, and other browser events.",
    understand: "JavaScript adds behavior. It can read page elements, respond to events, update text, calculate values, and show or hide content without reloading the page.",
    deeper: "Prefer addEventListener over inline event attributes. Query elements after the document is available, validate values from the page, and keep functions small enough to explain and test.",
    topics: ["Variables and data types", "Operators", "Conditions and loops", "Functions", "Arrays and objects", "DOM selection", "Events and handlers"],
    challenge: "Add a reset button that returns the counter to zero. Prevent the counter from going below zero.",
    hint: "Keep the count in a variable, update the text after each click, and use Math.max(0, count - 1) for the decrease action.",
    expected: "The counter increases and decreases when its buttons are clicked, and reset returns it to zero.",
    starter: {
      html: `<main class="counter-card">\n  <p class="eyebrow">INTERACTIVE DEMO</p>\n  <h1>Click counter</h1>\n  <output id="count" aria-live="polite">0</output>\n  <div class="buttons">\n    <button id="decrease" type="button">−</button>\n    <button id="increase" type="button">+</button>\n    <button id="reset" type="button">Reset</button>\n  </div>\n</main>`,
      css: `body { min-height: 100vh; margin: 0; display: grid; place-items: center; font-family: system-ui, sans-serif; background: #eef2ff; color: #1d2440; }\n.counter-card { text-align: center; padding: 32px; border-radius: 20px; background: white; box-shadow: 0 18px 45px #25305a1c; }\n.eyebrow { color: #6854cf; font-size: 11px; font-weight: 800; letter-spacing: .14em; }\noutput { display: block; margin: 12px; font-size: 64px; font-weight: 800; }\n.buttons { display: flex; gap: 8px; justify-content: center; }\nbutton { border: 0; border-radius: 10px; padding: 12px 16px; background: #6854cf; color: white; font: inherit; cursor: pointer; }\nbutton:focus-visible { outline: 3px solid #f0a43a; outline-offset: 3px; }`,
      javascript: `let count = 0;\nconst output = document.querySelector("#count");\nconst render = () => { output.textContent = String(count); };\ndocument.querySelector("#increase").addEventListener("click", () => { count += 1; render(); });\ndocument.querySelector("#decrease").addEventListener("click", () => { count = Math.max(0, count - 1); render(); });\ndocument.querySelector("#reset").addEventListener("click", () => { count = 0; render(); });`,
    },
  },
  {
    id: "forms",
    title: "Forms and Inputs",
    description: "Collect information with accessible controls and useful validation.",
    understand: "Forms group related controls and provide a standard way to collect information. Labels explain each field, input types help browsers choose the right keyboard, and required or pattern attributes provide native validation.",
    deeper: "Always connect labels to controls, use the correct input type, explain validation errors clearly, and never treat client-side validation as a substitute for server-side validation in a real application.",
    topics: ["Form elements", "Labels and inputs", "Input types", "Radio buttons and checkboxes", "Select and textarea", "Required fields", "Native and JavaScript validation"],
    challenge: "Require a name and valid email address, then show a confirmation message without reloading the preview.",
    hint: "Listen for the form submit event and call preventDefault only after the browser's built-in required and email validation succeeds.",
    expected: "The browser prevents invalid input, and a valid submission displays a confirmation in the page.",
    starter: {
      html: `<main class="form-card">\n  <h1>Join the updates</h1>\n  <p>Receive occasional notes about new projects.</p>\n  <form id="signup">\n    <label for="name">Your name</label>\n    <input id="name" name="name" autocomplete="name" required placeholder="Alex Morgan">\n    <label for="email">Email address</label>\n    <input id="email" name="email" type="email" autocomplete="email" required placeholder="alex@example.com">\n    <label class="check"><input id="updates" type="checkbox"> Send me project updates</label>\n    <button type="submit">Subscribe</button>\n    <p id="message" role="status" aria-live="polite"></p>\n  </form>\n</main>`,
      css: `body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 20px; box-sizing: border-box; font-family: system-ui, sans-serif; background: #edf3ff; color: #172033; }\n.form-card { width: min(100%, 430px); padding: 28px; border-radius: 18px; background: white; box-shadow: 0 18px 50px #24365a1b; }\nlabel { display: block; margin: 16px 0 6px; font-weight: 650; }\ninput:not([type=checkbox]) { width: 100%; box-sizing: border-box; padding: 12px; border: 1px solid #cbd3e2; border-radius: 9px; font: inherit; }\n.check { display: flex; align-items: center; gap: 8px; font-weight: 400; }\nbutton { margin-top: 18px; padding: 12px 18px; border: 0; border-radius: 9px; background: #5b4acb; color: white; font: inherit; cursor: pointer; }\n#message { color: #236b50; }`,
      javascript: `const form = document.querySelector("#signup");\nform.addEventListener("submit", (event) => {\n  event.preventDefault();\n  const name = document.querySelector("#name").value.trim();\n  document.querySelector("#message").textContent = name ? "Thanks, " + name + "! Your form is valid." : "Please enter your name.";\n});`,
    },
  },
  {
    id: "flexbox",
    title: "CSS Flexbox",
    description: "Align, distribute, and wrap interface elements with one-dimensional layouts.",
    understand: "Flexbox lays items out along a main axis and a cross axis. The container controls direction, spacing, wrapping, and alignment; individual items can grow or shrink to use available space.",
    deeper: "Use justify-content for the main axis and align-items for the cross axis. flex-wrap allows items to move to another line, while gap adds consistent spacing without margin workarounds.",
    topics: ["Flex containers and items", "flex-direction", "justify-content", "align-items and align-self", "flex-wrap", "gap", "flex-grow and flex-shrink", "flex-basis and shorthand"],
    challenge: "Change the cards to wrap on narrow screens and vertically center their content. Try changing flex-direction to column.",
    hint: "Put display: flex, flex-wrap: wrap, and gap on the parent. Use align-items and justify-content to control alignment.",
    expected: "Cards share a row when enough space is available and wrap naturally when the viewport becomes narrower.",
    starter: {
      html: `<main class="layout-demo">\n  <header><h1>Our services</h1><p>Flexible cards that adapt to available space.</p></header>\n  <section class="cards">\n    <article class="card"><span>01</span><h2>Design</h2><p>Plan a clear experience.</p></article>\n    <article class="card"><span>02</span><h2>Build</h2><p>Turn ideas into code.</p></article>\n    <article class="card"><span>03</span><h2>Improve</h2><p>Make every detail better.</p></article>\n  </section>\n</main>`,
      css: `* { box-sizing: border-box; }\nbody { margin: 0; padding: 28px; font-family: system-ui, sans-serif; color: #18213b; background: #f2f4fc; }\n.layout-demo { max-width: 980px; margin: auto; }\n.cards { display: flex; flex-wrap: wrap; justify-content: center; align-items: stretch; gap: 16px; }\n.card { flex: 1 1 210px; padding: 22px; border-radius: 16px; background: white; box-shadow: 0 10px 30px #202d5410; }\n.card span { color: #6b58d2; font-size: 12px; font-weight: 800; }\n.card p { color: #66708a; line-height: 1.6; }`,
      javascript: `console.log("Cards in this layout:", document.querySelectorAll(".card").length);`,
    },
  },
  {
    id: "responsive",
    title: "Responsive Design",
    description: "Adapt layouts to the viewport with flexible sizing and mobile-first breakpoints.",
    understand: "Responsive design lets one page work across different screen sizes. Flexible widths, relative units, responsive images, and media queries help the layout adapt instead of assuming one fixed screen size.",
    deeper: "Start with a comfortable narrow layout, then add breakpoints when the content needs more room. Prefer min(), max(), clamp(), grid, and flex wrapping over device-specific assumptions.",
    topics: ["Viewport and meta tag", "Percentages and relative units", "rem and em", "Viewport units", "Media queries", "Mobile-first CSS", "Responsive images", "CSS Grid fundamentals", "Breakpoints"],
    challenge: "Make the navigation wrap or collapse gracefully, stack the cards on a narrow screen, and use clamp() for the heading size.",
    hint: "Use a mobile-first base layout, then add @media (min-width: 700px) for the wider arrangement.",
    expected: "The same content is readable at mobile, tablet, and desktop widths without horizontal page overflow.",
    starter: {
      html: `<header class="site-header">\n  <a class="brand" href="#home">Northstar</a>\n  <nav aria-label="Main navigation"><a href="#work">Work</a><a href="#about">About</a><a href="#contact">Contact</a></nav>\n</header>\n<main id="home" class="content">\n  <section class="hero"><p class="eyebrow">RESPONSIVE BY DESIGN</p><h1>Good ideas fit every screen.</h1><p>Resize this preview to see the layout change.</p></section>\n  <section id="work" class="cards"><article>Plan clearly</article><article>Build carefully</article><article>Test everywhere</article></section>\n</main>`,
      css: `* { box-sizing: border-box; }\nbody { margin: 0; font-family: system-ui, sans-serif; color: #172033; background: #f5f7fc; }\n.site-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; padding: 18px clamp(16px, 5vw, 56px); background: white; }\n.brand { font-weight: 850; color: #5b4acb; text-decoration: none; }\nnav { display: flex; flex-wrap: wrap; gap: 16px; }\nnav a { color: #44506b; text-decoration: none; }\n.content { max-width: 1050px; margin: auto; padding: 28px clamp(16px, 5vw, 56px); }\n.hero { padding: clamp(24px, 6vw, 64px); border-radius: 22px; background: #e7e9ff; }\n.hero h1 { max-width: 680px; font-size: clamp(32px, 7vw, 64px); line-height: 1.04; }\n.cards { display: grid; grid-template-columns: 1fr; gap: 14px; margin-top: 18px; }\n.cards article { padding: 22px; border-radius: 14px; background: white; }\n@media (min-width: 700px) { .cards { grid-template-columns: repeat(3, 1fr); } }`,
      javascript: `console.log("Preview width:", window.innerWidth, "pixels");\nwindow.addEventListener("resize", () => console.log("New width:", window.innerWidth));`,
    },
  },
];

export interface WebDevCombinedProject {
  id: string;
  name: string;
  lesson: WebDevLessonId;
  description: string;
  files: WebDevFiles;
}

export const WEB_DEV_COMBINED_PROJECTS: WebDevCombinedProject[] = [
  {
    id: "portfolio", name: "Personal Portfolio", lesson: "html", description: "A personal introduction with project links and a contact section.",
    files: {
      html: `<header class="hero"><p class="eyebrow">HELLO, I'M ALEX</p><h1>I build thoughtful digital experiences.</h1><p>Frontend learner · Designer · Problem solver</p><a class="button" href="#projects">View my work</a></header><main><section id="projects"><h2>Selected projects</h2><div class="grid"><article><h3>Study Planner</h3><p>A focused way to organize learning.</p></article><article><h3>Travel Journal</h3><p>A small collection of memorable places.</p></article></div></section><section id="contact"><h2>Let's connect</h2><p>hello@example.com</p></section></main>`,
      css: `*{box-sizing:border-box}body{margin:0;background:#10172a;color:#f8f8ff;font-family:system-ui,sans-serif}.hero,main{max-width:980px;margin:auto;padding:clamp(24px,6vw,64px)}.hero{padding-top:90px;padding-bottom:90px}.eyebrow{color:#9adbd4;letter-spacing:.16em;font-size:12px;font-weight:800}.hero h1{max-width:760px;font-size:clamp(40px,8vw,78px);line-height:1.02}.hero p{color:#bbc5d7;line-height:1.7}.button{display:inline-block;margin-top:16px;padding:12px 18px;border-radius:10px;background:#7c69e9;color:white;text-decoration:none}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}.grid article{padding:22px;border-radius:16px;background:#202a42}section{margin:24px 0}`,
      javascript: `document.querySelectorAll(".grid article").forEach((card) => card.addEventListener("click", () => card.classList.toggle("selected")));`,
    },
  },
  {
    id: "landing", name: "Responsive Landing Page", lesson: "responsive", description: "A hero, feature grid, and responsive call to action.",
    files: {
      html: `<header><a class="brand" href="#top">Launchpad</a><nav><a href="#features">Features</a><a href="#start">Get started</a></nav></header><main id="top"><section class="hero"><span>BUILD SOMETHING GREAT</span><h1>Your next idea starts here.</h1><p>A clean, responsive landing page starter you can make your own.</p><a class="cta" href="#start">Explore the toolkit</a></section><section id="features" class="features"><article><h2>Plan</h2><p>Turn a rough thought into a clear direction.</p></article><article><h2>Create</h2><p>Build a real experience with simple tools.</p></article><article><h2>Share</h2><p>Bring your work to the people who need it.</p></article></section><section id="start"><h2>Ready to begin?</h2><p>Change the copy, colors, and layout to match your idea.</p></section></main>`,
      css: `*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;color:#18213b;background:#f6f7ff}header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px;padding:18px clamp(18px,5vw,64px);background:white}nav{display:flex;gap:18px;flex-wrap:wrap}a{color:inherit;text-decoration:none}.brand{font-weight:850;color:#6554c9}.hero{padding:clamp(46px,9vw,100px) clamp(20px,8vw,100px);background:linear-gradient(135deg,#e8e8ff,#d9f7f0)}.hero span{font-size:12px;font-weight:800;letter-spacing:.13em;color:#5142ae}.hero h1{max-width:750px;font-size:clamp(42px,8vw,76px);line-height:1.02}.hero p{max-width:580px;line-height:1.7;color:#59627b}.cta{display:inline-block;margin-top:16px;padding:13px 18px;border-radius:10px;background:#6554c9;color:white}.features{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px;padding:28px clamp(18px,5vw,64px)}.features article{padding:22px;border-radius:16px;background:white}main>section:last-child{padding:32px clamp(18px,5vw,64px) 60px}@media(max-width:520px){header{align-items:flex-start;flex-direction:column}}`,
      javascript: `document.querySelector(".cta")?.addEventListener("click", () => console.log("Landing page CTA selected"));`,
    },
  },
  {
    id: "calculator", name: "Interactive Calculator", lesson: "javascript", description: "A working four-operation calculator with input validation.",
    files: {
      html: `<main class="calculator"><p class="eyebrow">MINI PROJECT</p><h1>Quick calculator</h1><label for="first">First number</label><input id="first" type="number" value="12"><label for="second">Second number</label><input id="second" type="number" value="4"><div class="actions"><button data-op="+">Add</button><button data-op="-">Subtract</button><button data-op="*">Multiply</button><button data-op="/">Divide</button></div><output id="result" aria-live="polite">Choose an operation.</output></main>`,
      css: `body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;box-sizing:border-box;background:#eef2ff;font-family:system-ui,sans-serif;color:#1c2440}.calculator{width:min(100%,430px);padding:28px;border-radius:20px;background:white;box-shadow:0 18px 55px #23305b20}.eyebrow{color:#6554c9;font-size:11px;font-weight:850;letter-spacing:.15em}label{display:block;margin:14px 0 6px}input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #cbd2e3;border-radius:9px;font:inherit}.actions{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0}button{padding:10px 14px;border:0;border-radius:9px;background:#6554c9;color:white;font:inherit;cursor:pointer}output{display:block;padding:14px;border-radius:10px;background:#f1f0ff;font-weight:700}`,
      javascript: `const result = document.querySelector("#result");\ndocument.querySelectorAll("[data-op]").forEach((button) => {\n  button.addEventListener("click", () => {\n    const a = Number(document.querySelector("#first").value);\n    const b = Number(document.querySelector("#second").value);\n    const op = button.dataset.op;\n    if (!Number.isFinite(a) || !Number.isFinite(b)) { result.textContent = "Enter two valid numbers."; return; }\n    if (op === "/" && b === 0) { result.textContent = "Cannot divide by zero."; return; }\n    const value = op === "+" ? a + b : op === "-" ? a - b : op === "*" ? a * b : a / b;\n    result.textContent = String(value);\n  });\n});`,
    },
  },
  {
    id: "registration", name: "Registration Form", lesson: "forms", description: "A sign-up form with native validation and an in-page success state.",
    files: {
      html: `<main class="form-card"><h1>Create your account</h1><p>All fields are validated in the browser.</p><form id="register"><label for="full-name">Full name</label><input id="full-name" required minlength="2" autocomplete="name"><label for="email-address">Email</label><input id="email-address" type="email" required autocomplete="email"><label for="password">Password</label><input id="password" type="password" required minlength="8" autocomplete="new-password"><button type="submit">Create account</button><p id="status" role="status"></p></form></main>`,
      css: `body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;box-sizing:border-box;background:#eef2ff;font-family:system-ui,sans-serif;color:#1d2540}.form-card{width:min(100%,440px);padding:28px;border-radius:18px;background:white;box-shadow:0 18px 55px #25315a1c}label{display:block;margin:16px 0 6px;font-weight:650}input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #cbd3e2;border-radius:9px;font:inherit}button{margin-top:20px;padding:12px 16px;border:0;border-radius:9px;background:#6251cb;color:white;font:inherit;cursor:pointer}#status{color:#236b50}`,
      javascript: `document.querySelector("#register").addEventListener("submit", (event) => {\n  event.preventDefault();\n  const name = document.querySelector("#full-name").value.trim();\n  document.querySelector("#status").textContent = "Welcome, " + name + "! Your details passed browser validation.";\n});`,
    },
  },
  {
    id: "product-cards", name: "Product Card Layout", lesson: "flexbox", description: "A responsive product collection using flexible cards.",
    files: {
      html: `<main class="shop"><header><p class="eyebrow">THE EVERYDAY EDIT</p><h1>Tools for thoughtful work</h1><p>Three simple products, one flexible layout.</p></header><section class="products"><article class="product"><span>01 / NOTE</span><h2>Daily planner</h2><p>A calm space for your next priorities.</p><strong>₹499</strong><button>Add to list</button></article><article class="product"><span>02 / DESK</span><h2>Focus timer</h2><p>Protect time for the work that matters.</p><strong>₹899</strong><button>Add to list</button></article><article class="product"><span>03 / STUDY</span><h2>Idea cards</h2><p>Capture and connect new thoughts.</p><strong>₹299</strong><button>Add to list</button></article></section><p id="cart" role="status">0 items selected</p></main>`,
      css: `*{box-sizing:border-box}body{margin:0;padding:28px;font-family:system-ui,sans-serif;background:#f5f4ff;color:#20213b}.shop{max-width:1000px;margin:auto}.eyebrow{color:#6554c9;font-size:11px;font-weight:850;letter-spacing:.16em}.products{display:flex;flex-wrap:wrap;gap:16px}.product{display:flex;flex:1 1 220px;flex-direction:column;align-items:flex-start;padding:22px;border-radius:16px;background:white;box-shadow:0 10px 30px #27245312}.product span{color:#7064b8;font-size:11px;font-weight:800}.product p{color:#66708a;line-height:1.6}.product strong{margin-top:auto;font-size:20px}.button,button{margin-top:16px;padding:10px 14px;border:0;border-radius:9px;background:#6554c9;color:white;font:inherit;cursor:pointer}#cart{color:#6251a7;font-weight:700}`,
      javascript: `let selected = 0;\ndocument.querySelectorAll(".product button").forEach((button) => {\n  button.addEventListener("click", () => { selected += 1; document.querySelector("#cart").textContent = selected + " items selected"; });\n});`,
    },
  },
  {
    id: "responsive-nav", name: "Responsive Navigation Bar", lesson: "responsive", description: "A navigation bar that adapts while keeping links usable.",
    files: {
      html: `<header class="topbar"><a class="brand" href="#home">Aster Studio</a><button id="menu-toggle" aria-expanded="false" aria-controls="site-nav">Menu</button><nav id="site-nav"><a href="#work">Work</a><a href="#about">About</a><a href="#contact">Contact</a></nav></header><main id="home"><section class="hero"><p>INDEPENDENT DIGITAL STUDIO</p><h1>Thoughtful websites, built for people.</h1><a href="#work">Explore selected work</a></section><section id="work"><h2>Selected work</h2><p>Small, useful experiences made with care.</p></section><section id="about"><h2>About</h2><p>We turn clear ideas into clear interfaces.</p></section><footer id="contact">Contact: hello@example.com</footer></main>`,
      css: `*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;color:#1b2440;background:#f7f8fc}.topbar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;padding:16px 5vw;background:white}.brand{font-weight:850;color:#6251c8;text-decoration:none}.topbar nav{display:none;flex-basis:100%;gap:18px;flex-wrap:wrap}.topbar nav.open{display:flex}.topbar nav a{color:#3c4761;text-decoration:none}button{border:1px solid #d8dced;border-radius:8px;padding:9px 12px;background:white;font:inherit}.hero,main>section,footer{padding:36px 6vw}.hero{background:#e9e9ff}.hero h1{max-width:700px;font-size:clamp(38px,7vw,68px);line-height:1.05}.hero a{display:inline-block;margin-top:12px;color:#5142b0}main>section:not(.hero){min-height:150px}@media(min-width:700px){#menu-toggle{display:none}.topbar nav{display:flex;flex-basis:auto}}`,
      javascript: `const toggle = document.querySelector("#menu-toggle");\nconst nav = document.querySelector("#site-nav");\ntoggle.addEventListener("click", () => {\n  const expanded = toggle.getAttribute("aria-expanded") === "true";\n  toggle.setAttribute("aria-expanded", String(!expanded));\n  nav.classList.toggle("open", !expanded);\n});`,
    },
  },
];
