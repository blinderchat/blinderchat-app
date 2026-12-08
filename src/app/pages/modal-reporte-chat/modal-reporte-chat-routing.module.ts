import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { ModalReporteChatPage } from './modal-reporte-chat.page';

const routes: Routes = [
  {
    path: '',
    component: ModalReporteChatPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class ModalReporteChatPageRoutingModule {}
