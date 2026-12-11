https://jayednahain.github.io/system-design-web-view/

# System design, level by level

An interactive beginner course: one app grows from a single server to a large system over 11 animated levels.

## How to open it

Double-click `index.html`. It works offline in any modern browser (Chrome, Edge, Firefox, Safari).
Only the YouTube links need internet.

## Files

```
index.html          page structure (no logic)
css/styles.css      all styling; colours are variables at the top
js/levels.js        all course content: text, diagrams, video links
js/app.js           behaviour: load simulation, drawing, animation, navigation
fonts/              Inter + Inter Tight (SIL Open Font License)
```

## Common changes

- **Edit text or add a level:** only touch `js/levels.js`. Copy an existing level object and change it.
  Route weights in one level should add up to 1.
- **Change colours:** edit the variables under `:root` in `css/styles.css`
  (and `COLORS` at the top of `js/app.js` for the diagram).
- **Put it online:** upload the whole folder to GitHub Pages or Netlify. No build step.

## Why it should keep working for years

- No frameworks, no npm packages, no build tools: nothing to update or go out of date.
- Only standard HTML, CSS and JavaScript that every browser supports.
- Fonts are stored in the folder, so no outside website is needed.
- Plain `<script>` tags (not modules), so it also runs when opened straight from disk.

Keep the folder structure as it is: `index.html` looks for `css/`, `js/` and `fonts/` next to it.
