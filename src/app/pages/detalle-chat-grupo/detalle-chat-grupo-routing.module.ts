import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { DetalleChatGrupoPage } from './detalle-chat-grupo.page';

const routes: Routes = [
  {
    path: '',
    component: DetalleChatGrupoPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class DetalleChatGrupoPageRoutingModule {}
