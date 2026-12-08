import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { OpcionesChatPage } from './opciones-chat.page';

const routes: Routes = [
  {
    path: '',
    component: OpcionesChatPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class OpcionesChatPageRoutingModule {}
