import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ViewState {
  scrollTop = 0;
  visibleCount = 12;
  restore = false;

  save(scrollTop: number, visibleCount: number) {
    this.scrollTop = scrollTop;
    this.visibleCount = visibleCount;
    this.restore = true;
  }
}
