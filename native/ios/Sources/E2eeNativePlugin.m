#import <Foundation/Foundation.h>
#import <Capacitor/Capacitor.h>

// Registro del plugin para Capacitor (mismo nombre y métodos que en Android).
CAP_PLUGIN(E2eeNativePlugin, "E2eeNative",
    CAP_PLUGIN_METHOD(version, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(createIdentity, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(createAccount, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(ensureAccount, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(restoreAccount, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(ensurePreKeys, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(generateOneTimeKeys, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(markKeysAsPublished, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(createOutboundSession, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(createInboundSession, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(encryptWithSession, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(decryptWithSession, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(keystoreRoundtrip, CAPPluginReturnPromise);
)
