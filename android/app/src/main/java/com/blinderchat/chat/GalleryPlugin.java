package com.blinderchat.chat;

import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.getcapacitor.PermissionState;

import android.content.ContentValues;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.UUID;
import java.util.HashSet;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.ArrayList;
import java.util.Collections;

import android.media.MediaMetadataRetriever;
import android.os.Handler;
import android.os.Looper;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.Effect;
import androidx.media3.effect.Presentation;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.DefaultEncoderFactory;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.Transformer;
import androidx.media3.transformer.VideoEncoderSettings;

@CapacitorPlugin(
        name = "Gallery",
        permissions = {
                @Permission(alias = "guardar", strings = { android.Manifest.permission.WRITE_EXTERNAL_STORAGE })
        }
)
public class GalleryPlugin extends Plugin {

    // Vídeos que se envían: 720p a ~2,5 Mb/s (rápidos de enviar y buenos en el móvil).
    private static final int LADO_CORTO_VIDEO = 720;
    private static final int BITRATE_VIDEO = 2_500_000;
    // Hasta aquí un vídeo de 720p o menos se envía sin convertir.
    private static final long BITRATE_VIDEO_MAX_SIN_CONVERTIR = 3_500_000L;

    private boolean canalBinario = false;

    /*
     * Canal binario "BlinderBin": la app pasa los bytes de la foto o el vídeo
     * tal cual (ArrayBuffer), sin convertirlos a texto. Mucho más rápido que el
     * puente normal de Capacitor. Cada mensaje = 36 bytes de id + datos.
     */
    @Override
    public void load() {
        try {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                    && WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)) {
                HashSet<String> origenes = new HashSet<>();
                origenes.add("http://localhost");
                origenes.add("https://localhost");
                WebViewCompat.addWebMessageListener(getBridge().getWebView(), "BlinderBin", origenes,
                        (vista, mensaje, origen, principal, respuesta) -> {
                            if (mensaje.getType() != WebMessageCompat.TYPE_ARRAY_BUFFER) {
                                return;
                            }
                            byte[] b = mensaje.getArrayBuffer();
                            String id = b.length >= 36 ? new String(b, 0, 36, java.nio.charset.StandardCharsets.US_ASCII) : "";
                            if (!id.matches("[0-9a-f-]{36}")) {
                                respuesta.postMessage("error");
                                return;
                            }
                            try (FileOutputStream out = new FileOutputStream(new File(getContext().getCacheDir(), "guardar-" + id), true)) {
                                out.write(b, 36, b.length - 36);
                                respuesta.postMessage("ok");
                            } catch (Exception e) {
                                respuesta.postMessage("error");
                            }
                        });
                canalBinario = true;
            }
        } catch (Exception e) {
            canalBinario = false;
        }
    }

    @PluginMethod
    public void canal(PluginCall call) {
        JSObject r = new JSObject();
        r.put("binario", canalBinario);
        call.resolve(r);
    }

    /*
     * GUARDAR EN LA GALERÍA (fotos y vídeos descifrados).
     * El archivo llega por trozos en base64 (un vídeo puede pesar 48 MB) a un
     * temporal privado de la app; al terminar se copia a la galería y se borra.
     */
    @PluginMethod
    public void guardarInicio(PluginCall call) {
        try {
            String id = UUID.randomUUID().toString();
            File tmp = new File(getContext().getCacheDir(), "guardar-" + id);
            new FileOutputStream(tmp).close();
            JSObject r = new JSObject();
            r.put("id", id);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("No se pudo preparar el archivo: " + e.getMessage());
        }
    }

    @PluginMethod
    public void guardarTrozo(PluginCall call) {
        String id = call.getString("id", "");
        String datos = call.getString("datos", "");
        if (!id.matches("[0-9a-f-]{36}")) {
            call.reject("Identificador no válido");
            return;
        }
        try (FileOutputStream out = new FileOutputStream(new File(getContext().getCacheDir(), "guardar-" + id), true)) {
            out.write(Base64.decode(datos, Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            call.reject("No se pudo escribir: " + e.getMessage());
        }
    }

    /*
     * VÍDEO PARA ENVIAR: Android elige (o graba) el vídeo y lo prepara aquí mismo,
     * sin pasar los bytes por la pantalla. Si pesa mucho (o pasa de 720p) se
     * convierte a 720p H.264 (~2,5 Mb/s) + AAC; si no, se copia tal cual.
     * Devuelve la ruta del archivo listo en la caché privada de la app.
     * Mientras convierte emite "progresoVideo" con el porcentaje.
     */
    @PluginMethod
    public void elegirVideo(PluginCall call) {
        Intent intent;
        if (call.getBoolean("grabar", false)) {
            intent = new Intent(MediaStore.ACTION_VIDEO_CAPTURE);
        } else {
            intent = new Intent(Intent.ACTION_PICK, MediaStore.Video.Media.EXTERNAL_CONTENT_URI);
            intent.setType("video/*");
        }
        try {
            startActivityForResult(call, intent, "videoElegido");
        } catch (Exception e) {
            call.reject("No se pudo abrir: " + e.getMessage());
        }
    }

    @ActivityCallback
    private void videoElegido(PluginCall call, androidx.activity.result.ActivityResult result) {
        if (result == null || result.getData() == null || result.getData().getData() == null) {
            call.reject("cancelado");
            return;
        }
        prepararVideo(call, result.getData().getData());
    }

    private void prepararVideo(PluginCall call, Uri entrada) {
        String tipo = getContext().getContentResolver().getType(entrada);
        final String mime = (tipo == null || !tipo.startsWith("video/")) ? "video/mp4" : tipo;

        int ancho = 0, alto = 0, giro = 0;
        long bitrate = 0;
        MediaMetadataRetriever datos = new MediaMetadataRetriever();
        try {
            datos.setDataSource(getContext(), entrada);
            ancho = Integer.parseInt(datos.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            alto = Integer.parseInt(datos.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
            String r = datos.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION);
            giro = r == null ? 0 : Integer.parseInt(r);
            String b = datos.extractMetadata(MediaMetadataRetriever.METADATA_KEY_BITRATE);
            bitrate = b == null ? 0 : Long.parseLong(b);
        } catch (Exception e) {
            // Sin datos: se intenta convertir igualmente.
        } finally {
            try { datos.release(); } catch (Exception ignorado) { }
        }

        String id = UUID.randomUUID().toString();

        // Ya es ligero (720p o menos y poco peso por segundo): se copia tal cual.
        // Si no, se convierte a 720p (~2,5 Mb/s) como hacen otras apps de mensajería:
        // un vídeo del móvil (1080p a ~17 Mb/s) pasa a pesar unas 6 veces menos
        // y se envía mucho antes.
        if (ancho > 0 && alto > 0 && Math.min(ancho, alto) <= LADO_CORTO_VIDEO
                && bitrate > 0 && bitrate <= BITRATE_VIDEO_MAX_SIN_CONVERTIR) {
            String ext = mime.contains("quicktime") ? ".mov" : mime.contains("webm") ? ".webm" : mime.contains("3gp") ? ".3gp" : ".mp4";
            File copia = new File(getContext().getCacheDir(), "video-" + id + ext);
            try (InputStream in = getContext().getContentResolver().openInputStream(entrada);
                 FileOutputStream out = new FileOutputStream(copia)) {
                copiar(in, out);
            } catch (Exception e) {
                copia.delete();
                call.reject("No se pudo leer el vídeo: " + e.getMessage());
                return;
            }
            resolverVideo(call, copia, mime, false);
            return;
        }

        // Tamaño tal como se ve (un vídeo vertical suele venir girado 90°).
        boolean girado = giro == 90 || giro == 270;
        final int verAncho = girado ? alto : ancho;
        final int verAlto = girado ? ancho : alto;
        final File salida = new File(getContext().getCacheDir(), "video-" + id + ".mp4");

        call.setKeepAlive(true);
        final Handler principal = new Handler(Looper.getMainLooper());
        principal.post(() -> {
            try {
                final boolean[] terminado = { false };
                final Transformer transformer = new Transformer.Builder(getContext())
                        .setVideoMimeType(MimeTypes.VIDEO_H264)
                        .setAudioMimeType(MimeTypes.AUDIO_AAC)
                        .setEncoderFactory(new DefaultEncoderFactory.Builder(getContext())
                                .setRequestedVideoEncoderSettings(new VideoEncoderSettings.Builder()
                                        .setBitrate(BITRATE_VIDEO)
                                        .build())
                                .setEnableFallback(true)
                                .build())
                        .addListener(new Transformer.Listener() {
                            @Override
                            public void onCompleted(Composition composition, ExportResult resultado) {
                                terminado[0] = true;
                                resolverVideo(call, salida, "video/mp4", true);
                                call.setKeepAlive(false);
                            }

                            @Override
                            public void onError(Composition composition, ExportResult resultado, ExportException error) {
                                terminado[0] = true;
                                salida.delete();
                                call.reject("No se pudo convertir el vídeo: " + error.getMessage());
                                call.setKeepAlive(false);
                            }
                        })
                        .build();

                // Lado corto a 720 (o el suyo, si ya es menor).
                ArrayList<Effect> efectos = new ArrayList<>();
                int corto = Math.min(verAncho, verAlto) > 0 ? Math.min(LADO_CORTO_VIDEO, Math.min(verAncho, verAlto)) : LADO_CORTO_VIDEO;
                corto = corto / 2 * 2;
                if (verAncho > 0 && verAlto > verAncho) {
                    int nuevoAlto = Math.round(verAlto * (float) corto / verAncho / 2f) * 2;
                    efectos.add(Presentation.createForWidthAndHeight(corto, nuevoAlto, Presentation.LAYOUT_SCALE_TO_FIT));
                } else {
                    efectos.add(Presentation.createForHeight(corto));
                }
                EditedMediaItem item = new EditedMediaItem.Builder(MediaItem.fromUri(entrada))
                        .setEffects(new Effects(Collections.emptyList(), efectos))
                        .build();
                transformer.start(item, salida.getAbsolutePath());

                // Porcentaje para la pantalla, cada medio segundo.
                final androidx.media3.transformer.ProgressHolder progreso = new androidx.media3.transformer.ProgressHolder();
                principal.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        if (terminado[0]) {
                            return;
                        }
                        if (transformer.getProgress(progreso) == Transformer.PROGRESS_STATE_AVAILABLE) {
                            JSObject p = new JSObject();
                            p.put("p", progreso.progress);
                            notifyListeners("progresoVideo", p);
                        }
                        principal.postDelayed(this, 500);
                    }
                }, 500);
            } catch (Exception e) {
                salida.delete();
                call.reject("No se pudo convertir el vídeo: " + e.getMessage());
                call.setKeepAlive(false);
            }
        });
    }

    private void resolverVideo(PluginCall call, File archivo, String mime, boolean comprimido) {
        JSObject r = new JSObject();
        r.put("ruta", archivo.getAbsolutePath());
        r.put("mime", mime);
        r.put("tamano", archivo.length());
        r.put("comprimido", comprimido);
        call.resolve(r);
    }

    // Borra el archivo preparado una vez enviado.
    @PluginMethod
    public void borrarVideo(PluginCall call) {
        File f = new File(call.getString("ruta", ""));
        if (f.getName().startsWith("video-") && getContext().getCacheDir().equals(f.getParentFile())) {
            f.delete();
        }
        call.resolve();
    }

    @PluginMethod
    public void guardarFin(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("guardar") != PermissionState.GRANTED) {
            requestPermissionForAlias("guardar", call, "permisoGuardar");
            return;
        }
        terminarGuardado(call);
    }

    @PermissionCallback
    private void permisoGuardar(PluginCall call) {
        if (getPermissionState("guardar") == PermissionState.GRANTED) {
            terminarGuardado(call);
        } else {
            borrarTemporal(call.getString("id", ""));
            call.reject("Sin permiso para guardar en la galería");
        }
    }

    private void borrarTemporal(String id) {
        if (id.matches("[0-9a-f-]{36}")) {
            new File(getContext().getCacheDir(), "guardar-" + id).delete();
        }
    }

    private void terminarGuardado(PluginCall call) {
        String id = call.getString("id", "");
        String mime = call.getString("mime", "image/jpeg");
        String nombre = call.getString("nombre", "BlinderChat");
        if (!id.matches("[0-9a-f-]{36}")) {
            call.reject("Identificador no válido");
            return;
        }
        File tmp = new File(getContext().getCacheDir(), "guardar-" + id);
        boolean esVideo = mime.startsWith("video/");
        String ext = esVideo ? (mime.contains("quicktime") ? ".mov" : mime.contains("webm") ? ".webm" : ".mp4")
                : (mime.contains("png") ? ".png" : mime.contains("webp") ? ".webp" : ".jpg");
        String archivo = nombre.replaceAll("[^A-Za-z0-9_-]", "_") + ext;

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, archivo);
                v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH,
                        (esVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES) + "/Blinder Chat");
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri coleccion = esVideo
                        ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                        : MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                Uri destino = getContext().getContentResolver().insert(coleccion, v);
                if (destino == null) {
                    throw new Exception("La galería no aceptó el archivo");
                }
                try (OutputStream out = getContext().getContentResolver().openOutputStream(destino);
                     FileInputStream in = new FileInputStream(tmp)) {
                    copiar(in, out);
                }
                v.clear();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                getContext().getContentResolver().update(destino, v, null, null);
            } else {
                File carpeta = new File(Environment.getExternalStoragePublicDirectory(
                        esVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES), "Blinder Chat");
                carpeta.mkdirs();
                File destino = new File(carpeta, archivo);
                try (FileOutputStream out = new FileOutputStream(destino); FileInputStream in = new FileInputStream(tmp)) {
                    copiar(in, out);
                }
                android.media.MediaScannerConnection.scanFile(getContext(), new String[] { destino.getAbsolutePath() }, new String[] { mime }, null);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("No se pudo guardar: " + e.getMessage());
        } finally {
            tmp.delete();
        }
    }

    private static void copiar(InputStream in, OutputStream out) throws java.io.IOException {
        byte[] b = new byte[64 * 1024];
        int n;
        while ((n = in.read(b)) > 0) {
            out.write(b, 0, n);
        }
    }

    @PluginMethod
    public void abrirGaleria(PluginCall call) {

        android.util.Log.d(
                "GalleryPlugin",
                "ABRIR GALERIA RECIBIDO"
        );

        Intent intent = new Intent(Intent.ACTION_PICK);
        intent.setType("image/*");

        startActivityForResult(
                call,
                intent,
                "galeriaSeleccionada"
        );
    }

    @ActivityCallback
    private void galeriaSeleccionada(
            PluginCall call,
            androidx.activity.result.ActivityResult result
    ) {

        android.util.Log.d(
                "GalleryPlugin",
                "RESULTADO GALERIA RECIBIDO"
        );

        if (
                result == null
                || result.getData() == null
                || result.getData().getData() == null
        ) {
            call.reject("No se seleccionó ninguna imagen");
            return;
        }

        try {

            Uri imageUri = result.getData().getData();

            InputStream inputStream =
                    getContext()
                            .getContentResolver()
                            .openInputStream(imageUri);

            if (inputStream == null) {
                call.reject("No se pudo abrir la imagen");
                return;
            }

            Bitmap original =
                    BitmapFactory.decodeStream(inputStream);

            inputStream.close();

            if (original == null) {
                call.reject("No se pudo decodificar la imagen");
                return;
            }

            int maxWidth = 1280;

            int newWidth = Math.min(
                    original.getWidth(),
                    maxWidth
            );

            int newHeight =
                    (int) (
                            original.getHeight()
                            * ((double) newWidth / original.getWidth())
                    );

            Bitmap resized =
                    Bitmap.createScaledBitmap(
                            original,
                            newWidth,
                            newHeight,
                            true
                    );

            ByteArrayOutputStream outputStream =
                    new ByteArrayOutputStream();

            resized.compress(
                    Bitmap.CompressFormat.JPEG,
                    70,
                    outputStream
            );

            byte[] imageBytes =
                    outputStream.toByteArray();

            resized.recycle();
            original.recycle();

            String base64 =
                    Base64.encodeToString(
                            imageBytes,
                            Base64.NO_WRAP
                    );

            String mimeType = "image/jpeg";

            android.util.Log.d(
                    "GalleryPlugin",
                    "TAMAÑO IMAGEN COMPRIMIDA: "
                            + imageBytes.length
                            + " bytes"
            );

            android.util.Log.d(
                    "GalleryPlugin",
                    "TAMAÑO BASE64: "
                            + base64.length()
            );

            JSObject response = new JSObject();

            response.put(
                    "base64String",
                    base64
            );

            response.put(
                    "mimeType",
                    mimeType
            );

            android.util.Log.d(
                    "GalleryPlugin",
                    "IMAGEN SELECCIONADA Y DEVUELTA A ANGULAR"
            );

            call.resolve(response);

        } catch (Exception e) {

            android.util.Log.e(
                    "GalleryPlugin",
                    "ERROR AL LEER IMAGEN",
                    e
            );

            call.reject(
                    "Error al leer la imagen: "
                    + e.getMessage()
            );
        }
    }
}