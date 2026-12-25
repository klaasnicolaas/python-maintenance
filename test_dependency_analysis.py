import json
import unittest
from unittest.mock import Mock

import dependency_analysis as analysis

TEMPLATE = {
    "main": {"aiohttp": ">=3.14"},
    "dev": {"Pytest_Asyncio": "1.0", "coverage": {"extras": ["toml"], "version": "7"}},
}
DEV = ["PYTEST.asyncio (==1.0.0)", "coverage[TOML] == 7.0"]
WORKFLOW = """jobs:
  test:
    steps:
      - uses: Actions/Checkout@abc # v1
      - run: |
          echo hello
          uses: actions/fake@abc
"""
PR = {"number": 22, "author": {"login": "renovate[bot]"}}
PINS = analysis.template_pins(TEMPLATE, {"tests.yaml": WORKFLOW})


class DependencyTests(unittest.TestCase):
    def compare(self, dev=DEV, workflow=WORKFLOW, read=None):
        return analysis.compare(
            PINS, dev, {"tests.yaml": workflow}, [PR], read or Mock(return_value="[]")
        )

    def test_normalization_and_scopes(self):
        read = Mock()
        self.assertEqual(
            self.compare(
                [*DEV, "extra-tool==42", "aiohttp>=3.10"],
                WORKFLOW.replace("Actions", "actions"),
                read,
            ),
            [],
        )
        read.assert_not_called()
        self.assertEqual(
            analysis.requirement("test-pkg (>=1,<2)"),
            analysis.requirement("Test__Pkg<2, >=1.0"),
        )
        self.assertNotIn((analysis.PROJECT, "aiohttp"), PINS)
        self.assertEqual(len(PINS), 3)

    def test_extras_markers_and_missing_development_dependencies(self):
        for req in [
            "coverage==7",
            "coverage[toml]>=7",
            'coverage[toml]==7; python_version < "3.15"',
        ]:
            self.assertEqual(
                [x["name"] for x in self.compare([DEV[0], req])], ["coverage"]
            )
        self.assertEqual(self.compare(DEV[:1])[0]["actual"], "Missing")

    def test_repeated_action_and_optional_bluesky(self):
        items = self.compare(
            workflow=WORKFLOW + "      - uses: actions/checkout@old # v1\n"
        )
        self.assertEqual(items[0]["actual"], "abc, old")
        pins = analysis.template_pins(
            {"dev": {}},
            {
                "release.yaml.j2": WORKFLOW
                + "{%- if bluesky_on_release %}\n      - uses: myConsciousness/bluesky-post@a\n{%- endif %}\n"
            },
        )
        self.assertEqual(
            analysis.compare(pins, [], {"release.yaml": WORKFLOW}, [], None), []
        )
        self.assertEqual(
            analysis.compare(
                pins,
                [],
                {
                    "release.yaml": WORKFLOW
                    + "      - uses: myConsciousness/bluesky-post@b"
                },
                [],
                None,
            )[0]["path"],
            ".github/workflows/release.yaml",
        )

    def test_renovate_grouped_diff(self):
        read = Mock(
            return_value=json.dumps(
                [
                    {
                        "filename": "pyproject.toml",
                        "patch": '+  "pytest_asyncio==1",\n+  "coverage-tool==7"',
                    },
                    {
                        "filename": ".github/workflows/tests.yaml",
                        "patch": "+  - uses: actions/checkout@abc",
                    },
                ]
            )
        )
        issues = self.compare([], WORKFLOW.replace("@abc", "@other"), read)
        self.assertEqual(
            {i["name"]: i["prs"] for i in issues},
            {"pytest-asyncio": [22], "coverage": [], "actions/checkout": [22]},
        )
        read.assert_called_once_with(22)
        groups = analysis.grouped(
            PINS, [{"n": name, "_differences": issues} for name in ("alpha", "beta")]
        )
        self.assertEqual(len(groups), 3)
        self.assertTrue(
            all(
                [i["package"] for i in group["issues"]] == ["alpha", "beta"]
                for group in groups
            )
        )

    def test_inline_unchanged_dependency_and_missing_workflow(self):
        patch = '-dev = ["ruff==1", "pytest==8"]\n+dev = ["ruff==2", "pytest==8"]'
        self.assertFalse(analysis.changes("pytest", patch))
        self.assertTrue(analysis.changes("ruff", patch))
        self.assertEqual(
            analysis.compare(PINS, DEV, {}, [], None)[0]["actual"], "Missing workflow"
        )

    def test_missing_pr_evidence(self):
        issues = self.compare(DEV[:1], read=Mock(side_effect=RuntimeError()))
        self.assertTrue(issues[0]["incomplete"])
        self.assertEqual(issues[0]["prs"], [])
