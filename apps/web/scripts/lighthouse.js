const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const URL = `http://localhost:${PORT}`;
const REPORTS_DIR = path.join(__dirname, '..', 'reports');

// Ensure reports directory exists
if (!fs.existsSync(REPORTS_DIR)) {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
}

// Generate timestamp for report
const timestamp = new Date().toISOString().split('T')[0];
const reportPath = path.join(REPORTS_DIR, `lighthouse-${timestamp}.html`);

console.log('Running Lighthouse audit...');
console.log(`URL: ${URL}`);
console.log(`Report will be saved to: ${reportPath}`);

try {
  // Run lighthouse with Chrome flags for Windows compatibility
  const cmd = [
    'npx',
    'lighthouse',
    URL,
    '--output=html',
    `--output-path="${reportPath}"`,
    '--chrome-flags="--headless --no-sandbox --disable-gpu"',
    '--only-categories=performance,accessibility,best-practices,seo,pwa',
    '--quiet'
  ].join(' ');

  execSync(cmd, { stdio: 'inherit', shell: true });

  console.log('\n✓ Lighthouse report generated successfully!');
  console.log(`Report: ${reportPath}`);

  // Also generate JSON for programmatic access
  const jsonReportPath = path.join(REPORTS_DIR, `lighthouse-${timestamp}.json`);
  const jsonCmd = [
    'npx',
    'lighthouse',
    URL,
    '--output=json',
    `--output-path="${jsonReportPath}"`,
    '--chrome-flags="--headless --no-sandbox --disable-gpu"',
    '--only-categories=performance,accessibility,best-practices,seo,pwa',
    '--quiet'
  ].join(' ');

  execSync(jsonCmd, { stdio: 'inherit', shell: true });

  // Read and display scores
  if (fs.existsSync(jsonReportPath)) {
    const report = JSON.parse(fs.readFileSync(jsonReportPath, 'utf-8'));
    const categories = report.categories;

    console.log('\n=== Lighthouse Scores ===');
    Object.keys(categories).forEach(key => {
      const score = Math.round(categories[key].score * 100);
      const status = score >= 90 ? '✓' : score >= 50 ? '!' : '✗';
      console.log(`${status} ${categories[key].title}: ${score}`);
    });
    console.log('========================\n');
  }

} catch (error) {
  console.error('Error running Lighthouse:', error.message);
  console.log('\nMake sure:');
  console.log('1. The web app is running: pnpm --filter web start');
  console.log('2. Chrome is installed');
  console.log('3. lighthouse is installed: npm install -g lighthouse');
  process.exit(1);
}
