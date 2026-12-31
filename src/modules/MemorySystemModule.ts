import { SEED_MEMORIES } from '../constants';
import type { MemoryItem } from '../types';

const STORAGE_KEY = 'zyvra_x_memories_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Module 13 (List 12): Memory System Module
 * Remembers creator details, user preferences, and long-term facts across sessions
 * with search, update, JSON backup export, and data restore.
 */
export class MemorySystemModule {
  private items: MemoryItem[] = [];
  private storage?: StorageLike;

  constructor(storage?: StorageLike) {
    this.storage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    this.load();
  }

  load(): MemoryItem[] {
    let loaded: MemoryItem[] = [];
    if (this.storage) {
      try {
        const raw = this.storage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            loaded = parsed;
          }
        }
      } catch {
        loaded = [];
      }
    }

    const existingIds = new Set(loaded.map((m) => m.id));
    for (const seed of SEED_MEMORIES) {
      if (!existingIds.has(seed.id)) {
        loaded.unshift({ ...seed });
      }
    }
    this.items = loaded;
    this.save();
    return this.getAll();
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.items));
    } catch {
      // Ignore storage quota errors
    }
  }

  getAll(): MemoryItem[] {
    return this.items.map((item) => ({ ...item }));
  }

  search(query: string): MemoryItem[] {
    const q = query.trim().toLowerCase();
    if (!q) return this.getAll();
    return this.items
      .filter(
        (m) =>
          m.key.toLowerCase().includes(q) ||
          m.value.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q)
      )
      .map((m) => ({ ...m }));
  }

  remember(
    key: string,
    value: string,
    category: MemoryItem['category'] = 'fact'
  ): MemoryItem {
    const cleanKey = key.trim();
    const cleanValue = value.trim();
    if (!cleanKey || !cleanValue) {
      throw new Error('Memory key and value must be non-empty.');
    }

    const existing = this.items.find(
      (item) => item.key.toLowerCase() === cleanKey.toLowerCase() && !item.pinned
    );
    const now = new Date().toISOString();

    if (existing) {
      existing.value = cleanValue;
      existing.category = category;
      existing.updatedAt = now;
      this.save();
      return { ...existing };
    }

    const created: MemoryItem = {
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      key: cleanKey,
      value: cleanValue,
      category,
      pinned: false,
      updatedAt: now,
    };
    this.items.push(created);
    this.save();
    return { ...created };
  }

  updateById(id: string, newValue: string): MemoryItem | null {
    const clean = newValue.trim();
    if (!clean) return null;
    const found = this.items.find((item) => item.id === id);
    if (!found || found.pinned) return null;
    found.value = clean;
    found.updatedAt = new Date().toISOString();
    this.save();
    return { ...found };
  }

  forget(id: string): boolean {
    const target = this.items.find((item) => item.id === id);
    if (!target || target.pinned) return false;
    this.items = this.items.filter((item) => item.id !== id);
    this.save();
    return true;
  }

  exportJson(): string {
    return JSON.stringify({ exportedAt: new Date().toISOString(), memories: this.items }, null, 2);
  }

  importJson(rawJson: string): number {
    const parsed = JSON.parse(rawJson) as { memories?: MemoryItem[] } | MemoryItem[];
    const arr = Array.isArray(parsed) ? parsed : parsed?.memories;
    if (!Array.isArray(arr)) {
      throw new Error('Invalid memory backup JSON format.');
    }
    let added = 0;
    for (const item of arr) {
      if (item && typeof item.key === 'string' && typeof item.value === 'string' && !item.pinned) {
        this.remember(item.key, item.value, item.category ?? 'fact');
        added++;
      }
    }
    return added;
  }
}
