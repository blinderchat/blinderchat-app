#import <Foundation/Foundation.h>
#import <Capacitor/Capacitor.h>

// Registro del plugin de galería (mismo nombre y métodos que en Android).
CAP_PLUGIN(GalleryPlugin, "Gallery",
    CAP_PLUGIN_METHOD(canal, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(guardarInicio, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(guardarTrozo, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(guardarFin, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(abrirGaleria, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(elegirVideo, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(borrarVideo, CAPPluginReturnPromise);
)
