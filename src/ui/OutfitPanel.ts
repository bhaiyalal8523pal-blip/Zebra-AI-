import type { AiAgentModule, ZyvraSnapshot } from '../modules/AiAgentModule';
import type { OutfitId } from '../types';
import { OUTFIT_CATALOG, getOutfitThumbnailDataUrl } from '../xr/OutfitCatalog';

/**
 * Interactive Outfit Customization Panel for JEBRA AI.
 * Displays all 7 wardrobe options with custom garment SVG thumbnails,
 * instant live 3D switching, active indicator, and automatic localStorage persistence.
 * Positioned as a compact side drawer on desktop or smooth bottom sheet on mobile
 * so the centered 3D avatar remains clearly visible during outfit previews.
 */
export class OutfitPanel {
  readonly element: HTMLElement;
  private cardButtons = new Map<OutfitId, HTMLButtonElement>();
  private activeBadgeEls = new Map<OutfitId, HTMLSpanElement>();
  private currentSelected: OutfitId | null = null;

  constructor(private agent: AiAgentModule) {
    this.element = document.createElement('aside');
    this.element.id = 'jebra-outfit-panel';
    this.element.setAttribute('aria-label', 'JEBRA AI Outfit Customization Panel');
    this.element.className =
      'jebra-obsidian jebra-panel-enter pointer-events-auto hidden self-end sm:self-stretch w-full sm:w-[360px] max-h-[min(100%,52vh)] sm:max-h-full flex-col rounded-2xl border overflow-hidden';

    const header = document.createElement('div');
    header.className =
      'flex items-center justify-between gap-2 border-b border-cyan-500/25 px-3 py-2 sm:px-3.5 sm:py-2.5 bg-[#060a17] shrink-0';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'min-w-0';
    const heading = document.createElement('h2');
    heading.className =
      'font-display text-xs sm:text-sm font-bold tracking-wide text-slate-100 flex items-center gap-1.5';
    heading.textContent = '👗 JEBRA AI Outfit Studio (7 Looks)';
    const sub = document.createElement('p');
    sub.className = 'text-[10px] sm:text-[11px] text-cyan-200/80 truncate';
    sub.textContent = 'Select any outfit to update the 3D character live';
    titleWrap.append(heading, sub);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className =
      'min-h-[32px] rounded-lg border border-purple-500/35 bg-[#12121f] px-2.5 py-1 text-xs font-semibold text-slate-200 hover:border-rose-500/60 hover:text-white transition shrink-0';
    closeBtn.textContent = 'Close';
    closeBtn.setAttribute('aria-label', 'Close outfit customization panel');
    closeBtn.addEventListener('click', () => this.agent.setOutfitPanelOpen(false));
    header.append(titleWrap, closeBtn);

    const listWrap = document.createElement('div');
    listWrap.className =
      'zyvra-scroll flex-1 min-h-0 overflow-y-auto p-2 sm:p-3 grid grid-cols-1 gap-1.5 sm:gap-2';

    for (const outfit of OUTFIT_CATALOG) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.outfitId = outfit.id;
      btn.setAttribute('aria-label', `Select outfit ${outfit.nameEn}`);
      btn.className =
        'group w-full min-h-[54px] sm:min-h-[68px] flex items-center gap-2.5 sm:gap-3 rounded-xl border border-purple-500/25 bg-[#0d1020] hover:border-purple-400/70 hover:bg-[#151932] p-1.5 sm:p-2 text-left transition';

      const thumb = document.createElement('img');
      thumb.src = getOutfitThumbnailDataUrl(outfit.id);
      thumb.alt = outfit.nameEn;
      thumb.width = 52;
      thumb.height = 56;
      thumb.className = 'h-11 w-11 sm:h-14 sm:w-[52px] shrink-0 rounded-lg object-contain bg-[#090b16]';

      const info = document.createElement('div');
      info.className = 'flex-1 min-w-0';

      const nameRow = document.createElement('div');
      nameRow.className = 'flex items-center justify-between gap-2';

      const nameEn = document.createElement('span');
      nameEn.className = 'text-xs sm:text-sm font-bold text-slate-100 truncate';
      nameEn.textContent = outfit.nameEn;

      const activeBadge = document.createElement('span');
      activeBadge.className =
        'hidden shrink-0 rounded-md border border-rose-400/60 bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-200';
      activeBadge.textContent = '✓ Active';
      this.activeBadgeEls.set(outfit.id, activeBadge);

      nameRow.append(nameEn, activeBadge);

      const nameHi = document.createElement('p');
      nameHi.className = 'text-[11px] font-medium text-purple-200/90 truncate';
      nameHi.textContent = outfit.nameHi;

      const tagline = document.createElement('p');
      tagline.className = 'text-[10px] text-slate-400 truncate mt-0.5';
      tagline.textContent = outfit.taglineEn;

      info.append(nameRow, nameHi, tagline);
      btn.append(thumb, info);

      btn.addEventListener('click', () => {
        this.agent.setOutfit(outfit.id);
      });

      this.cardButtons.set(outfit.id, btn);
      listWrap.appendChild(btn);
    }

    this.element.append(header, listWrap);
  }

  update(snap: ZyvraSnapshot): void {
    const isOpen = snap.outfitPanelOpen;
    this.element.classList.toggle('hidden', !isOpen);
    this.element.classList.toggle('flex', isOpen);

    if (this.currentSelected !== snap.currentOutfit) {
      this.currentSelected = snap.currentOutfit;
      for (const [id, btn] of this.cardButtons.entries()) {
        const selected = id === snap.currentOutfit;
        btn.setAttribute('aria-pressed', String(selected));
        btn.className = selected
          ? 'group w-full min-h-[54px] sm:min-h-[68px] flex items-center gap-2.5 sm:gap-3 rounded-xl border border-rose-400/80 bg-gradient-to-r from-purple-900/50 to-rose-900/35 p-1.5 sm:p-2 text-left shadow-[0_0_14px_rgba(244,63,94,0.22)] transition'
          : 'group w-full min-h-[54px] sm:min-h-[68px] flex items-center gap-2.5 sm:gap-3 rounded-xl border border-purple-500/25 bg-[#0d1020] hover:border-purple-400/70 hover:bg-[#151932] p-1.5 sm:p-2 text-left transition';
        const badge = this.activeBadgeEls.get(id);
        if (badge) {
          badge.classList.toggle('hidden', !selected);
        }
      }
    }
  }
}
