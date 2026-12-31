import type { CodingAssistResult, CodingFile, CodingIssue } from '../types';
import { demoCodeAssist } from './DemoModeFallbacks';
import { fetchWithTimeout } from './fetchWithTimeout';

const DEFAULT_PROJECT_FILES: CodingFile[] = [
  {
    id: 'file-html',
    name: 'index.html',
    language: 'html',
    updatedAt: new Date().toISOString(),
    content: `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>JEBRA AI Sandbox</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <main class="panel">
    <span class="badge">JEBRA AI · WORKSTATION</span>
    <h1 id="heading">Interactive Workspace Ready</h1>
    <p>Edit HTML, CSS, or JavaScript in the Coding Workstation and click Run Preview.</p>
    <button id="pulseBtn" type="button">Test Live Script</button>
    <p id="counterText">Clicks: 0</p>
  </main>
  <script src="app.js"></script>
</body>
</html>`,
  },
  {
    id: 'file-css',
    name: 'styles.css',
    language: 'css',
    updatedAt: new Date().toISOString(),
    content: `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at top, #132146, #040712);
  color: #f8fafc;
  font-family: system-ui, sans-serif;
}
.panel {
  max-width: 420px;
  padding: 24px;
  border-radius: 18px;
  background: rgba(9, 14, 32, 0.92);
  border: 1px solid rgba(34, 211, 238, 0.45);
  text-align: center;
}
.badge {
  display: inline-block;
  font-size: 11px;
  letter-spacing: 0.12em;
  color: #67e8f9;
}
button {
  margin-top: 12px;
  padding: 10px 18px;
  border: none;
  border-radius: 10px;
  cursor: pointer;
  color: white;
  font-weight: 700;
  background: linear-gradient(135deg, #06b6d4, #7c3aed);
}`,
  },
  {
    id: 'file-js',
    name: 'app.js',
    language: 'javascript',
    updatedAt: new Date().toISOString(),
    content: `let count = 0;
const btn = document.getElementById('pulseBtn');
const label = document.getElementById('counterText');
if (btn && label) {
  btn.addEventListener('click', () => {
    count += 1;
    label.textContent = 'Clicks: ' + count;
  });
}`,
  },
];

function inferLanguage(name: string): CodingFile['language'] {
  const lower = name.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.kt')) return 'kotlin';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.md')) return 'markdown';
  return 'javascript';
}

