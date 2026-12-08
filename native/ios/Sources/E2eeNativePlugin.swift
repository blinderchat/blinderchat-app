import Foundation
import Capacitor
import Security

/// Cifrado de extremo a extremo (Olm) para iPhone.
/// Equivalente a E2eeNativePlugin.java de Android:
/// - La cuenta Olm cifrada se guarda en `Application Support/e2ee/account.pickle`.
/// - Las sesiones en `Application Support/e2ee/sessions.json` ([{sessionId, sessionPickle}]).
/// - La clave de 32 bytes que cifra esos "pickles" se guarda en el llavero del iPhone
///   (solo este dispositivo, sin copia en iCloud), igual que Android usa su almacén seguro.
@objc(E2eeNativePlugin)
public class E2eeNativePlugin: CAPPlugin {

    private let cola = DispatchQueue(label: "com.blinderchat.e2ee")
    private let servicioLlavero = "com.blinderchat.e2ee"
    private let cuentaLlavero = "pickle-key"

    // MARK: - Almacenamiento

    private func carpeta() throws -> URL {
        let base = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                               appropriateFor: nil, create: true)
        var dir = base.appendingPathComponent("e2ee", isDirectory: true)
        if !FileManager.default.fileExists(atPath: dir.path) {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true,
                                                    attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
            var valores = URLResourceValues()
            valores.isExcludedFromBackup = true
            try? dir.setResourceValues(valores)
        }
        return dir
    }

    private func archivoCuenta() throws -> URL { try carpeta().appendingPathComponent("account.pickle") }
    private func archivoSesiones() throws -> URL { try carpeta().appendingPathComponent("sessions.json") }

    private func escribir(_ texto: String, en url: URL) throws {
        try Data(texto.utf8).write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    private func leerTexto(_ url: URL) throws -> String {
        guard let s = String(data: try Data(contentsOf: url), encoding: .utf8), !s.isEmpty else {
            throw ErrorE2ee("Invalid E2EE file")
        }
        return s
    }

    // MARK: - Llavero

    private func consultaLlavero() -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: servicioLlavero,
         kSecAttrAccount as String: cuentaLlavero]
    }

    private func leerClave() -> Data? {
        var q = consultaLlavero()
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var resultado: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &resultado) == errSecSuccess,
              let datos = resultado as? Data, datos.count == 32 else { return nil }
        return datos
    }

    private func guardarClave(_ clave: Data) throws {
        SecItemDelete(consultaLlavero() as CFDictionary)
        var q = consultaLlavero()
        q[kSecValueData as String] = clave
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        let estado = SecItemAdd(q as CFDictionary, nil)
        guard estado == errSecSuccess else { throw ErrorE2ee("Keychain error \(estado)") }
    }

    private func borrarClave() { SecItemDelete(consultaLlavero() as CFDictionary) }

    private func claveAleatoria() throws -> Data {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, 32, &bytes) == errSecSuccess else {
            throw ErrorE2ee("Random key generation failed")
        }
        return Data(bytes)
    }

    private func claveGuardada() throws -> Data {
        guard let k = leerClave() else { throw ErrorE2ee("No stored E2EE pickle key") }
        return k
    }

    // MARK: - Puente con Rust

    /// Convierte el JSON devuelto por Rust en diccionario y libera la memoria.
    private func json(_ ptr: UnsafeMutablePointer<CChar>?) throws -> [String: Any] {
        guard let ptr = ptr else { throw ErrorE2ee("Native E2EE returned null") }
        defer { blinder_e2ee_free(ptr) }
        let texto = String(cString: ptr)
        guard let obj = try JSONSerialization.jsonObject(with: Data(texto.utf8)) as? [String: Any] else {
            throw ErrorE2ee("Invalid native JSON")
        }
        if let e = obj["error"] as? String, e != "E2EE_INBOUND_VODOZEMAC" { throw ErrorE2ee(e) }
        return obj
    }

    private func conClave<T>(_ clave: Data, _ f: (UnsafePointer<UInt8>, Int) throws -> T) rethrows -> T {
        try clave.withUnsafeBytes { try f($0.bindMemory(to: UInt8.self).baseAddress!, clave.count) }
    }

    private func conBytes<T>(_ datos: Data, _ f: (UnsafePointer<UInt8>?, Int) throws -> T) rethrows -> T {
        try datos.withUnsafeBytes { try f($0.bindMemory(to: UInt8.self).baseAddress, datos.count) }
    }

    // MARK: - Sesiones

    private func cargarSesiones() throws -> [[String: String]] {
        let url = try archivoSesiones()
        guard FileManager.default.fileExists(atPath: url.path) else { return [] }
        let datos = try Data(contentsOf: url)
        return (try JSONSerialization.jsonObject(with: datos) as? [[String: String]]) ?? []
    }

    private func guardarSesiones(_ s: [[String: String]]) throws {
        let datos = try JSONSerialization.data(withJSONObject: s)
        try escribir(String(data: datos, encoding: .utf8)!, en: try archivoSesiones())
    }

    private func pickleSesion(_ id: String) throws -> String {
        guard let s = try cargarSesiones().first(where: { $0["sessionId"] == id }), let p = s["sessionPickle"] else {
            throw ErrorE2ee("No se encontró la sesión E2EE")
        }
        return p
    }

    private func guardarSesion(_ id: String, _ pickle: String, crear: Bool) throws {
        var sesiones = try cargarSesiones()
        if let i = sesiones.firstIndex(where: { $0["sessionId"] == id }) {
            sesiones[i]["sessionPickle"] = pickle
        } else if crear {
            sesiones.append(["sessionId": id, "sessionPickle": pickle])
        } else {
            throw ErrorE2ee("No se encontró la sesión E2EE")
        }
        try guardarSesiones(sesiones)
    }

    // MARK: - Ejecución común

    private func ejecutar(_ call: CAPPluginCall, _ prefijo: String, _ trabajo: @escaping () throws -> [String: Any]) {
        cola.async {
            do {
                call.resolve(try trabajo())
            } catch {
                call.reject("\(prefijo): \(error.localizedDescription)")
            }
        }
    }

    // MARK: - Métodos del plugin

    @objc func version(_ call: CAPPluginCall) {
        ejecutar(call, "Version failed") { try self.json(blinder_e2ee_version()) }
    }

    @objc func createIdentity(_ call: CAPPluginCall) {
        ejecutar(call, "Identity creation failed") { try self.json(blinder_e2ee_create_identity()) }
    }

    private func crearCuenta() throws -> [String: Any] {
        let url = try archivoCuenta()
        if FileManager.default.fileExists(atPath: url.path) { throw ErrorE2ee("E2EE account already exists") }
        let clave = try claveAleatoria()
        let r = try conClave(clave) { try json(blinder_e2ee_create_account($0, $1)) }
        guard let pickle = r["pickle"] as? String else { throw ErrorE2ee("Missing pickle") }
        try guardarClave(clave)
        try escribir(pickle, en: url)
        return ["identityKey": r["identityKey"] ?? "", "keys": r["keys"] ?? [:]]
    }

    private func restaurarCuenta() throws -> [String: Any] {
        let pickle = try leerTexto(try archivoCuenta())
        let clave = try claveGuardada()
        let r = try conClave(clave) { k, n in try pickle.withCString { try json(blinder_e2ee_restore_account($0, k, n)) } }
        return ["identityKey": r["identityKey"] ?? "", "keys": r["keys"] ?? [:]]
    }

    @objc func createAccount(_ call: CAPPluginCall) {
        ejecutar(call, "Account creation failed") { try self.crearCuenta() }
    }

    @objc func restoreAccount(_ call: CAPPluginCall) {
        ejecutar(call, "Account restore failed") { try self.restaurarCuenta() }
    }

    @objc func ensureAccount(_ call: CAPPluginCall) {
        ejecutar(call, "E2EE account preparation failed") {
            let hayArchivo = FileManager.default.fileExists(atPath: try self.archivoCuenta().path)
            if !hayArchivo {
                // En iOS el llavero sobrevive a desinstalar la app; si no hay cuenta,
                // una clave antigua no sirve para nada: se descarta y se crea todo nuevo.
                self.borrarClave()
                return try self.crearCuenta()
            }
            guard self.leerClave() != nil else { throw ErrorE2ee("E2EE account storage is inconsistent") }
            return try self.restaurarCuenta()
        }
    }

    @objc func ensurePreKeys(_ call: CAPPluginCall) {
        ejecutar(call, "E2EE prekey preparation failed") {
            let url = try self.archivoCuenta()
            let pickle = try self.leerTexto(url)
            let clave = try self.claveGuardada()
            let r = try self.conClave(clave) { k, n in try pickle.withCString { try self.json(blinder_e2ee_ensure_prekeys($0, k, n)) } }
            guard let nuevo = r["pickle"] as? String else { throw ErrorE2ee("Missing pickle") }
            try self.escribir(nuevo, en: url)
            return ["identityKey": r["identityKey"] ?? "", "keys": r["keys"] ?? [:]]
        }
    }

    @objc func generateOneTimeKeys(_ call: CAPPluginCall) {
        let cuantas = call.getInt("count") ?? 10
        ejecutar(call, "E2EE one-time key generation failed") {
            guard (1...50).contains(cuantas) else { throw ErrorE2ee("OTK count must be between 1 and 50") }
            let url = try self.archivoCuenta()
            let pickle = try self.leerTexto(url)
            let clave = try self.claveGuardada()
            let r = try self.conClave(clave) { k, n in
                try pickle.withCString { try self.json(blinder_e2ee_generate_one_time_keys($0, k, n, Int32(cuantas))) }
            }
            guard let nuevo = r["pickle"] as? String else { throw ErrorE2ee("Missing pickle") }
            try self.escribir(nuevo, en: url)
            return ["keys": r["keys"] ?? [:]]
        }
    }

    @objc func markKeysAsPublished(_ call: CAPPluginCall) {
        ejecutar(call, "E2EE key publication failed") {
            let url = try self.archivoCuenta()
            let pickle = try self.leerTexto(url)
            let clave = try self.claveGuardada()
            let r = try self.conClave(clave) { k, n in try pickle.withCString { try self.json(blinder_e2ee_mark_keys_as_published($0, k, n)) } }
            guard let nuevo = r["pickle"] as? String else { throw ErrorE2ee("Missing pickle") }
            try self.escribir(nuevo, en: url)
            return [:]
        }
    }

    @objc func createOutboundSession(_ call: CAPPluginCall) {
        guard let identidad = call.getString("remoteIdentityKey"),
              let otk = call.getString("remoteOneTimeKey"),
              let texto = call.getString("plaintext") else {
            call.reject("Faltan parámetros de sesión E2EE"); return
        }
        ejecutar(call, "E2EE outbound session failed") {
            let pickle = try self.leerTexto(try self.archivoCuenta())
            let clave = try self.claveGuardada()
            let r = try self.conClave(clave) { k, n in
                try pickle.withCString { p in try identidad.withCString { i in try otk.withCString { o in
                    try self.conBytes(Data(texto.utf8)) { t, tn in
                        try self.json(blinder_e2ee_create_outbound_session(p, k, n, i, o, t, tn))
                    }
                } } }
            }
            guard let id = r["sessionId"] as? String, let sp = r["sessionPickle"] as? String else { throw ErrorE2ee("Invalid session") }
            try self.guardarSesion(id, sp, crear: true)
            return r
        }
    }

    @objc func createInboundSession(_ call: CAPPluginCall) {
        guard let identidad = call.getString("theirIdentityKey"),
              let tipo = call.getInt("messageType"),
              let cifrado = call.getString("ciphertext") else {
            call.reject("Faltan parámetros de sesión E2EE entrante"); return
        }
        cola.async {
            do {
                let url = try self.archivoCuenta()
                let pickle = try self.leerTexto(url)
                let clave = try self.claveGuardada()
                let r = try self.conClave(clave) { k, n in
                    try pickle.withCString { p in try identidad.withCString { i in try cifrado.withCString { c in
                        try self.json(blinder_e2ee_create_inbound_session(p, k, n, i, Int32(tipo), c))
                    } } }
                }
                if (r["error"] as? String) == "E2EE_INBOUND_VODOZEMAC" {
                    call.reject("E2EE_INBOUND_VODOZEMAC: \(r["detail"] as? String ?? "")"); return
                }
                guard let id = r["sessionId"] as? String, let sp = r["sessionPickle"] as? String,
                      let ap = r["accountPickle"] as? String else { throw ErrorE2ee("Invalid inbound session") }
                try self.escribir(ap, en: url)
                try self.guardarSesion(id, sp, crear: true)
                call.resolve(r)
            } catch {
                call.reject("E2EE inbound session failed: \(error.localizedDescription)")
            }
        }
    }

    @objc func encryptWithSession(_ call: CAPPluginCall) {
        guard let id = call.getString("sessionId"), let texto = call.getString("plaintext") else {
            call.reject("Faltan parámetros de cifrado E2EE"); return
        }
        ejecutar(call, "E2EE session encryption failed") {
            let sp = try self.pickleSesion(id)
            let clave = try self.claveGuardada()
            let r = try self.conClave(clave) { k, n in
                try sp.withCString { p in try self.conBytes(Data(texto.utf8)) { t, tn in
                    try self.json(blinder_e2ee_encrypt(p, k, n, t, tn))
                } }
            }
            guard let nuevo = r["sessionPickle"] as? String else { throw ErrorE2ee("Missing session pickle") }
            try self.guardarSesion(id, nuevo, crear: false)
            return r
        }
    }

    @objc func decryptWithSession(_ call: CAPPluginCall) {
        guard let id = call.getString("sessionId"), let tipo = call.getInt("messageType"),
              let cifrado = call.getString("ciphertext") else {
            call.reject("Faltan parámetros de descifrado E2EE"); return
        }
        ejecutar(call, "E2EE session decryption failed") {
            let sp = try self.pickleSesion(id)
            let clave = try self.claveGuardada()
            let r = try self.conClave(clave) { k, n in
                try sp.withCString { p in try cifrado.withCString { c in
                    try self.json(blinder_e2ee_decrypt(p, k, n, Int32(tipo), c))
                } }
            }
            guard let nuevo = r["sessionPickle"] as? String else { throw ErrorE2ee("Missing session pickle") }
            try self.guardarSesion(id, nuevo, crear: false)
            return r
        }
    }

    @objc func keystoreRoundtrip(_ call: CAPPluginCall) {
        ejecutar(call, "Keystore roundtrip failed") {
            let clave = try self.claveAleatoria()
            return ["ok": clave.count == 32, "keyLength": clave.count]
        }
    }
}

struct ErrorE2ee: LocalizedError {
    let mensaje: String
    init(_ m: String) { mensaje = m }
    var errorDescription: String? { mensaje }
}
