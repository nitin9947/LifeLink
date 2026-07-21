import fs from 'fs';
import path from 'path';

const distPath = path.join(process.cwd(), 'dist');
const htmlPath = path.join(distPath, 'index.html');

if (!fs.existsSync(htmlPath)) {
  console.error('Error: dist/index.html not found. Please run "npm run build" first.');
  process.exit(1);
}

let html = fs.readFileSync(htmlPath, 'utf8');

// Flexible regex to match the script tag for index-*.js
const scriptRegex = /<script[^>]+src=["']\/?assets\/([^"']+)["'][^>]*><\/script>/gi;
html = html.replace(scriptRegex, (match, jsFileName) => {
  const jsPath = path.join(distPath, 'assets', jsFileName);
  if (fs.existsSync(jsPath)) {
    console.log(`Inlining JS: ${jsFileName}`);
    const jsContent = fs.readFileSync(jsPath, 'utf8');
    // We wrap the JS content. Note: if the JS content contains "</script>", we escape it.
    const safeJsContent = jsContent.replace(/<\/script>/gi, '<\\/script>');
    return `<script type="module">${safeJsContent}</script>`;
  } else {
    console.warn(`Warning: JS file not found at ${jsPath}`);
    return match;
  }
});

// Flexible regex to match the link tag for index-*.css
const cssRegex = /<link[^>]+href=["']\/?assets\/([^"']+)["'][^>]*>/gi;
html = html.replace(cssRegex, (match, cssFileName) => {
  if (cssFileName.endsWith('.css')) {
    const cssPath = path.join(distPath, 'assets', cssFileName);
    if (fs.existsSync(cssPath)) {
      console.log(`Inlining CSS: ${cssFileName}`);
      const cssContent = fs.readFileSync(cssPath, 'utf8');
      return `<style>${cssContent}</style>`;
    } else {
      console.warn(`Warning: CSS file not found at ${cssPath}`);
      return match;
    }
  }
  return match;
});

// Save as a single self-contained HTML file
const singleHtmlPath = path.join(distPath, 'single.html');
fs.writeFileSync(singleHtmlPath, html, 'utf8');
console.log(`Single self-contained HTML file successfully generated at: ${singleHtmlPath}`);

// Also create a "one-line" minified version if requested
// Simple minifier: remove newlines and extra spaces
const oneLineHtml = html
  .replace(/\r?\n/g, ' ') // replace newlines with spaces
  .replace(/\s+/g, ' ')   // collapse consecutive spaces
  .trim();

const oneLineHtmlPath = path.join(distPath, 'single_oneline.html');
fs.writeFileSync(oneLineHtmlPath, oneLineHtml, 'utf8');
console.log(`One-line minified HTML file successfully generated at: ${oneLineHtmlPath}`);
