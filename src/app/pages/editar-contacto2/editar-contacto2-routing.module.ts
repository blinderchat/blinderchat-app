import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { EditarContacto2Page } from './editar-contacto2.page';

const routes: Routes = [
  {
    path: '',
    component: EditarContacto2Page
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class EditarContacto2PageRoutingModule {}
