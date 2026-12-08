package com.blinderchat.chat;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * "Entregado" (un ✓) con la app cerrada: cada notificación de un mensaje trae
 * una firma del servidor. En cuanto la notificación llega a este móvil (aunque
 * la app no esté abierta) se devuelve esa firma y quien envió el mensaje ve
 * el ✓. Si el móvil está apagado o sin internet no llega nada y no hay ✓.
 *
 * Recibe los mismos avisos de Firebase que la app; no muestra nada ni cambia
 * la notificación (eso lo sigue haciendo Firebase).
 */
public class AvisoEntregaReceiver extends BroadcastReceiver {

    private static final String URL_ENTREGA = "https://159.69.151.52/api/auth/entregado-push";

    @Override
    public void onReceive(Context context, Intent intent) {
        Bundle extras = intent != null ? intent.getExtras() : null;
        if (extras == null) {
            return;
        }
        final String chatId = extras.getString("chat_id");
        final String usuario = extras.getString("entrega_u");
        final String hasta = extras.getString("entrega_h");
        final String firma = extras.getString("entrega_f");
        if (chatId == null || usuario == null || hasta == null || firma == null) {
            return;
        }

        // Sin goAsync(): Android entrega la notificación a los receptores de uno
        // en uno y esperar aquí a la respuesta del servidor retrasaba a Firebase
        // (la notificación y la carga del mensaje llegaban segundos tarde).
        // El aviso va en su propio hilo; la app sigue viva mientras Firebase
        // procesa la misma notificación.
        new Thread(() -> {
            HttpURLConnection conexion = null;
            try {
                JSONObject cuerpo = new JSONObject();
                cuerpo.put("chat_id", chatId);
                cuerpo.put("entrega_u", usuario);
                cuerpo.put("entrega_h", hasta);
                cuerpo.put("entrega_f", firma);
                byte[] datos = cuerpo.toString().getBytes(StandardCharsets.UTF_8);

                conexion = (HttpURLConnection) new URL(URL_ENTREGA).openConnection();
                conexion.setRequestMethod("POST");
                conexion.setConnectTimeout(8000);
                conexion.setReadTimeout(8000);
                conexion.setDoOutput(true);
                conexion.setRequestProperty("Content-Type", "application/json");
                conexion.setRequestProperty("Accept", "application/json");
                try (OutputStream salida = conexion.getOutputStream()) {
                    salida.write(datos);
                }
                conexion.getResponseCode();
            } catch (Exception e) {
                // Sin ✓ por ahora: llegará al abrir la app.
            } finally {
                if (conexion != null) {
                    conexion.disconnect();
                }
            }
        }, "aviso-entrega").start();
    }
}
