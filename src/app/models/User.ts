/* Datos del objeto Usuario */

export interface User {
    id?: number;
    name?: string;
    email?: string,
    password?: string,
    password_confirmation?: string,
    api_token?: string,
    avatar?: string,
    givenName?: string,
    role_id?: any;
    nombre_usuario?: any,
    estado?: string | null   // frase de estado que ven sus contactos
}