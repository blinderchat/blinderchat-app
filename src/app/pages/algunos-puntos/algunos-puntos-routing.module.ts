import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { AlgunosPuntosPage } from './algunos-puntos.page';

const routes: Routes = [
  {
    path: '',
    component: AlgunosPuntosPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class AlgunosPuntosPageRoutingModule {}
