#!/usr/bin/env node
/**
 * Village PR Analyzer
 * 
 * Analyzes all open PRs and categorizes them by:
 * - Risk level (safe/medium/risky)
 * - DB requirements
 * - Estimated merge complexity
 * - Dependencies on other PRs
 * 
 * Usage: node analyze-prs.js [--json] [--safe-only]
 */

const { execSync } = require('child_process');

const REPO = 'kitcopilot-dev/Village-App';

// Patterns for categorization
const PATTERNS = {
  safe: {
    prefixes: ['docs:', 'fix:', 'chore:', 'style:', 'test:', 'ci:', 'typo:', 'readme'],
    keywords: ['documentation', 'typo', 'readme', 'comment', 'license', 'config'],
  },
  db_required: {
    keywords: ['pocketbase', 'collection', 'schema', 'migration', 'database', 'db setup', 'add collection'],
    files: ['SCHEMA.md', 'schema.json', 'migrations/'],
  },
  breaking: {
    keywords: ['breaking', 'refactor', 'rewrite', 'overhaul', 'major'],
  }
};

// DB collections that need to be set up for various PRs
const DB_COLLECTIONS = {
  'reading_log': ['Reading Log', 'reading-log'],
  'hours_tracker': ['Hours Tracker', 'hours-tracker'],
  'field_trips': ['Field Trip', 'field-trip'],
  'learning_journal': ['Learning Journal', 'learning-journal'],
  'achievements': ['Achievement', 'Badges', 'achievements'],
  'study_sessions': ['Study Timer', 'Pomodoro'],
  'curriculum': ['Curriculum Library', 'curriculum'],
  'expenses': ['Expense Tracker', 'expense'],
  'learning_goals': ['Learning Goals', 'learning-goals'],
  'weekly_reports': ['Weekly Report', 'Weekly Progress'],
  'activity_feed': ['Activity Feed', 'activity-feed'],
  'portfolio_shares': ['Portfolio Share', 'share links'],
  'quick_logs': ['Quick Daily Log', 'daily-log'],
  'family_settings': ['Settings Page', 'settings'],
  'schedules': ['Weekly Schedule', 'schedule'],
};

function getPRs() {
  const output = execSync(
    `gh pr list --repo ${REPO} --json number,title,headRefName,body,createdAt,files,labels --limit 50`,
    { encoding: 'utf-8' }
  );
  return JSON.parse(output);
}

function analyzePR(pr) {
  const title = pr.title.toLowerCase();
  const body = (pr.body || '').toLowerCase();
  const branch = pr.headRefName.toLowerCase();
  const text = `${title} ${body} ${branch}`;
  
  const analysis = {
    number: pr.number,
    title: pr.title,
    branch: pr.headRefName,
    createdAt: pr.createdAt,
    ageInDays: Math.floor((Date.now() - new Date(pr.createdAt)) / (1000 * 60 * 60 * 24)),
    risk: 'medium',
    dbRequired: false,
    dbCollections: [],
    mergeCommand: `gh pr merge ${pr.number} --repo ${REPO} --squash --delete-branch`,
    notes: [],
  };
  
  // Check for safe patterns (docs always safe)
  const isDocs = title.startsWith('docs:') || branch.includes('docs/');
  const isSafe = isDocs ||
                 PATTERNS.safe.prefixes.some(p => title.startsWith(p)) ||
                 PATTERNS.safe.keywords.some(k => text.includes(k));
  
  // Check for DB requirements (but docs PRs don't need DB)
  const needsDB = !isDocs && PATTERNS.db_required.keywords.some(k => text.includes(k));
  
  // Check for breaking changes
  const isBreaking = PATTERNS.breaking.keywords.some(k => text.includes(k));
  
  // Determine risk level
  if (isBreaking) {
    analysis.risk = 'high';
    analysis.notes.push('Contains breaking changes');
  } else if (needsDB) {
    analysis.risk = 'medium';
    analysis.dbRequired = true;
    analysis.notes.push('Requires database setup');
    
    // Identify which collections are needed
    for (const [collection, keywords] of Object.entries(DB_COLLECTIONS)) {
      if (keywords.some(k => text.includes(k.toLowerCase()))) {
        analysis.dbCollections.push(collection);
      }
    }
  } else if (isSafe) {
    analysis.risk = 'safe';
    analysis.notes.push('Safe to merge (docs/fix/config)');
  }
  
  // Check age
  if (analysis.ageInDays > 14) {
    analysis.notes.push(`Open for ${analysis.ageInDays} days`);
  }
  
  return analysis;
}

