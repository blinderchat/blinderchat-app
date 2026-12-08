import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { ModalReporteUsuarioPage } from './modal-reporte-usuario.page';

const routes: Routes = [
  {
    path: '',
    component: ModalReporteUsuarioPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class ModalReporteUsuarioPageRoutingModule {}
