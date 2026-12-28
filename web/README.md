# QSL-LEX web application

React 19, Vite, D3 7 and plain CSS. There is no backend: the app reads static JSON files from `public/data/`.

## Commands

Node 22.18 or newer. Run these in `web/`.

| Command | What it does |
|---|---|
| `npm ci` | install the exact versions from `package-lock.json` |
| `npm run dev` | start the development server |
| `npm test` | run the tests once (Vitest, Testing Library, jsdom) |
| `npm run lint` | run ESLint |
| `npm run build` | write the production site to `dist/` |
| `npm run preview` | serve `dist/` locally |

`dist/` can be served from any static host and any path: assets use relative URLs, and pages use the part of the address after `#`.

## Source layout

| Path | What it holds |
|---|---|
| `src/App.jsx` | routes; every page is loaded when it is first opened |
| `src/pages/` | one file per page, with its own CSS and tests next to it |
| `src/components/` | shared parts: layout, language picker, hand drawing, loading and error messages |
| `src/lib/` | data loading, language selection, counting, number formats |
| `src/styles/` | `tokens.css` (colours, sizes) and `base.css` (shared rules) |
| `public/data/` | the data files, written by `pipeline/` |

## Data

The file format is described in [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md). Each page loads only the files it needs, and a file is requested once per visit. Do not edit the JSON files by hand: run the pipeline export again.

## Conventions

- D3 does the maths (scales, layouts, zoom) and React renders the elements. Large graphs may use a canvas.
- The current view is kept in the address, for example `#/bars?lang=turkish,polish`, so a link opens the same view.
- At most three languages are compared at once. A language takes its colour from its place in the selection.
- Colours come only from `tokens.css`, which has light and dark values.
- Every chart has a table with the same numbers, and a tooltip or a printed value on its marks.
