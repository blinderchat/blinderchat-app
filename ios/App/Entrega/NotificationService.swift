import UserNotifications

/*
 * "Entregado" (un ✓) con la app cerrada, igual que AvisoEntregaReceiver en Android.
 * iOS ejecuta esta extensión al llegar cada notificación con "mutable-content".
 * Si trae la firma de entrega del servidor, se devuelve para que quien envió el
 * mensaje vea el ✓. La notificación se muestra igual, sin cambios.
 * Con el móvil apagado o sin internet no llega nada y no hay ✓.
 */
class NotificationService: UNNotificationServiceExtension {

    private static let urlEntrega = URL(string: "https://159.69.151.52/api/auth/entregado-push")!

    private var entregar: ((UNNotificationContent) -> Void)?
    private var contenido: UNNotificationContent?

    override func didReceive(_ request: UNNotificationRequest,
                             withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        entregar = contentHandler
        contenido = request.content

        let datos = request.content.userInfo
        func texto(_ clave: String) -> String? {
            if let s = datos[clave] as? String, !s.isEmpty { return s }
            if let n = datos[clave] as? NSNumber { return n.stringValue }
            return nil
        }
        guard let chat = texto("chat_id"), let usuario = texto("entrega_u"),
              let hasta = texto("entrega_h"), let firma = texto("entrega_f"),
              let cuerpo = try? JSONSerialization.data(withJSONObject: [
                  "chat_id": chat, "entrega_u": usuario, "entrega_h": hasta, "entrega_f": firma,
              ]) else {
            terminar()
            return
        }

        var peticion = URLRequest(url: Self.urlEntrega, timeoutInterval: 8)
        peticion.httpMethod = "POST"
        peticion.setValue("application/json", forHTTPHeaderField: "Content-Type")
        peticion.setValue("application/json", forHTTPHeaderField: "Accept")
        peticion.httpBody = cuerpo
        URLSession.shared.dataTask(with: peticion) { [weak self] _, _, _ in
            // Si falla, el ✓ llegará al abrir la app.
            self?.terminar()
        }.resume()
    }

    // iOS va a cortar la extensión: se muestra la notificación tal cual.
    override func serviceExtensionTimeWillExpire() {
        terminar()
    }

    private func terminar() {
        guard let entregar = entregar, let contenido = contenido else { return }
        self.entregar = nil
        entregar(contenido)
    }
}
