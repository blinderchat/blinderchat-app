package com.blinderchat.chat;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;

import androidx.core.content.FileProvider;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;

@CapacitorPlugin(name = "UpdatePlugin")
public class UpdatePlugin extends Plugin {

    @com.getcapacitor.PluginMethod
    public void abrirApk(PluginCall call) {

        String rutaArchivo = call.getString("rutaArchivo");

        if (rutaArchivo == null || rutaArchivo.isEmpty()) {
            call.reject("No se ha indicado la ruta del APK");
            return;
        }

        try {

            Context context = getContext();

            File apkFile = new File(rutaArchivo);

            if (!apkFile.exists()) {
                call.reject("No se encuentra el APK: " + rutaArchivo);
                return;
            }

            Uri apkUri = FileProvider.getUriForFile(
                context,
                context.getPackageName() + ".fileprovider",
                apkFile
            );

            Intent intent = new Intent(Intent.ACTION_VIEW);

            intent.setDataAndType(
                apkUri,
                "application/vnd.android.package-archive"
            );

            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

            context.startActivity(intent);

            call.resolve();

        } catch (Exception e) {

            call.reject(
                "No se ha podido abrir el APK: " + e.getMessage()
            );
        }
    }
}