function generateReport(analyses) {
  const safe = analyses.filter(a => a.risk === 'safe');
  const medium = analyses.filter(a => a.risk === 'medium');
  const high = analyses.filter(a => a.risk === 'high');
  
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║              Village PR Analysis Report 📊                    ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');
  
  console.log(`Total Open PRs: ${analyses.length}`);
  console.log(`🟢 Safe to Merge: ${safe.length}`);
  console.log(`🟡 Medium Risk (DB needed): ${medium.length}`);
  console.log(`🔴 High Risk: ${high.length}\n`);
  
  // Safe PRs
  if (safe.length > 0) {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🟢 SAFE TO MERGE NOW');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    safe.forEach(pr => {
      console.log(`  #${pr.number}: ${pr.title}`);
      console.log(`    Branch: ${pr.branch}`);
      console.log(`    Command: ${pr.mergeCommand}`);
      console.log('');
    });
    
    // Generate batch merge command
    console.log('📋 BATCH MERGE (copy & paste):');
    console.log('─────────────────────────────────────────────────────');
    safe.forEach(pr => console.log(pr.mergeCommand));
    console.log('');
  }
  
  // Medium Risk PRs
  if (medium.length > 0) {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🟡 NEEDS DB SETUP FIRST');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    // Group by required collection
    const byCollection = {};
    medium.forEach(pr => {
      pr.dbCollections.forEach(col => {
        if (!byCollection[col]) byCollection[col] = [];
        byCollection[col].push(pr);
      });
      if (pr.dbCollections.length === 0) {
        if (!byCollection['_unknown']) byCollection['_unknown'] = [];
        byCollection['_unknown'].push(pr);
      }
    });
    
    for (const [collection, prs] of Object.entries(byCollection)) {
      if (collection === '_unknown') {
        console.log(`  📦 Unknown DB requirements:`);
      } else {
        console.log(`  📦 Needs '${collection}' collection:`);
      }
      prs.forEach(pr => {
        console.log(`    #${pr.number}: ${pr.title}`);
      });
      console.log('');
    }
  }
  
  // High Risk PRs
  if (high.length > 0) {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔴 NEEDS CAREFUL REVIEW');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    high.forEach(pr => {
      console.log(`  #${pr.number}: ${pr.title}`);
      console.log(`    Notes: ${pr.notes.join(', ')}`);
      console.log('');
    });
  }
  
  // Merge order recommendation
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📝 RECOMMENDED MERGE ORDER');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  console.log('1. Merge all 🟢 SAFE PRs first (no dependencies)');
  console.log('2. Set up DB collections in PocketBase');
  console.log('3. Merge 🟡 MEDIUM PRs one at a time');
  console.log('4. Carefully review 🔴 HIGH risk PRs');
  console.log('');
}

// Main
const args = process.argv.slice(2);
const jsonOutput = args.includes('--json');
const safeOnly = args.includes('--safe-only');

try {
  const prs = getPRs();
  const analyses = prs.map(analyzePR);
  
  if (jsonOutput) {
    console.log(JSON.stringify(safeOnly ? analyses.filter(a => a.risk === 'safe') : analyses, null, 2));
  } else {
    generateReport(analyses);
  }
} catch (error) {
  console.error('Error:', error.message);
  process.exit(1);
}
