# portfolio

Personal research profile — plain HTML, CSS and vanilla JavaScript, no build step.

## Structure

- `index.html` — About: short bio, three selected projects, education, positions
- `projects.html` — all projects, each with its own interactive visual
- `community.html` — affiliations, scholarships, volunteering and activities
- `style.css` — design tokens, layout, and the project-visual components (light and dark themes)
- `main.js` — theme toggle, scroll reveal, and the interactive visuals
- `images/` — portrait and project imagery
- `favicon.svg` — browser tab icon

Nav, header and footer are repeated in each page by hand; keep the three in sync when editing them.

## Preview locally

From this directory, run `python3 -m http.server 8000` and visit <http://localhost:8000>.

## Deploy

GitHub Pages: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**.
Published at <https://mo-moustafa.github.io/portfolio/>.
