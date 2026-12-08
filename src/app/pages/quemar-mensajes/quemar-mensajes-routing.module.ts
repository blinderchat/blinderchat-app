import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { QuemarMensajesPage } from './quemar-mensajes.page';

const routes: Routes = [
  {
    path: '',
    component: QuemarMensajesPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class QuemarMensajesPageRoutingModule {}
