import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { resetMockState } from "../lib/mockApi";

/** Capture everything written to the clipboard so tests can diff it against the DOM. */
export const clipboardLog: string[] = [];

Object.defineProperty(globalThis.navigator, "clipboard", {
  configurable: true,
  value: {
    writeText: vi.fn(async (text: string) => {
      clipboardLog.push(text);
    }),
    readText: vi.fn(async () => clipboardLog[clipboardLog.length - 1] ?? ""),
  },
});

/**
 * Small in-memory Storage installed on both window and globalThis. jsdom normally provides it,
 * but Node 26 ships a stub `localStorage` global that shadows it, so we install a deterministic
 * one and make every test file independent of the runtime it happens to run on.
 */
class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

const memoryLocal = new MemoryStorage();
Object.defineProperty(window, "localStorage", { configurable: true, value: memoryLocal });
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: memoryLocal });

afterEach(() => {
  cleanup();
  clipboardLog.length = 0;
  memoryLocal.clear();
  resetMockState();
  vi.useRealTimers();
});
