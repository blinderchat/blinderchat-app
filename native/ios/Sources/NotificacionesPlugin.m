#import <Foundation/Foundation.h>
#import <Capacitor/Capacitor.h>

// Registro del plugin de notificaciones (mismo nombre y métodos que en Android).
CAP_PLUGIN(NotificacionesPlugin, "Notificaciones",
    CAP_PLUGIN_METHOD(estado, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(abrirAjustes, CAPPluginReturnPromise);
)
