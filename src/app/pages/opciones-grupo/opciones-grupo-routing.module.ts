import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { OpcionesGrupoPage } from './opciones-grupo.page';

const routes: Routes = [
  {
    path: '',
    component: OpcionesGrupoPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class OpcionesGrupoPageRoutingModule {}
