import { Routes } from '@angular/router';
import { CatalogComponent } from './catalog/catalog.component';
import { DetailComponent } from './detail/detail.component';

export const routes: Routes = [
  { path: '', component: CatalogComponent },
  { path: 'anime/:id', component: DetailComponent },
  { path: '**', redirectTo: '' },
];
