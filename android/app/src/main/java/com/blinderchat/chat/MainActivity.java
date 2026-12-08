package com.blinderchat.chat;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GalleryPlugin.class);
        registerPlugin(UpdatePlugin.class);
        registerPlugin(E2eeNativePlugin.class);
        registerPlugin(IconoAppPlugin.class);
        registerPlugin(NotificacionesPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
