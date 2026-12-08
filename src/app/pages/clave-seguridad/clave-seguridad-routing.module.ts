import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { ClaveSeguridadPage } from './clave-seguridad.page';

const routes: Routes = [
  {
    path: '',
    component: ClaveSeguridadPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class ClaveSeguridadPageRoutingModule {}
