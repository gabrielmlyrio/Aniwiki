import { Routes } from '@angular/router';
import { CatalogComponent } from './catalog/catalog.component';
import { DetailComponent } from './detail/detail.component';
import { HubComponent } from './community/hub.component';

export const routes: Routes = [
  { path: '', component: HubComponent, data: { page: 'anime' } },
  { path: 'games', component: HubComponent, data: { page: 'game' } },
  { path: 'champions', component: HubComponent, data: { page: 'champions' } },
  { path: 'create-anime', component: HubComponent, data: { page: 'create-anime' } },
  { path: 'create-game', component: HubComponent, data: { page: 'create-game' } },
  { path: 'legacy', component: CatalogComponent },
  { path: 'anime/:id', component: DetailComponent },
  { path: '**', redirectTo: '' },
];
