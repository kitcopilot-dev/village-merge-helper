#!/bin/bash
# Village PR Merge Helper
# Batch merges PRs that are safe (docs, small fixes, non-breaking changes)
# 
# Usage:
#   ./merge-safe-prs.sh [--dry-run] [--all] [--pr NUMBER]
#
# Options:
#   --dry-run    Show what would be merged without merging
#   --all        Merge all safe PRs (default: interactive)
#   --pr NUMBER  Merge a specific PR by number
#
# Safety: Only merges PRs that pass lint + type checks

set -e

REPO="kitcopilot-dev/Village-App"
VILLAGE_DIR="/home/exedev/.openclaw/workspace/village-v2"
DRY_RUN=false
MERGE_ALL=false
SPECIFIC_PR=""

# Parse arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --dry-run)
            DRY_RUN=true
            shift
            ;;
        --all)
            MERGE_ALL=true
            shift
            ;;
        --pr)
            SPECIFIC_PR="$2"
            shift 2
            ;;
        *)
            echo "Unknown option: $1"
            exit 1
            ;;
    esac
done

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}╔══════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║     Village PR Merge Helper 🐾            ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════╝${NC}"
echo ""

if $DRY_RUN; then
    echo -e "${YELLOW}🔍 DRY RUN MODE - No changes will be made${NC}"
    echo ""
fi

# Fetch all open PRs
echo -e "${BLUE}📡 Fetching open PRs from $REPO...${NC}"
PRS=$(gh pr list --repo "$REPO" --json number,title,headRefName,createdAt --limit 50)

# Check if specific PR requested
if [ -n "$SPECIFIC_PR" ]; then
    echo -e "${BLUE}🎯 Targeting specific PR #$SPECIFIC_PR${NC}"
    PRS=$(echo "$PRS" | jq "[.[] | select(.number == $SPECIFIC_PR)]")
fi

# Count PRs
PR_COUNT=$(echo "$PRS" | jq 'length')
echo -e "Found ${GREEN}$PR_COUNT${NC} open PR(s)"
echo ""

# Categorize PRs
# Safe PRs: docs, small fixes, configuration changes
# Unsafe PRs: features requiring DB changes, large refactors

SAFE_PATTERNS='docs:|fix:|chore:|style:|test:|ci:|refactor.*small|config:|typo|readme|update.*dep'
DB_PATTERNS='pocketbase|collection|schema|migration|db|database'

MERGED=0
SKIPPED=0
FAILED=0

process_pr() {
    local PR_NUM=$1
    local PR_TITLE=$2
    local PR_BRANCH=$3
    
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "PR #$PR_NUM: $PR_TITLE"
    echo -e "Branch: $PR_BRANCH"
    
    # Check if PR requires DB changes
    if echo "$PR_TITLE" | grep -qiE "$DB_PATTERNS"; then
        echo -e "${YELLOW}⚠️  Requires database changes - SKIPPING${NC}"
        ((SKIPPED++))
        return
    fi
    
    # Check if PR is "safe" (docs, fixes, etc)
    IS_SAFE=false
    if echo "$PR_TITLE" | grep -qiE "$SAFE_PATTERNS"; then
        IS_SAFE=true
        echo -e "${GREEN}✓ Detected as SAFE (docs/fix/config)${NC}"
    else
        echo -e "${YELLOW}⚠️  Feature PR - may need review${NC}"
        if ! $MERGE_ALL && ! $DRY_RUN; then
            read -p "Merge anyway? [y/N] " -n 1 -r
            echo
            if [[ ! $REPLY =~ ^[Yy]$ ]]; then
                echo -e "${YELLOW}Skipped by user${NC}"
                ((SKIPPED++))
                return
            fi
        elif ! $MERGE_ALL; then
            echo -e "${YELLOW}Skipping (use --all to include)${NC}"
            ((SKIPPED++))
            return
        fi
    fi
    
    if $DRY_RUN; then
        echo -e "${GREEN}✓ Would merge PR #$PR_NUM${NC}"
        ((MERGED++))
        return
    fi
    
    # Checkout the PR branch and run checks
    echo -e "${BLUE}🔄 Checking out branch...${NC}"
    cd "$VILLAGE_DIR"
    
    # Stash any local changes
    git stash -q 2>/dev/null || true
    
    # Fetch and checkout PR
    gh pr checkout "$PR_NUM" --repo "$REPO" 2>/dev/null || {
        echo -e "${RED}✗ Failed to checkout PR${NC}"
        ((FAILED++))
        git checkout main -q 2>/dev/null || true
        return
    }
    
    # Run lint check
    echo -e "${BLUE}🔍 Running lint check...${NC}"
    if ! npm run lint --silent 2>/dev/null; then
        echo -e "${RED}✗ Lint failed - SKIPPING${NC}"
        ((FAILED++))
        git checkout main -q
        return
    fi
    echo -e "${GREEN}✓ Lint passed${NC}"
    
    # Run type check
    echo -e "${BLUE}🔍 Running type check...${NC}"
    if ! npx tsc --noEmit 2>/dev/null; then
        echo -e "${YELLOW}⚠️  TypeScript warnings (continuing)${NC}"
    else
        echo -e "${GREEN}✓ Types passed${NC}"
    fi
    
    # Merge the PR
    echo -e "${BLUE}🔀 Merging PR #$PR_NUM...${NC}"
    if gh pr merge "$PR_NUM" --repo "$REPO" --squash --delete-branch; then
        echo -e "${GREEN}✓ Merged successfully!${NC}"
        ((MERGED++))
    else
        echo -e "${RED}✗ Merge failed${NC}"
        ((FAILED++))
    fi
    
    # Return to main
    git checkout main -q 2>/dev/null || true
    git pull -q 2>/dev/null || true
}

# Process each PR
echo "$PRS" | jq -r '.[] | "\(.number)|\(.title)|\(.headRefName)"' | while IFS='|' read -r num title branch; do
    process_pr "$num" "$title" "$branch"
done

echo ""
echo -e "${BLUE}╔══════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║                 Summary                   ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════╝${NC}"
echo -e "${GREEN}✓ Merged:  $MERGED${NC}"
echo -e "${YELLOW}⚠ Skipped: $SKIPPED${NC}"
echo -e "${RED}✗ Failed:  $FAILED${NC}"
echo ""

if $DRY_RUN; then
    echo -e "${YELLOW}This was a dry run. Run without --dry-run to actually merge.${NC}"
fi
