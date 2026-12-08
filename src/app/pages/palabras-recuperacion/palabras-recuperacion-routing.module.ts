import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { PalabrasRecuperacionPage } from './palabras-recuperacion.page';

const routes: Routes = [
  {
    path: '',
    component: PalabrasRecuperacionPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class PalabrasRecuperacionPageRoutingModule {}
