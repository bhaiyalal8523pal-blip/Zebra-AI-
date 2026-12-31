import { WEBSITE_TEMPLATES } from '../../constants';
import type { AiAgentModule, ZyvraSnapshot } from '../../modules/AiAgentModule';
import type { CodeReviewReport, Deliverable, WebsiteTemplateId } from '../../types';
import { buildZipDataUrl } from '../../utils/zipBuilder';

export class DeliverableTab {
  readonly element: HTMLDivElement;

  private templateSelect!: HTMLSelectElement;
  private embeddedImageDataUrl: string | undefined;
  private uploadBadge!: HTMLSpanElement;
  private urlInput!: HTMLInputElement;

  private viewerBox!: HTMLDivElement;
  private selectedAndroidFileIdx = 0;
  private webPreviewMode: 'desktop' | 'mobile' = 'desktop';
  private showCodeEditor = false;
  private lastKey = '';

  private androidPromptInput!: HTMLInputElement;
  private mode: 'all' | 'android' | 'website';

  constructor(private agent: AiAgentModule, mode: 'all' | 'android' | 'website' = 'all') {
    this.mode = mode;
    this.element = document.createElement('div');
    this.element.className = 'space-y-3';
    this.buildDom();
  }

  private buildDom(): void {
    // 1. Quick Builders & URL Reader Bar
    const toolsCard = document.createElement('div');
    toolsCard.className = 'zyvra-card rounded-xl border p-3 space-y-2.5';

    const title = document.createElement('h3');
    title.className = 'font-display text-xs font-semibold uppercase tracking-wide text-cyan-300';
    title.textContent =
      this.mode === 'android'
        ? 'JEBRA AI · Android App Builder (Kotlin + Jetpack Compose)'
        : this.mode === 'website'
          ? 'JEBRA AI · Website Builder & URL Summarizer'
          : 'JEBRA AI · Builders & URL Summarizer';

    const apiNote = document.createElement('p');
    apiNote.className =
      'text-[11px] text-cyan-200/85 bg-[#070a18] border border-cyan-500/25 rounded-lg px-2.5 py-1.5';
    apiNote.textContent =
      'Free Local: HTML Preview, Live Code Editor, Review Checks & .ZIP Export · Demo Mode (Optional GEMINI_API_KEY): AI Codegen & URL Summary.';

    const webRow = document.createElement('div');
    webRow.className = 'flex flex-wrap items-center gap-1.5';

    this.templateSelect = document.createElement('select');
    this.templateSelect.setAttribute('aria-label', 'Website Template Preset');
    this.templateSelect.className =
      'min-h-[38px] rounded-lg border border-purple-500/35 bg-[#07070c] px-2 py-1.5 text-xs text-slate-100';
    for (const tpl of WEBSITE_TEMPLATES) {
      const opt = document.createElement('option');
      opt.value = tpl.id;
      opt.textContent = tpl.label;
      this.templateSelect.appendChild(opt);
    }

    const uploadLabel = document.createElement('label');
    uploadLabel.className =
      'min-h-[38px] inline-flex items-center cursor-pointer rounded-lg border border-purple-500/35 bg-[#12121d] hover:border-rose-500/60 px-2.5 py-1.5 text-xs text-slate-200 transition';
    uploadLabel.textContent = '🖼️ Embed Image';
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.className = 'sr-only';
    fileInput.addEventListener('change', () => {
      const f = fileInput.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          this.embeddedImageDataUrl = reader.result;
          this.uploadBadge.textContent = `✓ ${f.name.slice(0, 16)}`;
        }
        fileInput.value = '';
      };
      reader.readAsDataURL(f);
    });
    uploadLabel.appendChild(fileInput);

    this.uploadBadge = document.createElement('span');
    this.uploadBadge.className = 'text-[10px] text-purple-300';

    const buildTplBtn = document.createElement('button');
    buildTplBtn.type = 'button';
    buildTplBtn.className =
      'zyvra-neon-btn min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition';
    buildTplBtn.textContent = 'Build Template';
    buildTplBtn.addEventListener('click', () => {
      const tplId = this.templateSelect.value as WebsiteTemplateId;
      const tpl = WEBSITE_TEMPLATES.find((t) => t.id === tplId);
      void this.agent.executeCommand(
        `Create a ${tpl?.label || tplId} website: ${tpl?.promptHint || ''}`,
        { templateType: tplId, embeddedImageDataUrl: this.embeddedImageDataUrl }
      );
    });

    webRow.append(this.templateSelect, uploadLabel, buildTplBtn, this.uploadBadge);

    const urlRow = document.createElement('div');
    urlRow.className = 'flex flex-wrap sm:flex-nowrap gap-1.5';
    this.urlInput = document.createElement('input');
    this.urlInput.type = 'url';
    this.urlInput.placeholder = 'https://... paste URL to summarize';
    this.urlInput.setAttribute('aria-label', 'Website URL to read and summarize');
    this.urlInput.className =
      'min-w-0 flex-1 rounded-lg border border-purple-500/35 bg-[#07070c] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-500/70 focus:outline-none';
    const urlBtn = document.createElement('button');
    urlBtn.type = 'button';
    urlBtn.className =
      'min-h-[38px] shrink-0 rounded-lg border border-purple-500/50 bg-purple-600/30 hover:bg-purple-600/45 px-3 py-1.5 text-xs font-bold text-purple-100 transition';
    urlBtn.textContent = 'Read URL';
    const submitUrl = () => {
      const url = this.urlInput.value.trim();
      if (!url) return;
      void this.agent.executeCommand(`Read and summarize this URL: ${url}`);
    };
    urlBtn.addEventListener('click', submitUrl);
    this.urlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitUrl();
      }
    });
    urlRow.append(this.urlInput, urlBtn);

    const androidRow = document.createElement('div');
    androidRow.className = this.mode === 'website' ? 'hidden' : 'flex flex-wrap sm:flex-nowrap gap-1.5';
    this.androidPromptInput = document.createElement('input');
    this.androidPromptInput.type = 'text';
    this.androidPromptInput.placeholder = 'Android App idea (e.g., Fitness Tracker or Hindi Notes App)...';
    this.androidPromptInput.setAttribute('aria-label', 'Android App Builder prompt');
    this.androidPromptInput.className =
      'min-w-0 flex-1 rounded-lg border border-emerald-500/35 bg-[#07070c] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none';
    const buildAndroidBtn = document.createElement('button');
    buildAndroidBtn.type = 'button';
    buildAndroidBtn.className =
      'min-h-[38px] rounded-lg border border-emerald-500/55 bg-emerald-600/25 hover:bg-emerald-600/40 px-3 py-1.5 text-xs font-bold text-emerald-100 transition shrink-0';
    buildAndroidBtn.textContent = '📱 Build Android App';
    const submitAndroid = () => {
      const idea =
        this.androidPromptInput.value.trim() ||
        'Smart AI Habit & Voice Task Manager Android App (Kotlin Jetpack Compose)';
      void this.agent.executeCommand(`Create a Kotlin Jetpack Compose Android app: ${idea}`);
    };
    buildAndroidBtn.addEventListener('click', submitAndroid);
    this.androidPromptInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitAndroid();
      }
    });
    androidRow.append(this.androidPromptInput, buildAndroidBtn);

    if (this.mode === 'android') {
      webRow.classList.add('hidden');
      urlRow.classList.add('hidden');
    }

    toolsCard.append(title, apiNote, androidRow, webRow, urlRow);

    this.viewerBox = document.createElement('div');
    this.viewerBox.className = 'space-y-3';

    this.element.append(toolsCard, this.viewerBox);
  }

  update(snap: ZyvraSnapshot): void {
    const d = snap.latestDeliverable;
    const stamp = d ? ('createdAt' in d ? d.createdAt : d.executedAt) : 'none';
    const revStamp = d && ('review' in d) && d.review ? `${d.review.checkedAt}|${d.review.errors.length}` : 'norev';
    const key = `${d?.kind || 'none'}|${stamp}|${revStamp}|${this.selectedAndroidFileIdx}|${this.webPreviewMode}|${this.showCodeEditor}|${d?.kind === 'website' ? d.htmlCode.length : 0}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    this.renderDeliverable(d, snap);
  }

  private renderDeliverable(deliverable: Deliverable | null, snap: ZyvraSnapshot): void {
    this.viewerBox.innerHTML = '';

    if (!deliverable) {
      const empty = document.createElement('div');
      empty.className = 'zyvra-card rounded-xl border p-5 text-center space-y-2';
      const p1 = document.createElement('p');
      p1.className = 'font-display text-sm font-semibold text-slate-100';
      p1.textContent = 'अभी कोई Deliverable तैयार नहीं है।';
      const p2 = document.createElement('p');
      p2.className = 'text-xs text-slate-400';
      p2.textContent =
        'Use Website Templates above, Android App Builder, Web Search, URL Reader, or Mobile Control.';
      empty.append(p1, p2);
      this.viewerBox.appendChild(empty);
      return;
    }

    if (deliverable.kind === 'website') {
      const header = document.createElement('div');
      header.className = 'space-y-1';
      const title = document.createElement('h3');
      title.className = 'font-display text-base font-bold text-rose-300';
      title.textContent = `🌐 ${deliverable.title}`;
      const summary = document.createElement('p');
      summary.className = 'text-xs text-slate-300';
      summary.textContent = `${deliverable.summaryHi} — ${deliverable.summaryEn}`;
      header.append(title, summary);

      const actions = document.createElement('div');
      actions.className = 'flex flex-wrap items-center gap-1.5';

      const desktopBtn = this.makeToggleBtn('Desktop', this.webPreviewMode === 'desktop', () => {
        this.webPreviewMode = 'desktop';
        this.lastKey = '';
        this.renderDeliverable(deliverable, snap);
      });
      const mobileBtn = this.makeToggleBtn('Mobile (375px)', this.webPreviewMode === 'mobile', () => {
        this.webPreviewMode = 'mobile';
        this.lastKey = '';
        this.renderDeliverable(deliverable, snap);
      });
      const codeBtn = this.makeToggleBtn(
        this.showCodeEditor ? 'Hide Code Editor' : '✏️ Edit Code',
        this.showCodeEditor,
        () => {
          this.showCodeEditor = !this.showCodeEditor;
          this.lastKey = '';
          this.renderDeliverable(deliverable, snap);
        }
      );

      const downloadBtn = document.createElement('button');
      downloadBtn.type = 'button';
      downloadBtn.className =
        'zyvra-neon-btn min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition';
      downloadBtn.textContent = '⬇ Download jebra-website.html';
      downloadBtn.addEventListener('click', () => {
        const blob = new Blob([deliverable.htmlCode], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'jebra-website.html';
        a.click();
        this.agent.registerDownload('jebra-website.html', 'website', 'text/html', url, blob.size);
      });

      const reviewBtn = document.createElement('button');
      reviewBtn.type = 'button';
      reviewBtn.className =
        'min-h-[38px] rounded-lg border border-purple-500/45 bg-purple-600/20 hover:bg-purple-600/35 px-2.5 py-1 text-xs font-semibold text-purple-100 transition';
      reviewBtn.textContent = '🧪 Review & Test Code';
      reviewBtn.addEventListener('click', () => {
        this.agent.runDeliverableReview();
      });

      actions.append(desktopBtn, mobileBtn, codeBtn, reviewBtn, downloadBtn);
      this.viewerBox.append(header, actions);

      if (this.showCodeEditor) {
        const editorWrap = document.createElement('div');
        editorWrap.className = 'space-y-1.5';
        const textarea = document.createElement('textarea');
        textarea.value = deliverable.htmlCode;
        textarea.rows = 8;
        textarea.setAttribute('aria-label', 'Live HTML code editor');
        textarea.className =
          'w-full rounded-xl border border-purple-500/35 bg-[#07070c] p-2.5 text-xs font-mono text-purple-200 focus:border-rose-500/70 focus:outline-none';
        const applyRow = document.createElement('div');
        applyRow.className = 'flex items-center justify-between gap-2';
        const validation = this.agent.websiteBuilder.validateHtml(deliverable.htmlCode);
        const valText = document.createElement('span');
        valText.className = validation.valid ? 'text-[11px] text-emerald-300' : 'text-[11px] text-rose-300';
        valText.textContent = validation.valid ? '✓ Valid HTML5 Structure' : validation.issues.join(' ');
        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className =
          'min-h-[36px] rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1 text-xs font-bold text-slate-950 transition';
        applyBtn.textContent = 'Apply Live Code';
        applyBtn.addEventListener('click', () => {
          this.agent.updateWebsiteDeliverableCode(textarea.value);
        });
        applyRow.append(valText, applyBtn);
        editorWrap.append(textarea, applyRow);
        this.viewerBox.appendChild(editorWrap);
      }

      const frameOuter = document.createElement('div');
      frameOuter.className = 'w-full flex justify-center bg-[#050508] rounded-xl border border-purple-500/25 p-2';
      const iframe = document.createElement('iframe');
      iframe.title = deliverable.title;
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.srcdoc = deliverable.htmlCode;
      iframe.className =
        this.webPreviewMode === 'mobile'
          ? 'w-[375px] max-w-full h-80 rounded-xl border-2 border-purple-500/40 bg-white'
          : 'w-full h-80 rounded-xl border border-purple-500/25 bg-white';
      frameOuter.appendChild(iframe);
      this.viewerBox.appendChild(frameOuter);
      if (deliverable.review) {
        this.viewerBox.appendChild(this.renderReviewCard(deliverable.review));
      }
      return;
    }

    if (deliverable.kind === 'android') {
      const header = document.createElement('div');
      header.className = 'space-y-1';
      const title = document.createElement('h3');
      title.className = 'font-display text-base font-bold text-purple-300';
      title.textContent = `📱 ${deliverable.appName} (${deliverable.packageName})`;
      const summary = document.createElement('p');
      summary.className = 'text-xs text-slate-300';
      summary.textContent = `${deliverable.summaryHi} — ${deliverable.summaryEn}`;
      header.append(title, summary);
      this.viewerBox.appendChild(header);

      // Interactive Android Phone UI Preview
      if (deliverable.screenPreview) {
        const sp = deliverable.screenPreview;
        const phoneShell = document.createElement('div');
        phoneShell.className =
          'mx-auto w-64 rounded-3xl border-4 border-purple-500/35 bg-[#050508] p-3 shadow-xl space-y-2.5';
        const topBar = document.createElement('div');
        topBar.className = 'rounded-xl px-3 py-2 text-white font-bold text-xs';
        topBar.style.backgroundColor = sp.primaryColor || '#a855f7';
        topBar.textContent = sp.title;
        const sub = document.createElement('p');
        sub.className = 'text-[11px] text-slate-400';
        sub.textContent = sp.subtitle;
        phoneShell.append(topBar, sub);
        for (const c of sp.cards.slice(0, 3)) {
          const card = document.createElement('div');
          card.className = 'rounded-lg border border-purple-500/20 bg-[#0b0b13] px-2.5 py-2 text-xs text-slate-200';
          card.textContent = c;
          phoneShell.appendChild(card);
        }
        const fab = document.createElement('button');
        fab.type = 'button';
        fab.className = 'min-h-[38px] w-full rounded-xl py-1.5 text-xs font-bold text-white';
        fab.style.backgroundColor = sp.primaryColor || '#ff2a55';
        fab.textContent = sp.actionLabel || 'Run Action';
        fab.addEventListener('click', () => {
          fab.textContent = `✓ ${sp.actionLabel} Triggered`;
        });
        phoneShell.appendChild(fab);
        this.viewerBox.appendChild(phoneShell);
      }

      if (deliverable.files.length > 0) {
        const fileTabs = document.createElement('div');
        fileTabs.className = 'flex flex-wrap gap-1.5';
        const safeIdx = Math.min(this.selectedAndroidFileIdx, deliverable.files.length - 1);

        deliverable.files.forEach((f, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = f.path.split('/').pop() || f.path;
          btn.className =
            idx === safeIdx
              ? 'min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-mono bg-purple-500/20 border border-purple-400 text-purple-200'
              : 'min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-mono bg-[#0b0b13] border border-purple-500/25 text-slate-300';
          btn.addEventListener('click', () => {
            this.selectedAndroidFileIdx = idx;
            this.lastKey = '';
            this.renderDeliverable(deliverable, snap);
          });
          fileTabs.appendChild(btn);
        });

        const activeFile = deliverable.files[safeIdx];
        const pre = document.createElement('pre');
        pre.className =
          'zyvra-scroll max-h-64 overflow-auto rounded-xl border border-purple-500/25 bg-[#07070c] p-3 text-xs font-mono text-slate-200';
        pre.textContent = `// ${activeFile.path}\n${activeFile.content}`;

        const dlRow = document.createElement('div');
        dlRow.className = 'flex flex-wrap gap-2';
        const downloadBtn = document.createElement('button');
        downloadBtn.type = 'button';
        downloadBtn.className =
          'zyvra-neon-btn min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition';
        downloadBtn.textContent = `Download ${activeFile.path.split('/').pop()}`;
        downloadBtn.addEventListener('click', () => {
          const fname = activeFile.path.split('/').pop() || 'MainActivity.kt';
          this.downloadText(activeFile.content, fname, 'android');
        });

        const zipBtn = document.createElement('button');
        zipBtn.type = 'button';
        zipBtn.className =
          'min-h-[38px] rounded-lg border border-emerald-500/55 bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/35';
        zipBtn.textContent = '📦 Export Project (.zip)';
        zipBtn.addEventListener('click', () => {
          const zipName = `${deliverable.appName.replace(/[^a-z0-9]+/gi, '_')}_android_project.zip`;
          const zipDataUrl = buildZipDataUrl(
            deliverable.files.map((f) => ({ path: f.path, content: f.content }))
          );
          const b64 = (zipDataUrl.split(',')[1] || '').replace(/=+$/, '');
          const byteLength = Math.floor((b64.length * 3) / 4);
          const a = document.createElement('a');
          a.href = zipDataUrl;
          a.download = zipName;
          a.click();
          this.agent.registerDownload(
            zipName,
            'android',
            'application/zip',
            zipDataUrl,
            byteLength
          );
        });

        const reviewBtn = document.createElement('button');
        reviewBtn.type = 'button';
        reviewBtn.className =
          'min-h-[38px] rounded-lg border border-purple-500/45 bg-purple-600/20 px-3 py-1.5 text-xs font-semibold text-purple-100 transition hover:bg-purple-600/35';
        reviewBtn.textContent = '🧪 Review & Test Code';
        reviewBtn.addEventListener('click', () => {
          this.agent.runDeliverableReview();
        });
        dlRow.append(downloadBtn, zipBtn, reviewBtn);

        const apkNote = document.createElement('p');
        apkNote.className = 'text-[11px] text-slate-300 bg-[#07070c] border border-amber-500/30 rounded-lg px-2.5 py-2';
        apkNote.textContent =
          'Honest Build Notice: Browser apps cannot run native Android Gradle/SDK toolchains to sign binary .apk files directly. Export the full Kotlin + Jetpack Compose .zip project above and open it in Android Studio to compile an APK.';

        this.viewerBox.append(fileTabs, dlRow, pre, apkNote);
      }
      if (deliverable.review) {
        this.viewerBox.appendChild(this.renderReviewCard(deliverable.review));
      }
      return;
    }

    if (deliverable.kind === 'search') {
      const box = document.createElement('div');
      box.className = 'zyvra-card rounded-xl border p-3.5 space-y-3';
      const title = document.createElement('h3');
      title.className = 'font-display text-sm font-bold text-rose-300';
      title.textContent = `🔍 Web Search: ${deliverable.query}`;
      const body = document.createElement('p');
      body.className = 'text-sm text-slate-100 whitespace-pre-line';
      body.textContent = deliverable.summary;
      box.append(title, body);

      if (deliverable.citations.length > 0) {
        const citeHead = document.createElement('p');
        citeHead.className = 'text-xs font-mono uppercase text-purple-300 pt-2';
        citeHead.textContent = 'Grounded Sources';
        box.appendChild(citeHead);

        const list = document.createElement('ul');
        list.className = 'space-y-1.5';
        for (const cite of deliverable.citations) {
          const li = document.createElement('li');
          const a = document.createElement('a');
          a.href = cite.uri;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.className = 'text-xs text-purple-300 hover:text-rose-300 hover:underline break-all';
          a.textContent = `↗ ${cite.title}`;
          li.appendChild(a);
          list.appendChild(li);
        }
        box.appendChild(list);
      }
      this.viewerBox.appendChild(box);
      return;
    }

    if (deliverable.kind === 'url_read') {
      const box = document.createElement('div');
      box.className = 'zyvra-card rounded-xl border border-purple-500/40 p-3.5 space-y-2';
      const title = document.createElement('h3');
      title.className = 'font-display text-sm font-bold text-purple-300 break-all';
      title.textContent = `🔗 URL Summary: ${deliverable.url}`;
      const body = document.createElement('p');
      body.className = 'text-sm text-slate-100 whitespace-pre-line';
      body.textContent = deliverable.summary;
      box.append(title, body);
      this.viewerBox.appendChild(box);
      return;
    }

    if (deliverable.kind === 'mobile_control') {
      const box = document.createElement('div');
      box.className = 'rounded-xl border border-purple-500/45 bg-purple-950/30 p-4 space-y-2';
      const title = document.createElement('h3');
      title.className = 'font-display text-sm font-bold text-purple-200';
      title.textContent = `📱 Mobile Control Approved: ${deliverable.appTarget}`;
      const desc = document.createElement('p');
      desc.className = 'text-xs text-slate-200';
      desc.textContent = deliverable.actionDescription;
      box.append(title, desc);

      if (deliverable.launchUrl) {
        const link = document.createElement('a');
        link.href = deliverable.launchUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.className =
          'zyvra-neon-btn inline-flex items-center min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold';
        link.textContent = `Launch ${deliverable.appTarget}`;
        box.appendChild(link);
      }
      this.viewerBox.appendChild(box);
    }
  }

  private makeToggleBtn(label: string, active: boolean, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.className = active
      ? 'min-h-[38px] rounded-lg px-2.5 py-1 text-xs font-semibold bg-rose-500/20 border border-rose-500/60 text-rose-200'
      : 'min-h-[38px] rounded-lg px-2.5 py-1 text-xs bg-[#0b0b13] border border-purple-500/30 text-slate-300';
    btn.addEventListener('click', onClick);
    return btn;
  }

  private renderReviewCard(review: CodeReviewReport): HTMLDivElement {
    const card = document.createElement('div');
    card.className = review.passed
      ? 'zyvra-card rounded-xl border border-purple-500/40 p-3 space-y-2 text-xs'
      : 'rounded-xl border border-rose-500/65 bg-rose-950/35 p-3 space-y-2 text-xs';

    const top = document.createElement('div');
    top.className = 'flex items-center justify-between gap-2';
    const head = document.createElement('h4');
    head.className = review.passed
      ? 'font-display font-bold text-purple-200'
      : 'font-display font-bold text-rose-200';
    head.textContent = review.passed ? `✅ ${review.summaryHi}` : `⚠️ ${review.summaryHi}`;
    const badge = document.createElement('span');
    badge.className = review.passed
      ? 'rounded px-1.5 py-0.5 font-mono text-[10px] bg-purple-500/20 text-purple-200'
      : 'rounded px-1.5 py-0.5 font-mono text-[10px] bg-rose-500/25 text-rose-200';
    badge.textContent = `${review.checks.filter((c) => c.passed).length}/${review.checks.length} PASSED`;
    top.append(head, badge);
    card.appendChild(top);

    const list = document.createElement('div');
    list.className = 'space-y-1';
    for (const c of review.checks) {
      const row = document.createElement('div');
      row.className = 'flex items-start justify-between gap-2 border-t border-purple-500/15 pt-1';
      const left = document.createElement('span');
      left.className = c.passed ? 'text-slate-200' : 'text-rose-200 font-semibold';
      left.textContent = `${c.passed ? '✓' : '✗'} ${c.name}: ${c.detail}`;
      row.appendChild(left);
      list.appendChild(row);
    }
    card.appendChild(list);

    if (review.warnings.length > 0) {
      const warnBox = document.createElement('p');
      warnBox.className = 'text-[11px] text-amber-200 bg-amber-950/30 border border-amber-500/30 rounded-lg p-2';
      warnBox.textContent = `Warnings: ${review.warnings.join(' | ')}`;
      card.appendChild(warnBox);
    }

    const apiBox = document.createElement('div');
    apiBox.className = 'rounded-lg border border-purple-500/25 bg-[#07070c] p-2 space-y-1';
    const apiTitle = document.createElement('p');
    apiTitle.className = 'font-mono text-[10px] uppercase tracking-wider text-rose-300';
    apiTitle.textContent = '🔑 Required API Keys & Paid Services';
    apiBox.appendChild(apiTitle);
    for (const item of review.requiredApisOrServices) {
      const p = document.createElement('p');
      p.className = 'text-[11px] text-slate-300';
      p.textContent = `• ${item}`;
      apiBox.appendChild(p);
    }
    card.appendChild(apiBox);
    return card;
  }

  private downloadText(content: string, filename: string, category: 'android' | 'code' = 'android'): void {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    this.agent.registerDownload(filename, category, 'text/plain', url, blob.size);
  }
}
