export interface Mensaje {
  id?: number;
  texto?: string;
  user_id?: number;
  user_name?: string;
  created_at?: any;
  updated_at?: any;
  chat_id?: number;
  imagen?: any;
  urlImagen?: string;
  avatar?: string;
  visto?: any;
  entregado?: any;
  full_url_audio?: string;
  check?: any;

  e2ee?: boolean;
  e2ee_session_id?: string;
  e2ee_message_type?: number;
  e2ee_ciphertext?: string;
  e2ee_adjunto?: string;

  // Grupos: una copia cifrada por cada miembro.
  e2ee_destinatarios?: Array<{
    user_id: number;
    e2ee_session_id: string;
    e2ee_message_type: number;
    e2ee_ciphertext: string;
  }>;

  // Nota de voz o foto cifradas: lo que viaja dentro del mensaje Olm.
  notaVoz?: NotaVoz;
  imagenCifrada?: ImagenCifrada;
  videoCifrado?: VideoCifrado;

  // Foto o vídeo que se está enviando desde este móvil (aún no está en el
  // servidor): porcentaje 0-100 que se muestra encima.
  enviando?: number;
  temporal?: boolean;
}

export interface VideoCifrado {
  bcv: 1;
  tipo: 'video';
  k: string;
  iv: string;
  h: string;
  m: string;
  // Duración (s), tamaño (bytes), ancho y alto, y miniatura JPEG pequeña (data URL).
  d: number;
  s: number;
  an?: number;
  al?: number;
  t?: string;
}

export interface ImagenCifrada {
  bcv: 1;
  tipo: 'imagen';
  k: string;
  iv: string;
  h: string;
  m: string;
  // Ancho y alto en píxeles, para reservar el hueco antes de descargarla.
  an?: number;
  al?: number;
}

export interface NotaVoz {
  bcv: 1;
  tipo: 'audio';
  // Clave AES-256-GCM, IV y SHA-256 del archivo cifrado, en base64.
  k: string;
  iv: string;
  h: string;
  // Duración en segundos y tipo MIME del audio original.
  d: number;
  m: string;
}
