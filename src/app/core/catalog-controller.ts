import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class CatalogController {
  readonly active = signal<string | null>(null);
  readonly pending = signal<string | null>(null);
  private handler: ((letter: string) => void) | null = null;

  register(handler: (letter: string) => void) {
    this.handler = handler;
  }

  clear() {
    this.handler = null;
    this.active.set(null);
  }

  jump(letter: string): boolean {
    if (!this.handler) {
      return false;
    }
    this.handler(letter);
    return true;
  }
}
