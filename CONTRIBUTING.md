# Contributing

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first. It describes the two halves of the project and the file formats between them.

## Before you open a pull request

Run the same checks as the CI workflow.

```sh
# in web/
npm ci
npm run lint
npm test
npm run build
```

```sh
# in pipeline/, inside the virtual environment from the README
pip install -e ".[dev]"
ruff check .
python -m pytest
```

## Rules

- **Data:** do not commit videos, raw keypoint files, trained models or anything else from the source dataset. `.gitignore` covers the usual cases, but check `git status`. Tests use small made-up data.
- **Web data:** files in `web/public/data/` come from the pipeline export. Do not edit them by hand.
- **File formats:** a change to a data file needs changes in the pipeline, the web app and `docs/ARCHITECTURE.md` in the same pull request.
- **Names:** keep language and class names as they are in the source data. Do not add a meaning for a class name without a source.
- **Numbers:** a number in the text must come from the data or from a check that others can repeat.
- **Text and comments:** use plain, simple English. A comment says why, not what.
- **Tests:** add a test when you change behaviour.

## Reporting a problem

Open an issue with what you did, what you expected and what happened. For a problem in the web app, add the full address of the page: it includes the selected languages and filters.
