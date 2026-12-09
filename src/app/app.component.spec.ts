import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AppComponent } from './app.component';
import { routes } from './app.routes';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('mostra a marca da biblioteca', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(request => request.url.includes('catalog.json')).flush({ generated: true, animes: [] });
    http.expectOne(request => request.url.includes('settings.json')).flush({
      version: '0.1.0',
      signature: 'Made by Lyrio',
      collections: [],
    });
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Ani');
    expect(text).toContain('Wiki');
    expect(text).toContain('Made by Lyrio');
    http.verify();
  });
});
