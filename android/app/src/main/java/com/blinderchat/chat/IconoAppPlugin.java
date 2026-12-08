package com.blinderchat.chat;

import android.content.ComponentName;
import android.content.pm.PackageManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Icono camuflado: cada icono es un activity-alias del AndroidManifest que abre
 * MainActivity. Solo uno está activo a la vez; el resto, desactivados.
 */
@CapacitorPlugin(name = "IconoApp")
public class IconoAppPlugin extends Plugin {

    private static final String[] ICONOS = { "original", "calculadora", "navegador", "tiempo", "notas" };

    private ComponentName componente(String icono) {
        String clase = "com.blinderchat.chat.Icono" + Character.toUpperCase(icono.charAt(0)) + icono.substring(1);
        return new ComponentName(getContext().getPackageName(), clase);
    }

    private boolean activo(PackageManager pm, String icono) {
        int estado = pm.getComponentEnabledSetting(componente(icono));
        if (estado == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT) {
            // Por defecto solo está activado el original (según el manifiesto).
            return "original".equals(icono);
        }
        return estado == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
    }

    @PluginMethod
    public void actual(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        String actual = "original";
        for (String icono : ICONOS) {
            if (activo(pm, icono)) {
                actual = icono;
                break;
            }
        }
        JSObject ret = new JSObject();
        ret.put("icono", actual);
        call.resolve(ret);
    }

    @PluginMethod
    public void cambiar(PluginCall call) {
        String elegido = call.getString("icono", "original");
        boolean valido = false;
        for (String icono : ICONOS) {
            if (icono.equals(elegido)) {
                valido = true;
                break;
            }
        }
        if (!valido) {
            call.reject("Icono no válido");
            return;
        }

        PackageManager pm = getContext().getPackageManager();
        try {
            // Primero se activa el nuevo y después se desactivan los demás,
            // para que nunca se quede la app sin icono.
            pm.setComponentEnabledSetting(componente(elegido),
                    PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
            for (String icono : ICONOS) {
                if (!icono.equals(elegido)) {
                    pm.setComponentEnabledSetting(componente(icono),
                            PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
                }
            }
        } catch (Exception e) {
            call.reject("No se pudo cambiar el icono", e);
            return;
        }

        JSObject ret = new JSObject();
        ret.put("icono", elegido);
        call.resolve(ret);
    }
}