function checkBalancedPairs(source: string): string | null {
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/(["'`])(?:\\[\s\S]|(?!\1)[^\\])*\1/g, '""');
  let curly = 0;
  let paren = 0;
  for (const ch of stripped) {
    if (ch === '{') curly++;
    else if (ch === '}') curly--;
    else if (ch === '(') paren++;
    else if (ch === ')') paren--;
    if (curly < 0 || paren < 0) return 'Unexpected closing brace or parenthesis.';
  }
  if (curly !== 0) return `Unbalanced curly braces (delta ${curly}).`;
  if (paren !== 0) return `Unbalanced parentheses (delta ${paren}).`;
  return null;
}

/**
 * JEBRA AI Coding Workstation Module
 * Manages multi-file editing, real static/syntax error checks, combined live preview,
 * and Gemini AI coding assistance.
 */
export class CodingWorkstationModule {
  private files: CodingFile[] = DEFAULT_PROJECT_FILES.map((f) => ({ ...f }));
  private activeFileId = 'file-html';
  private issues: CodingIssue[] = [];
  private lastAssistResult: CodingAssistResult | null = null;
  private busy = false;
  private lastError = '';
  private demoModePreferred = false;
  private onUpdate?: () => void;

  constructor() {
    this.runChecks();
  }

  setDemoModePreferred(enabled: boolean): void {
    this.demoModePreferred = Boolean(enabled);
  }

  setChangeListener(listener: () => void): void {
    this.onUpdate = listener;
  }

  getState() {
    return {
      files: this.files.map((f) => ({ ...f })),
      activeFileId: this.activeFileId,
      issues: [...this.issues],
      lastAssistResult: this.lastAssistResult ? { ...this.lastAssistResult } : null,
      busy: this.busy,
      lastError: this.lastError,
    };
  }

  getActiveFile(): CodingFile {
    return this.files.find((f) => f.id === this.activeFileId) ?? this.files[0];
  }

  selectFile(id: string): void {
    if (this.files.some((f) => f.id === id)) {
      this.activeFileId = id;
      this.onUpdate?.();
    }
  }

  createFile(name: string, initialContent = ''): CodingFile {
    const cleanName = name.trim() || `script-${this.files.length + 1}.js`;
    const file: CodingFile = {
      id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      language: inferLanguage(cleanName),
      content: initialContent,
      updatedAt: new Date().toISOString(),
    };
    this.files.push(file);
    this.activeFileId = file.id;
    this.runChecks();
    this.onUpdate?.();
    return { ...file };
  }

  updateFileContent(id: string, content: string): void {
    const found = this.files.find((f) => f.id === id);
    if (!found) return;
    found.content = content;
    found.updatedAt = new Date().toISOString();
    this.runChecks();
    this.onUpdate?.();
  }

  deleteFile(id: string): boolean {
    if (this.files.length <= 1) return false;
    this.files = this.files.filter((f) => f.id !== id);
    if (this.activeFileId === id) {
      this.activeFileId = this.files[0].id;
    }
    this.runChecks();
    this.onUpdate?.();
    return true;
  }

  runChecks(): CodingIssue[] {
    const found: CodingIssue[] = [];
    for (const file of this.files) {
      if (file.language === 'javascript') {
        try {
          const clean = file.content
            .replace(/^\s*import\s+[^;]+;?/gm, '')
            .replace(/^\s*export\s+/gm, '');
          new Function(clean);
        } catch (err) {
          found.push({
            fileName: file.name,
            severity: 'error',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      } else if (file.language === 'json') {
        try {
          JSON.parse(file.content || '{}');
        } catch (err) {
          found.push({
            fileName: file.name,
            severity: 'error',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      } else if (file.language === 'css' || file.language === 'kotlin') {
        const imbalance = checkBalancedPairs(file.content);
        if (imbalance) {
          found.push({
            fileName: file.name,
            severity: 'error',
            message: imbalance,
          });
        }
      } else if (file.language === 'html') {
        if (!/<body[\s>]/i.test(file.content)) {
          found.push({
            fileName: file.name,
            severity: 'warning',
            message: 'Missing <body> element in HTML document.',
          });
        }
        const openScripts = (file.content.match(/<script\b/gi) || []).length;
        const closeScripts = (file.content.match(/<\/script>/gi) || []).length;
        if (openScripts !== closeScripts) {
          found.push({
            fileName: file.name,
            severity: 'error',
            message: `Unbalanced <script> tags (${openScripts}/${closeScripts}).`,
          });
        }
      }
    }
    this.issues = found;
    return [...this.issues];
  }

  buildPreviewHtml(): string {
    const htmlFile = this.files.find((f) => f.language === 'html');
    const cssText = this.files
      .filter((f) => f.language === 'css')
      .map((f) => f.content)
      .join('\n');
    const jsText = this.files
      .filter((f) => f.language === 'javascript')
      .map((f) => f.content)
      .join('\n');

    let base =
      htmlFile?.content ||
      '<!doctype html><html><head><meta charset="UTF-8"></head><body><div id="app">No HTML file</div></body></html>';

    // Replace local stylesheet/script refs with inlined workspace CSS/JS so iframe preview works offline
    base = base.replace(/<link[^>]+href=["'][^"']*styles\.css["'][^>]*>/gi, '');
    base = base.replace(/<script[^>]+src=["'][^"']*app\.js["'][^>]*>\s*<\/script>/gi, '');

    if (cssText.trim()) {
      const styleBlock = `<style>${cssText}</style>`;
      base = /<\/head>/i.test(base) ? base.replace(/<\/head>/i, `${styleBlock}</head>`) : `${styleBlock}${base}`;
    }
    if (jsText.trim()) {
      const scriptBlock = `<script>${jsText}<\/script>`;
      base = /<\/body>/i.test(base) ? base.replace(/<\/body>/i, `${scriptBlock}</body>`) : `${base}${scriptBlock}`;
    }
    return base;
  }

  async askCodeAssistant(
    taskPrompt: string,
    applyFix = false,
    demoMode?: boolean
  ): Promise<CodingAssistResult | null> {
    const file = this.getActiveFile();
    if (this.busy) return null;
    this.busy = true;
    this.lastError = '';
    this.onUpdate?.();

    const useDemo = demoMode ?? this.demoModePreferred;
    try {
      try {
        const response = await fetchWithTimeout('/api/jebra/code-assist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          timeoutMs: 25000,
          body: JSON.stringify({
            fileName: file.name,
            language: file.language,
            code: file.content,
            task: taskPrompt,
            demoMode: useDemo,
          }),
        });
        const data = (await response.json()) as CodingAssistResult & { error?: string };
        if (response.ok && data.summary) {
          this.lastAssistResult = data;
          if (applyFix && data.fixedCode && data.fixedCode.trim()) {
            this.updateFileContent(file.id, data.fixedCode);
          }
          return data;
        }
      } catch {
        // Fall back to deterministic static analyzer
      }

      const fallback = demoCodeAssist({
        fileName: file.name,
        language: file.language,
        code: file.content,
        task: taskPrompt,
      });
      this.lastAssistResult = fallback;
      if (applyFix && fallback.fixedCode && fallback.fixedCode.trim()) {
        this.updateFileContent(file.id, fallback.fixedCode);
      }
      return fallback;
    } finally {
      this.busy = false;
      this.onUpdate?.();
    }
  }
}
