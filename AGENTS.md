# Adding a Python package to PyFleet

1. Follow [Inventory review](README.md#inventory-review). Check the owner, visibility, archive, fork and template flags and inspect the root `pyproject.toml` without executing package code.
2. Check [the central inventory procedure](https://github.com/klaasnicolaas/.github/blob/main/docs/maintenance-audit.md#changing-the-inventory). Confirm the active Repository item in Project 3 and the exact repository name in `klaasnicolaas/.github/scripts/packages.txt`.
3. Run `gh repo view klaasnicolaas/python-example --json id --jq .id` with the actual repository name. Pin that GitHub node ID under the same name in `repository_ids.json`. A name alone leaves the package **Unverified**. Investigate any existing ID mismatch before changing it.
4. Compare both proposed inventories for matching names, alphabetical order and unique names and IDs. Run `python3 -m unittest test_discovery` here. Link the companion PR or the existing entry in the other repository.
5. After both changes land and PyFleet refreshes successfully, check that the package appears in Packages and has no Inventory review entry. Report pending merges or refreshes separately from live verification.
