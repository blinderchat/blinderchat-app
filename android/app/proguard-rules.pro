# Reglas de R8 (optimización y ofuscación) para Blinder Chat.
# Play pide ofuscar el código; aquí se protege lo que se busca por su nombre.

# Pilas de errores legibles con el archivo de desofuscación (mapping.txt).
-keepattributes SourceFile,LineNumberTable,*Annotation*,Signature,InnerClasses,EnclosingMethod,Exceptions
-renamesourcefileattribute SourceFile

# Nuestros plugins nativos: el cifrado en Rust llama a E2eeNativePlugin por su
# nombre exacto (JNI) y Capacitor busca los plugins por su nombre.
-keep class com.blinderchat.chat.** { *; }

# Capacitor: plugins registrados por nombre (capacitor.plugins.json) y métodos
# que se llaman desde JavaScript.
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.plugins.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod public *;
    @com.getcapacitor.annotation.PermissionCallback *;
    @com.getcapacitor.annotation.ActivityCallback *;
}

# Puente con la web.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Cordova (file, file-transfer, media): se cargan por nombre desde config.xml.
-keep class org.apache.cordova.** { *; }
-dontwarn org.apache.cordova.**

# Firebase Messaging: clase interna anotada que no existe en el paquete (aviso conocido).
-dontwarn com.google.firebase.messaging.TopicOperation$TopicOperations
