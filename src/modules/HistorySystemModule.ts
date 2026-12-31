import type { HistoryEntry, HistoryStatus, IntentType } from '../types';
import type { StorageLike } from './MemorySystemModule';

const STORAGE_KEY = 'zyvra_x_history_v1';
const MAX_HISTORY_ITEMS = 80;

/**
 * Module 15 (List 12): History System Module
 * Maintains a persistent, filterable, exportable record of past instructions,
 * pending/denied/cancelled requests, and completed deliveries.
 */
export class HistorySystemModule {
  private entries: HistoryEntry[] = [];
  private storage?: StorageLike;

  constructor(storage?: StorageLike) {
    this.storage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    this.load();
  }

  load(): HistoryEntry[] {
    if (this.storage) {
      try {
        const raw = this.storage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            this.entries = parsed;
          }
        }
      } catch {
        this.entries = [];
      }
    }
    return this.getAll();
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.entries));
    } catch {
      // Ignore storage quota errors
    }
  }

  getAll(): HistoryEntry[] {
    return this.entries.map((entry) => ({ ...entry }));
  }

  filter(status: 'all' | HistoryStatus, search = ''): HistoryEntry[] {
    const q = search.trim().toLowerCase();
    return this.entries
      .filter((entry) => (status === 'all' ? true : entry.status === status))
      .filter(
        (entry) =>
          !q ||
          entry.command.toLowerCase().includes(q) ||
          entry.replyHi.toLowerCase().includes(q) ||
          entry.replyEn.toLowerCase().includes(q)
      )
      .map((entry) => ({ ...entry }));
  }

  record(input: {
    command: string;
    intentType: IntentType;
    status: HistoryStatus;
    replyHi: string;
    replyEn: string;
    deliverableSummary?: string;
  }): HistoryEntry {
    const entry: HistoryEntry = {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      command: input.command.trim(),
      intentType: input.intentType,
      status: input.status,
      replyHi: input.replyHi,
      replyEn: input.replyEn,
      timestamp: new Date().toISOString(),
      deliverableSummary: input.deliverableSummary,
    };
    this.entries.unshift(entry);
    if (this.entries.length > MAX_HISTORY_ITEMS) {
      this.entries = this.entries.slice(0, MAX_HISTORY_ITEMS);
    }
    this.persist();
    return { ...entry };
  }

  updateStatus(
    id: string,
    status: HistoryStatus,
    patch?: Partial<Pick<HistoryEntry, 'replyHi' | 'replyEn' | 'deliverableSummary'>>
  ): HistoryEntry | undefined {
    const found = this.entries.find((e) => e.id === id);
    if (!found) return undefined;
    found.status = status;
    if (patch?.replyHi !== undefined) found.replyHi = patch.replyHi;
    if (patch?.replyEn !== undefined) found.replyEn = patch.replyEn;
    if (patch?.deliverableSummary !== undefined) {
      found.deliverableSummary = patch.deliverableSummary;
    }
    this.persist();
    return { ...found };
  }

  exportJson(): string {
    return JSON.stringify({ exportedAt: new Date().toISOString(), history: this.entries }, null, 2);
  }

  clear(): void {
    this.entries = [];
    this.persist();
  }
}
