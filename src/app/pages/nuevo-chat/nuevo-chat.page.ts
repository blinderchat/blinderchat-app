import { Component, OnInit } from '@angular/core';
import { ApiService } from 'src/app/services/api.service';
import { UtilitiesService } from 'src/app/services/utilities.service';
import { NavController } from '@ionic/angular';
//import { AnyMxRecord } from 'dns';


@Component({
	selector: 'app-nuevo-chat',
	templateUrl: './nuevo-chat.page.html',
	styleUrls: ['./nuevo-chat.page.scss'],
})
export class NuevoChatPage implements OnInit {
	usuarios: any;
	nombreGrupos: any;
	chats: any[] = [];
	grupos: any[] = [];
	seccionActual: string | null = null;  // Inicialmente no se ha seleccionado ninguna sección
	busquedaRealizada: boolean = false;  // Nueva propiedad para controlar si se ha realizado una búsqueda
	searchTerm: string = '';  // Declara la variable searchTerm para almacenar el término de búsqueda
	datosGrupos: any;

	usuariosFiltrados: any;
	constructor(
		private apiService: ApiService,
		private navCtrl: NavController,
		public utilities: UtilitiesService,
	) { }

	ngOnInit() {
		this.obtenerChats();
		this.obtenerNombreGrupo();
		this.inicializarPantalla();

	}


	async obtenerChats() {
		await this.utilities.showLoading();
		this.apiService.getEntity('obtener-usuario-y-contacto').subscribe(
			(resultados: any) => {
				console.log('Usuarios obtenidos:', resultados);
				this.usuarios = resultados;
				this.utilities.dismissLoading();
				// Llamar a la función que actualiza los chats con los resultados obtenidos
				this.actualizarChats();
			},
			(error: any) => {
				console.error('Error al obtener usuarios:', error);
				// Manejo de errores
			}
		);
	}

	actualizarChats() {
		// Asignar los resultados a la variable 'chats' para usarla en el template
		this.chats = this.usuarios.map(usuario => usuario.contacto);
	}

	obtenerNombreGrupo() {
		this.apiService.getEntity('obtener-nombre-grupo').subscribe(
			(resultados: any[]) => {
				console.log('Datos de los grupos', resultados);
				this.datosGrupos = resultados;
				// Mapear los resultados para obtener un arreglo de nombres
				this.nombreGrupos = resultados.map(grupo => grupo.nombre);

				console.log('Nombres de los grupos:', this.nombreGrupos);
			},
			(error: any) => {
				console.error('Error al obtener los grupos:', error);
			}
		);
	}

	navigateToDetalleChat(usuario) {
		console.log(usuario);
		this.navCtrl.navigateForward('/detalle-chat', {
		  state: {
			chat_id: usuario.usuarioCorrespondiente.id,
			usuario
		  }
		});
	  }

	navigateToDetalleChatGrupo(grupo) {
		console.log(grupo);
		console.log(grupo.id)
		this.navCtrl.navigateForward('/detalle-chat-grupo', {
			state: {
				chat_id: grupo.id,
				grupo
			}
		});
	}

	changeToChats() {
		let chatsButton = document.getElementById('chats-button');
		let chatsWrap = document.getElementById('chats-wrap');

		let gruposButton = document.getElementById('grupos-button');
		let gruposWrap = document.getElementById('grupos-wrap');

		if (chatsButton && chatsButton.className != 'type-on') {
			chatsButton.className = 'type-on';
			if (chatsWrap) {
				chatsWrap.style.display = this.busquedaRealizada ? 'block' : 'none';  // Mostrar solo si se ha realizado una búsqueda
			}
			gruposButton.className = 'type';
			if (gruposWrap) {
				gruposWrap.style.display = 'none';
			}
			this.seccionActual = 'chats';  // Establecer la sección actual como 'chats'
		}
	}

	changeToGrupos() {
		let chatsButton = document.getElementById('chats-button');
		let chatsWrap = document.getElementById('chats-wrap');

		let gruposButton = document.getElementById('grupos-button');
		let gruposWrap = document.getElementById('grupos-wrap');

		if (gruposButton && gruposButton.className != 'type-on') {
			chatsButton.className = 'type';
			if (chatsWrap) {
				chatsWrap.style.display = 'none';
			}
			gruposButton.className = 'type-on';
			if (gruposWrap) {
				gruposWrap.style.display = this.busquedaRealizada ? 'block' : 'none';  // Mostrar solo si se ha realizado una búsqueda
			}
			this.seccionActual = 'grupos';  // Establecer la sección actual como 'grupos'
		}
	}

	inicializarPantalla() {
		console.log('Estoy en chats y se están mostrando');
		this.seccionActual = 'chats';

	}
	buscarEnChatsoGrupos() {
		if (!this.seccionActual) {
			this.seccionActual = 'chats';
		}
		console.log('Sección actual:', this.seccionActual);  // Imprimir la sección actual

		// Obtén el término de búsqueda desde el input
		let searchTerm = (document.getElementById('searchInput') as HTMLInputElement).value;
		console.log('Término de búsqueda:', searchTerm);

		this.apiService.getEntity(`buscar?section=${this.seccionActual}&term=${searchTerm}`)
			.subscribe((response: any) => {
				if (this.seccionActual === 'chats') {
					this.chats = this.filterChatsBySearchTerm(response.resultados, searchTerm);
					console.log('Chats:', this.chats);
				} else if (this.seccionActual === 'grupos') {
					this.grupos = this.filterGruposBySearchTerm(response.resultados, searchTerm);
					console.log('Grupos:', this.grupos);
				}
			});
	}


	filterChatsBySearchTerm(chats: any[], searchTerm: string): any[] {
		// Implementa la lógica para filtrar los chats según el término de búsqueda
		// Retorna un array con los chats filtrados
		return chats.filter(chat => chat.contacto && chat.contacto.includes(searchTerm));
	}

	filterGruposBySearchTerm(grupos: any[], searchTerm: string): any[] {
		// Implementa la lógica para filtrar los grupos según el término de búsqueda
		// Retorna un array con los grupos filtrados
		return grupos.filter(grupo => grupo.nombre && grupo.nombre.includes(searchTerm));  // Validación para evitar null
	}

}
