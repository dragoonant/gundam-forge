# Takedown & Unpublish Procedure

If a rights holder requests removal or restriction of **Gundam Forge** (`dragoonant/gundam-forge`), execute the following commands immediately:

## 1. Disable GitHub Pages
```bash
gh api -X DELETE repos/dragoonant/gundam-forge/pages
```

## 2. Remove the `gh-pages` branch
```bash
git push origin --delete gh-pages
```

## 3. Make the repository private (or delete it)
```bash
gh repo edit dragoonant/gundam-forge --visibility private --accept-visibility-change-consequences
# Or to delete permanently:
# gh repo delete dragoonant/gundam-forge --yes
```

Deployment status is owned by `PLAN.md` D1/D5.
