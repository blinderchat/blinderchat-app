# Blinder Chat — app y cifrado

Código fuente de la app de mensajería **Blinder Chat** para Android e iPhone, incluido su módulo de cifrado de extremo a extremo.

Publicamos este código para que cualquiera pueda comprobar cómo se cifran los mensajes.

*English below.*

## Qué hay aquí

| Carpeta | Qué es |
|---|---|
| `src/` | La app (Ionic + Angular). |
| `native/e2ee/` | El cifrado de extremo a extremo, en Rust, basado en [vodozemac](https://github.com/matrix-org/vodozemac) (Olm). |
| `android/` | El proyecto Android (Capacitor) y sus plugins en Java. |
| `ios/`, `native/ios/` | El proyecto iOS (Capacitor) y sus plugins en Swift. |

## Cómo funciona el cifrado

- Cada móvil crea sus propias claves con vodozemac. Las claves privadas **no salen nunca del móvil**:
  - en Android se guardan cifradas con una clave del Android Keystore (AES-GCM);
  - en iPhone se guardan en el Llavero, solo en ese dispositivo.
- Al servidor solo se envían las claves públicas, que sirven para que otros puedan empezar una conversación cifrada contigo.
- Los mensajes, fotos, vídeos y audios se cifran en el móvil antes de enviarse. El servidor solo guarda y reparte datos cifrados que no puede leer.
- Las notas privadas también se cifran en el móvil.
- El código de Rust es el mismo en las dos plataformas: Android lo usa por JNI (`native/e2ee/src/android.rs`) e iPhone por una interfaz C (`native/e2ee/src/ffi.rs`).

### Lo que NO está cifrado de extremo a extremo

Lo decimos claramente para que nadie se lleve una idea equivocada:

- **Los chats con el equipo de soporte** no van cifrados de extremo a extremo.
- **Los datos necesarios para que el servicio funcione**: el nombre de usuario, la foto de perfil (si la pones), quién habla con quién y cuándo, y el token para las notificaciones.
- Cada cuenta tiene **un solo dispositivo activo**: si inicias sesión en otro móvil, los mensajes antiguos cifrados no se pueden leer en el nuevo.

## Compilar

Necesitas Node 18, Rust (con [cargo-ndk](https://github.com/bbqsrc/cargo-ndk) para Android) y Android Studio o Xcode.

```bash
npm ci --legacy-peer-deps
npx ng build

# Cifrado para Android
cd native/e2ee
cargo ndk -t arm64-v8a -o ../../android/app/src/main/jniLibs build --release
cargo test
cd ../..

npx cap sync android
```

Para iPhone: `bash native/ios/build-rust-ios.sh`, `npx ng build --configuration=ios`, `node scripts/limpiar-ios.js` y `npx cap sync ios`.

**Firebase (notificaciones):** los archivos `google-services.json` y `GoogleService-Info.plist` no están en el repositorio. Para tu propia compilación crea un proyecto en Firebase y pon los tuyos. Hay una plantilla en `android/app/google-services.example.json`.

**El servidor** de Blinder Chat no forma parte de este repositorio.

## Seguridad

Si encuentras un fallo de seguridad, **no abras una incidencia pública**. Sigue los pasos de [SECURITY.md](SECURITY.md).

## Licencia

Copyright © 2026 BlinderChat. Código bajo licencia **GNU AGPL-3.0** (ver [LICENSE](LICENSE)). El nombre "Blinder Chat" y su logo no están incluidos en la licencia: ver [NOTICE.md](NOTICE.md).

---

## English

Source code of the **Blinder Chat** messaging app for Android and iPhone, including its end-to-end encryption module. We publish it so anyone can check how messages are encrypted.

- `src/` — the app (Ionic + Angular).
- `native/e2ee/` — end-to-end encryption in Rust, based on [vodozemac](https://github.com/matrix-org/vodozemac) (Olm). Used through JNI on Android and a C interface on iOS.
- Private keys never leave the device: Android Keystore (AES-GCM) on Android, Keychain (this device only) on iPhone. The server only stores and relays ciphertext.
- **Not end-to-end encrypted:** chats with the support team, and the metadata the service needs (username, optional profile photo, who talks to whom and when, push token). Each account has one active device.
- The Blinder Chat server is not part of this repository.
- Security issues: see [SECURITY.md](SECURITY.md). Please do not open public issues for them.
- License: **GNU AGPL-3.0**. The "Blinder Chat" name and logo are not licensed (see [NOTICE.md](NOTICE.md)).
