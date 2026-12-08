package com.blinderchat.chat;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Notificaciones del sistema:
 *  - Crea el canal "Mensajes" con importancia alta (aviso emergente y sonido).
 *  - Dice si el usuario tiene las notificaciones de la app activadas.
 *  - Abre los ajustes de notificaciones de la app para que pueda activarlas.
 */
@CapacitorPlugin(name = "Notificaciones")
public class NotificacionesPlugin extends Plugin {

    public static final String CANAL_MENSAJES = "mensajes";

    @Override
    public void load() {
        crearCanal(getContext());
    }

    public static void crearCanal(Context contexto) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager gestor = contexto.getSystemService(NotificationManager.class);
        if (gestor == null || gestor.getNotificationChannel(CANAL_MENSAJES) != null) {
            return;
        }
        NotificationChannel canal = new NotificationChannel(
            CANAL_MENSAJES,
            contexto.getString(R.string.canal_mensajes),
            NotificationManager.IMPORTANCE_HIGH
        );
        canal.enableVibration(true);
        canal.setShowBadge(true);
        gestor.createNotificationChannel(canal);
    }

    @PluginMethod
    public void estado(PluginCall call) {
        boolean activadas = NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
        if (activadas && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager gestor = getContext().getSystemService(NotificationManager.class);
            NotificationChannel canal = gestor != null ? gestor.getNotificationChannel(CANAL_MENSAJES) : null;
            if (canal != null && canal.getImportance() == NotificationManager.IMPORTANCE_NONE) {
                activadas = false;
            }
        }
        JSObject respuesta = new JSObject();
        respuesta.put("activadas", activadas);
        call.resolve(respuesta);
    }

    @PluginMethod
    public void abrirAjustes(PluginCall call) {
        Context contexto = getContext();
        Intent intent;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, contexto.getPackageName());
        } else {
            intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + contexto.getPackageName()));
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            contexto.startActivity(intent);
        } catch (Exception e) {
            Intent detalles = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            detalles.setData(Uri.parse("package:" + contexto.getPackageName()));
            detalles.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            contexto.startActivity(detalles);
        }
        call.resolve();
    }
}
