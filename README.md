# PyFleet

[Open the dashboard](https://klaasnicolaas.github.io/python-maintenance/) for Python package checks, releases, dependencies, open pull requests and maintenance epics.

GitHub Actions refreshes the site on pushes to main and checks for changes at 02:17, 08:17, 14:17 and 20:17 UTC. Use [Run workflow](https://github.com/klaasnicolaas/python-maintenance/actions/workflows/pages.yaml) on main for an extra refresh. Pull requests build without deploying. Failed builds leave the published site in place.

## Sources

- The [public inventory](https://github.com/klaasnicolaas/.github/blob/main/scripts/packages.txt) determines which repositories to read. The collector checks their owner, visibility and archive status.
- GitHub provides default branch check history, releases, open PRs and issue counts. Test counts and coverage come from the successful development Python job on the current commit. Missing logs leave a gap. The test log cache stores only numeric measurements by repository, commit and job.
- [pypackage-template](https://github.com/klaasnicolaas/pypackage-template) supplies dependency and Codecov pins. [Audit #30](https://github.com/klaasnicolaas/.github/issues/30) supplies the separate weekly comparison.
- Owner-authored maintenance issues with an epic marker in the public .github repository supply open and completed epics.

Only the web assets and generated data.json are deployed. The browser needs no credentials. Raw logs and private project fields are excluded.

## Refresh decisions

Scheduled checks read the published snapshot and make at most one GitHub GraphQL request for up to 40 reviewed repositories, the template and .github. The probe compares repository identities, pushes, default branch checks, latest releases and recent issue and pull request activity. It only skips an unchanged, complete snapshot from the same dashboard revision and UTC day, less than ten hours old. A skip leaves the publication time, incident state and history untouched.

The first check each UTC day, missing evidence, a failed probe or a new revision forces a full build. On a quiet day the four checks normally produce two builds. New repositories, external registry changes and individual review or CI details can wait for that fallback. Failed builds retain the previous site. Data sources flags a refresh overdue after 14 hours, allowing two hours beyond the usual twelve-hour interval.

Weekly audit time comes from the successful scheduled or manual workflow run linked as Last audit in issue #30. Missing or unverified run information leaves the time unavailable. Epic activity uses the latest eligible epic edit independently. Editing progress never resets audit age.

## Inventory review

Each refresh compares the public list with [reviewed GitHub node IDs](repository_ids.json) and the owner's public repositories. Overview and Packages show **Inventory review** only when a decision is needed. A candidate must be an active, non-fork, non-template repository named `python-<normalized distribution name>` with a root `pyproject.toml`, a project name and a build backend. Discovery never runs candidate code or changes the list.

Review the repository, its package metadata and compatibility with the collector before adding its name to `scripts/packages.txt` in .github and pinning its ID here. Retrieve the ID with `gh repo view klaasnicolaas/python-example --json id --jq .id`. For a rename, keep the same ID and update both names. A replacement needs a fresh review. Remove retired entries from both files.

Unverified, missing, replaced, renamed, archived or invalid entries stay outside collection. Missing entries show only the previously listed name. An incomplete listing stops the refresh to avoid false removals.

## Local preview

Use Node.js 24, Python 3.14 or newer and an authenticated GitHub CLI with read access to public repositories.

```sh
python3 -m pip install -r requirements-dev.txt
python3 -m unittest
python3 collect.py
git clone --depth 1 --branch metrics https://github.com/klaasnicolaas/python-maintenance.git archive
python3 history.py
npm ci --ignore-scripts
npm run build
npm run preview
```

Open [localhost](http://127.0.0.1:4174/python-maintenance/).

## Interface

TanStack Start runs in SPA mode with Vite and strict TypeScript. The dashboard uses React and [shadcn/ui](https://ui.shadcn.com/) with Tailwind CSS. Button, Badge, Card, Sheet, Table, Input, Navigation Menu, Select, Dropdown Menu, Accordion, Empty, Kbd, Progress and Chart come from the New York registry with local imports. See [the upstream license](ui/LICENSE.md). The build bundles all browser dependencies locally.

The package and dependency views use the shadcn data table pattern with TanStack Table. Search, filters and sorting apply before pagination. The package CSV includes every matching row in the selected order, independently of column visibility.

## Action Center

[Open the queue](https://klaasnicolaas.github.io/python-maintenance/actions/) or share a [filtered view](https://klaasnicolaas.github.io/python-maintenance/actions/?priority=fix). Select a priority card to filter the list. Search matches package names, issue and PR numbers, titles, workflow names and reasons.

[Filter by Issues](https://klaasnicolaas.github.io/python-maintenance/actions/?category=issue) to see open package and template issues. The collector skips bot-created Dependency Dashboards and ignores bot comments. It treats owners, members and collaborators as maintainers. Only the public issue number, title and classification appear in the snapshot. PyFleet never posts replies or changes labels.

- **Needs attention** highlights reported bugs and high-priority work.
- **Review** highlights unanswered community reports, follow-up replies and issues without enough evidence. A new community reply after a maintainer response takes precedence over a waiting label.
- **Monitor** includes work in progress, backlog items, labelled requests for information, feature requests and issues last answered by a maintainer. A maintainer response alone does not imply the reporter owes a reply. The no-stale label has no triage effect.

The collector reads the 100 most recently updated open issues per repository, up to 25 labels and the last 30 comments per issue. A partial list links to the repository. Incomplete conversations require review unless an explicit workflow label already establishes the status. Package health is assessed separately. Monitor-only issues do not trigger the overview warning.

PyFleet groups evidence by PR and links directly to the affected runs. It checks the latest PR commit, review decision, unresolved conversations and merge status. The collector reads up to 100 workflow runs and 100 review threads per PR and flags incomplete results. Workflow failures can still appear when the combined commit status is green. Confirm current merge requirements on GitHub before acting.

GitHub [marks expired fork approvals as failed](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/approve-runs-from-forks). PyFleet flags a likely expired approval when a fork pull request run failed on its first attempt after at least 30 days and GitHub reports zero jobs. If the job lookup fails, the workflow stays listed as failed with incomplete evidence. Current approval requests and other failures remain separate.

The queue also includes default branch checks, weekly audit findings and package coverage below the configured target. A missing measurement after successful CI is a review item. Failed or pending CI does not generate an extra missing coverage alert. The queue is read-only and reflects the last successful refresh.

## PyPI

[Compare distributions](https://klaasnicolaas.github.io/python-maintenance/pypi/) or filter by [Python requirement differences](https://klaasnicolaas.github.io/python-maintenance/pypi/?registry=python). The collector uses the distribution name from the default branch pyproject.toml and checks the normalised name and repository URL in the [PyPI JSON API](https://docs.pypi.org/api/json/). Unverified or missing projects have no attributed downloads. Renames follow the current distribution without combining separate projects.

The latest published version is compared with the GitHub release tag after removing a leading v. Requires-Python is compared with the default branch ignoring clause order and whitespace. [Expected changes](https://klaasnicolaas.github.io/python-maintenance/pypi/?registry=expected) require a complete comparison ahead of the tag, a maintenance or recommended decision for that wheel and source, and matching PyPI and wheel Python requirements. A disagreement with the wheel remains visible even when PyPI agrees with the default branch.

[Needs review](https://klaasnicolaas.github.io/python-maintenance/pypi/?registry=review) groups unexpected differences, missing releases, failed or delayed publications and withdrawn versions. The Action Center shows at most one publication item per package. A yanked file alone does not mean the entire release was withdrawn. Pending publication, unavailable data and missing statistics do not trigger new actions. Each refresh recomputes the comparison.

[PyPI Stats](https://pypistats.org/api/) supplies last day, week and month counts excluding known mirrors. The collector caches successful reports for the UTC day and skips statistics on pull requests. The monthly total sums only available reports. Missing counts appear as a dash and zero remains visible. Rate limiting stops further requests to that provider for the run. Registry lookups use short timeouts and a shared time budget.

## Package health

Sort [Packages by health](https://klaasnicolaas.github.io/python-maintenance/packages/?sort=health) and select a package to inspect its evidence. The first matching state wins, in this order.

- **Needs attention** applies when the latest default branch checks fail or return an error, or coverage is below the repository minimum. Meeting the minimum counts as passing.
- **Review** flags findings in the weekly audit or more than 90 UTC calendar days without a default branch commit. This includes automated commits. A quiet package may be stable.
- **Unknown** marks missing measurements, unavailable checks, missing or invalid dates, or an audit older than 14 days. Previous findings stay visible when the audit is stale.
- **Pending** indicates checks that are expected or running.
- **Healthy** requires all four signals to pass.

Ages are measured at snapshot time. The [incomplete data filter](https://klaasnicolaas.github.io/python-maintenance/packages/?filter=incomplete) also includes packages with another, higher-priority state. The Action Center tracks open PRs independently of default branch health.

## Routes and data

TanStack Router stores searches, filters, sorting and the current detail sheet in the URL. Try [a package](https://klaasnicolaas.github.io/python-maintenance/packages/?package=antwerpen), [a dependency](https://klaasnicolaas.github.io/python-maintenance/dependencies/?dependency=aiohttp) or [an epic](https://klaasnicolaas.github.io/python-maintenance/maintenance/?epic=51). Existing hash bookmarks redirect to the corresponding routes.

TanStack Query reads the public JSON snapshot. Zod validates it at build time and in the browser. The Pages build copies the shell to each route and allows the generated bootstrap scripts by hash. Publish only `dist/pages/python-maintenance`. When adding a route, update `scripts/pages.ts` and the browser tests.

## Quality checks

Run these after building, with the preview server running in another terminal for Lighthouse.

```sh
python3 -m pip install -r requirements-dev.txt
ruff check
ruff format --check
npm run check
npx playwright install chromium
npm test
npm run lighthouse
```

Use `npm run format` for Biome fixes. Playwright checks mobile and desktop navigation, header snapshots, shared links, error recovery and axe accessibility rules for both themes. Inspect the screenshots before updating the baselines. To compare all eight views across builds, run `node scripts/compare.ts DIRECTORY` on same-data PNG captures named like `oldoverview390.png` and `newoverview390.png` at widths 390 and 1300 with a height of 950.

CI retains quality reports for seven days. Scheduled refreshes run browser checks and skip Lighthouse. On main, a failed build or deployment opens a single tracking issue. The next successful deployment closes it. A missed scheduler invocation cannot trigger this alert. Check the [scheduled runs](https://github.com/klaasnicolaas/python-maintenance/actions/workflows/pages.yaml?query=event%3Aschedule) if the timestamp stops advancing.

## Release planning

[Releases](https://klaasnicolaas.github.io/python-maintenance/releases/) compares the commit behind each latest published GitHub release with a fixed default branch head. Open a package to compare commits, Python requirements, dependencies and changed files. For packages ahead of their tag, PyFleet checks a single verified PyPI wheel against the Git tree at the recorded commit. It checks the download digest and reads the archive in memory without importing package code.

The five cards count packages once. Failed branch checks block a recommendation. Missing evidence, incomplete comparisons and unreviewed changes require review. Up to date requires the default branch and latest release tag to point to the same commit without an unresolved publication problem. Maintenance only includes reviewed changes and automatic decisions. After a release, PyFleet automatically classifies CI, test, documentation, lockfile and development dependency updates as maintenance when the verified wheel files, runtime dependencies (including extras), Python requirements and build settings still match. No review entry is needed. A matching manual review takes precedence. Changes to package files or runtime requirements, uncertain build settings and incomplete evidence go to Review changes unless already reviewed. The source and release PR filters remain available in the dropdown.

After reviewing the diff, update the package entry in `release_reviews.json` with the `audit.fingerprint` from the generated `public/data.json`, a short English reason and a status (`recommended`, `blocked`, `review` or `maintenance`). The decision expires when the release commit, wheel digest, source files, Python requirement or runtime dependencies change. Documentation and CI edits alone preserve it.

Release PRs are identified by common release titles, branch names and labels, so custom conventions may need manual review. Draft PRs and ordinary release PRs have separate filters. A Release Drafter run only shows workflow status.

### Publication and validation

PyFleet matches the release event by tag, commit and release workflow, then checks the verified PyPI project for a non-yanked wheel and source archive with matching names and versions. Missing files and version differences get one hour from GitHub publication to propagate. A failed workflow is reported immediately. Missing evidence is unknown. Artifacts only means both files are present but no matching run was found. Filter Releases by Publication checks to see exceptions. Check existing PyPI uploads before retrying any failed run.

For changes that need a release review, expand the row for version options. Test the candidate built from the full head SHA against the relevant consumers. Record the package key, full commit, tested version, public scope and outcome in [release_validations.json](release_validations.json). Use Passed for consumer validation, Contract only for isolated contract tests and Failed for a failed validation. Only record public evidence. Never copy private drafts to this file. The collector expires evidence if the head changes or the tested version no longer fits the release baseline. It does not execute consumer tests. A successful test of a local build does not attest to the bytes uploaded to PyPI.

### Local draft diagnostics

Unpublished GitHub releases stay private. To view draft counts, run `python3 drafts.py > ~/pyfleet-drafts.json` locally with an authorised GitHub CLI account and load that file in the Releases page. Keep it outside the checkout. The report contains a timestamp and aggregate counts by repository. It flags repeated normalized versions, versions at or below the latest published release, and versions it cannot verify. It never includes draft tags, titles or bodies. Review multiple drafts manually before taking any action. Insufficient access and truncated results are unknown. The browser reads the file in memory and discards it when you leave the page. CI never generates this report. PyFleet has no publishing action.

## Daily trends

[Trends](https://klaasnicolaas.github.io/python-maintenance/trends/) shows the latest observation per UTC day. Select a package, choose 7, 30, 90 or 365 days and adjust the end date. Select a metric to switch the chart and mobile table. Share the resulting URL to preserve the selection.

Each public repository has one JSON file keyed by its stable GitHub node ID. Refreshes replace the current day. Days without a snapshot and missing measurements remain gaps. A zero is an observed value. CI reflects the latest default branch commit at collection time, so intraday failures can disappear after recovery. Requirement comparisons use successive recorded snapshots and include development and optional groups, including version changes with the same total count.

The [Regressions filter](https://klaasnicolaas.github.io/python-maintenance/actions/?category=regression) uses the last five consecutive successful UTC days as a baseline for each metric. Two consecutive affected days trigger a signal. A single recovered observation clears it. Missing calendar days break the sequence. Each refresh replaces the current day, so repeated builds do not advance a streak.

- Coverage must drop by at least two percentage points from the median. Tests must drop by at least 10% and two tests, or from a positive median to zero. The baseline stays fixed during a drop.
- Two failed or errored CI days, two unknown CI days, or two days of missing tests or coverage after successful CI have separate signals. Running or pending CI interrupts the sequence. Existing CI and coverage checks still report immediately and absorb related trend evidence.
- Trends highlights changes to runtime and optional dependencies and Python requirements. Python comparisons start with two snapshots containing that field. These changes do not create release actions. A dated view evaluates regressions only through the selected end date, using prior history even outside the chart window.

Pages and the tip of the `metrics` branch retain up to 365 calendar days for the current inventory. Older public records remain in Git commit history. The archive job runs only on main after validation, commits changed files only, and refuses to replace a newer archive. PRs only read the archive. A new installation needs an empty orphan `metrics` branch before its first build.

## Downstream adoption

The Downstream filter in Action Center compares verified PyPI versions with the default branches of reviewed public repositories in [downstream.py](downstream.py). Package details include adopted consumers. This measures repository adoption, not installed software.

- **Unsupported** means a declaration excludes this release. It does not prove a runtime incompatibility.
- **Outdated** means the requirement permits the release but the lockfile still resolves an older version.
- **Unknown** means evidence is missing, ambiguous or inconsistent.
- **Adopted** requires a matching exact pin or resolved version and agreement across mapped files. The action disappears on refresh.

For Home Assistant Core, PR discovery searches package and integration names in open PR titles (up to 20 per term). Other consumers use up to 50 open PRs. PyFleet checks added dependency lines in the first 100 changed files before linking a PR. Large diffs or differently titled Core PRs can be missed. Always check upstream before proposing an update. PyFleet never edits consumer repositories.

## Shared dependencies

[Dependencies](https://klaasnicolaas.github.io/python-maintenance/dependencies/) counts a template pin as matched when all applicable packages agree. Expand Development or GitHub Actions for the template evidence. Differences appear first, grouped by dependency. Links point to the template and package commits captured in the snapshot.

- Development compares the template's `versions.dev` with `dependency-groups.dev`. Python requirements use normalized distribution names, extras, markers and version specifiers. Package-specific tools, runtime requirements and optional dependencies stay outside the shared checks.
- Actions compares the set of references for each shared action in the corresponding workflow. The reference after `@` is authoritative. Version comments are ignored. The template's conditional Bluesky action is checked only where enabled.
- PyFleet checks changed lines in the first 100 files of each open Renovate PR for the same package, file and dependency. Follow linked PRs before proposing another update. If patch evidence is incomplete, check open PRs manually. A linked PR is evidence of related work, not confirmation that its target matches the template.
