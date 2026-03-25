# Village PR Merge Helper 🐾

Tools for managing the Village-App PR backlog efficiently.

## Quick Start

```bash
# See what's safe to merge
node analyze-prs.js

# Dry run - see what would be merged
./merge-safe-prs.sh --dry-run

# Merge all safe PRs
./merge-safe-prs.sh --all

# Merge a specific PR
./merge-safe-prs.sh --pr 29
```

## Tools

### 1. PR Analyzer (`analyze-prs.js`)

Analyzes all open PRs and categorizes them:

- **🟢 Safe**: Docs, fixes, configs - merge immediately
- **🟡 Medium**: Features needing DB setup
- **🔴 High**: Breaking changes, needs review

```bash
# Full report
node analyze-prs.js

# JSON output (for scripting)
node analyze-prs.js --json

# Safe PRs only
node analyze-prs.js --safe-only
```

### 2. Merge Script (`merge-safe-prs.sh`)

Batch merges PRs with verification:

```bash
# Options
--dry-run    # Preview without merging
--all        # Merge all safe PRs (no prompts)
--pr NUMBER  # Merge specific PR
```

**Safety Features:**
- Runs lint and type checks before merging
- Skips PRs that need database changes
- Interactive confirmation for non-obvious PRs
- Squash merges to keep history clean

## Typical Workflow

1. **Review the backlog:**
   ```bash
   node analyze-prs.js
   ```

2. **Merge safe PRs first:**
   ```bash
   ./merge-safe-prs.sh --dry-run  # Preview
   ./merge-safe-prs.sh --all      # Execute
   ```

3. **Set up DB collections** (if needed):
   - Open PocketBase admin
   - Create collections listed in the analyzer output
   - See PR's `docs/*.md` for schema

4. **Merge DB-requiring PRs:**
   ```bash
   ./merge-safe-prs.sh --pr 7   # Reading Log
   ./merge-safe-prs.sh --pr 21  # Hours Tracker
   # etc.
   ```

## Requirements

- `gh` CLI authenticated with GitHub
- Node.js (for analyzer)
- Bash (for merge script)
- Access to `kitcopilot-dev/Village-App` repo

## Known DB Collections Needed

| Collection | PRs |
|------------|-----|
| `reading_log` | #7 Reading Log |
| `hours_tracker` | #21 Hours Tracker |
| `field_trips` | #17 Field Trip Logger |
| `achievements` | #9 Achievements & Badges |
| `study_sessions` | #8, #16 Study Timer |
| `curriculum` | #13, #23 Curriculum Library |
| `learning_goals` | #12 Learning Goals |
| `weekly_reports` | #10, #11, #19 Weekly Reports |
| `activity_feed` | #24 Family Activity Feed |
| `portfolio_shares` | #30 Portfolio Share Links |
| `quick_logs` | #26 Quick Daily Log |

## Notes

- PRs are squash-merged to keep history clean
- Branches are deleted after merge
- The merge script returns to `main` after each PR

---

Built by Kitt 🐾 for the nightly proactive coding session.
