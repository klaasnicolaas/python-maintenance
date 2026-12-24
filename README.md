# PyFleet

[Open the dashboard](https://klaasnicolaas.github.io/python-maintenance/) for Python package checks, releases, dependencies, open pull requests and maintenance epics.

GitHub Actions refreshes the site on pushes to main and at 02:17, 08:17, 14:17 and 20:17 UTC. Use [Run workflow](https://github.com/klaasnicolaas/python-maintenance/actions/workflows/pages.yaml) on main for an extra refresh. Pull requests build without deploying. Failed builds leave the published site in place.

## Sources

- The [public inventory](https://github.com/klaasnicolaas/.github/blob/main/scripts/packages.txt) determines which repositories to read. The collector checks their owner, visibility and archive status.
- GitHub provides default branch check history, releases, open PRs and issue counts. Test counts and coverage come from the successful development Python job on the current commit. Missing logs leave a gap. The cache stores only numeric measurements by repository, commit and job.
- [pypackage-template](https://github.com/klaasnicolaas/pypackage-template) supplies dependency and Codecov pins. [Audit #30](https://github.com/klaasnicolaas/.github/issues/30) supplies the separate weekly comparison.
- Owner-authored maintenance issues with an epic marker in the public .github repository supply open and completed epics.

Only the web assets and generated data.js are deployed. The browser needs no credentials. Raw logs and private project fields are excluded.

## Local preview

Use Node.js 24, Python 3.14 or newer and an authenticated GitHub CLI with read access to public repositories.

```sh
python3 -m unittest
python3 collect.py
npm ci --ignore-scripts
npm run build
python3 -m http.server --directory _site --bind 127.0.0.1 8000
```

Open [localhost](http://127.0.0.1:8000/).

## Interface

The dashboard uses React and [shadcn/ui](https://ui.shadcn.com/) with Tailwind CSS. Button, Badge, Card, Sheet, Table, Input, Navigation Menu, Select, Dropdown Menu, Accordion, Empty, Kbd, Progress and Chart come from the New York registry with local imports. See [the upstream license](ui/LICENSE.md). The build bundles all browser dependencies locally.

The package and dependency views use the shadcn data table pattern with TanStack Table. Search, filters and sorting apply before pagination. The package CSV includes every matching row in the selected order, independently of column visibility.
