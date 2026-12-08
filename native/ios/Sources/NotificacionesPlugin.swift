import Foundation
import UIKit
import UserNotifications
import Capacitor

/// Equivalente a NotificacionesPlugin.java de Android:
/// - estado(): si las notificaciones de la app están permitidas.
/// - abrirAjustes(): abre los ajustes de notificaciones de Blinder Chat
///   (iOS solo deja preguntar una vez; después hay que activarlas en Ajustes).
@objc(NotificacionesPlugin)
public class NotificacionesPlugin: CAPPlugin {

    @objc func estado(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { ajustes in
            var activadas = ajustes.authorizationStatus == .authorized
            if #available(iOS 12.0, *), ajustes.authorizationStatus == .provisional { activadas = true }
            if #available(iOS 14.0, *), ajustes.authorizationStatus == .ephemeral { activadas = true }
            call.resolve(["activadas": activadas])
        }
    }

    @objc func abrirAjustes(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            var direccion = UIApplication.openSettingsURLString
            if #available(iOS 16.0, *) {
                direccion = UIApplication.openNotificationSettingsURLString
            }
            guard let url = URL(string: direccion) else {
                call.reject("No se pudieron abrir los ajustes"); return
            }
            UIApplication.shared.open(url, options: [:]) { _ in call.resolve() }
        }
    }
}
