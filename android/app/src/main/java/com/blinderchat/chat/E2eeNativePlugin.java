package com.blinderchat.chat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
@CapacitorPlugin(name = "E2eeNative")
public class E2eeNativePlugin extends Plugin {

    private static final String E2EE_DIR = "e2ee";
    private static final String PICKLE_FILE = "account.pickle";
    private static final String WRAPPED_KEY_FILE = "pickle.key";
    private static final String SESSIONS_FILE = "sessions.json";
    static {
        System.loadLibrary("blinderchat_e2ee_native");
    }

    private native String nativeVersion();
    private native String nativeCreateIdentity();
    private native String nativeCreateAccount(byte[] key);
    private native String nativeRestoreAccount(String encryptedPickle, byte[] key);
    private native String nativeEnsurePreKeys(String encryptedPickle, byte[] key);
    private native String nativeGenerateOneTimeKeys(String encryptedPickle, byte[] key, int count);
  private native String nativeMarkKeysAsPublished(String encryptedPickle, byte[] key);
    private native String nativeCreateOutboundSession(String encryptedPickle, byte[] key, String remoteIdentityKey, String remoteOneTimeKey, byte[] plaintext);
    private native String nativeCreateInboundSession(String encryptedAccountPickle, byte[] key, String theirIdentityKey, int messageType, String ciphertext);
    private native String nativeEncryptWithSession(String encryptedSessionPickle, byte[] key, byte[] plaintext);
    private native String nativeDecryptWithSession(String encryptedSessionPickle, byte[] key, int messageType, String ciphertext);

    private String decryptWithSessionNative(
        String encryptedSessionPickle,
        int messageType,
        String ciphertext
) throws Exception {
    File dir = getE2eeDirectory();
    File wrappedKeyFile = new File(dir, WRAPPED_KEY_FILE);

    if (!wrappedKeyFile.exists()) {
        throw new IllegalStateException("No stored E2EE pickle key");
    }

    byte[] wrappedKey = readFile(wrappedKeyFile);
    try {
        byte[] pickleKey = E2eeKeyStore.unwrap(wrappedKey);
        try {
            return nativeDecryptWithSession(
                    encryptedSessionPickle,
                    pickleKey,
                    messageType,
                    ciphertext
            );
        } finally {
            Arrays.fill(pickleKey, (byte) 0);
        }
    } finally {
        Arrays.fill(wrappedKey, (byte) 0);
    }
}
private String encryptWithSessionNative(String encryptedSessionPickle, byte[] plaintext) throws Exception {
        File dir = getE2eeDirectory();
        File wrappedKeyFile = new File(dir, WRAPPED_KEY_FILE);

        if (!wrappedKeyFile.exists()) {
            throw new IllegalStateException("No stored E2EE pickle key");
        }

        byte[] wrappedKey = readFile(wrappedKeyFile);
        try {
            byte[] pickleKey = E2eeKeyStore.unwrap(wrappedKey);
            try {
                android.util.Log.d("E2EE_NATIVE", "BEFORE nativeEncryptWithSession"); String result = nativeEncryptWithSession(encryptedSessionPickle, pickleKey, plaintext); android.util.Log.d("E2EE_NATIVE", "AFTER nativeEncryptWithSession"); android.util.Log.d("E2EE_NATIVE", "RESULT LENGTH: " + (result == null ? "NULL" : result.length()));  return result;
            } finally {
                Arrays.fill(pickleKey, (byte) 0);
            }
        } finally {
            Arrays.fill(wrappedKey, (byte) 0);
        }
    }
    private JSONArray loadSessions() throws Exception {
        File sessionsFile = new File(getE2eeDirectory(), SESSIONS_FILE);
        if (!sessionsFile.exists()) {
            return new JSONArray();
        }
        return new JSONArray(new String(readFile(sessionsFile), StandardCharsets.UTF_8));
    }

    private String getSessionPickle(String sessionId) throws Exception {
        android.util.Log.d("E2EE_NATIVE", "BEFORE loadSessions"); JSONArray sessions = loadSessions(); android.util.Log.d("E2EE_NATIVE", "AFTER loadSessions");
        for (int i = 0; i < sessions.length(); i++) {
            JSONObject session = sessions.getJSONObject(i);
            if (sessionId.equals(session.getString("sessionId"))) {
                return session.getString("sessionPickle");
            }
        }
        throw new IllegalStateException("No se encontrÃƒÂ³ la sesiÃƒÂ³n E2EE");
    }

    private void upsertSession(JSONArray sessions, JSONObject replacement) throws Exception {
        String sessionId = replacement.getString("sessionId");
        JSONArray updated = new JSONArray();
        boolean inserted = false;

        for (int i = 0; i < sessions.length(); i++) {
            JSONObject current = sessions.getJSONObject(i);
            if (sessionId.equals(current.optString("sessionId"))) {
                if (!inserted) {
                    updated.put(replacement);
                    inserted = true;
                }
            } else {
                updated.put(current);
            }
        }

        if (!inserted) {
            updated.put(replacement);
        }

        for (int i = sessions.length() - 1; i >= 0; i--) {
            sessions.remove(i);
        }
        for (int i = 0; i < updated.length(); i++) {
            sessions.put(updated.getJSONObject(i));
        }
    }
    private void saveSessions(JSONArray sessions) throws Exception {
        File sessionsFile = new File(getE2eeDirectory(), SESSIONS_FILE);
        writeFile(sessionsFile, sessions.toString().getBytes(StandardCharsets.UTF_8));
    }

    private File getE2eeDirectory() {
        File dir = new File(getContext().getFilesDir(), E2EE_DIR);
        if (!dir.exists() && !dir.mkdirs()) {
            throw new IllegalStateException("Cannot create E2EE storage");
        }
        return dir;
    }

    private String createOutboundSessionNative(String remoteIdentityKey, String remoteOneTimeKey, byte[] plaintext) throws Exception {
        File dir = getE2eeDirectory();
        File pickleFile = new File(dir, PICKLE_FILE);
        File wrappedKeyFile = new File(dir, WRAPPED_KEY_FILE);

        if (!pickleFile.exists() || !wrappedKeyFile.exists()) {
            throw new IllegalStateException("No stored E2EE account");
        }

        byte[] pickleData = readFile(pickleFile);
        byte[] wrappedKey = readFile(wrappedKeyFile);

        try {
            String encryptedPickle = new String(pickleData, StandardCharsets.UTF_8);
            byte[] pickleKey = E2eeKeyStore.unwrap(wrappedKey);

            try {
                return nativeCreateOutboundSession(encryptedPickle, pickleKey, remoteIdentityKey, remoteOneTimeKey, plaintext);
            } finally {
                Arrays.fill(pickleKey, (byte) 0);
            }
        } finally {
            Arrays.fill(pickleData, (byte) 0);
            Arrays.fill(wrappedKey, (byte) 0);
        }
    }

    private static void writeFile(File file, byte[] data) throws Exception {
        File temp = new File(file.getParentFile(), file.getName() + ".tmp");
        try (FileOutputStream out = new FileOutputStream(temp)) {
            out.write(data);
            out.flush();
            out.getFD().sync();
        }
        if (!temp.renameTo(file)) {
            throw new Exception("No se pudo reemplazar atomicamente " + file.getName());
        }
    }
    private static byte[] readFile(File file) throws Exception {
        long length = file.length();

        if (length <= 0 || length > Integer.MAX_VALUE) {
            throw new IllegalStateException("Invalid E2EE file size");
        }

        byte[] data = new byte[(int) length];

        try (FileInputStream in = new FileInputStream(file)) {
            int offset = 0;

            while (offset < data.length) {
                int read = in.read(data, offset, data.length - offset);

                if (read < 0) {
                    throw new java.io.IOException("Unexpected end of file");
                }

                offset += read;
            }
        }

        return data;
    }

        @PluginMethod
    public void decryptWithSession(PluginCall call) {
        try {
            String sessionId = call.getString("sessionId");
            Integer messageType = call.getInt("messageType");
            String ciphertext = call.getString("ciphertext");

            if (sessionId == null || messageType == null || ciphertext == null) {
                call.reject("Faltan parÃƒÂ¡metros de descifrado E2EE");
                return;
            }

            String encryptedSessionPickle = getSessionPickle(sessionId);
            String resultJson = decryptWithSessionNative(
                    encryptedSessionPickle,
                    messageType,
                    ciphertext
            );

            android.util.Log.d("E2EE_NATIVE", "BEFORE JSONObject"); JSONObject json = new JSONObject(resultJson); android.util.Log.d("E2EE_NATIVE", "AFTER JSONObject");
            android.util.Log.d("E2EE_NATIVE", "BEFORE loadSessions"); JSONArray sessions = loadSessions(); android.util.Log.d("E2EE_NATIVE", "AFTER loadSessions");
            boolean updated = false;

            for (int i = 0; i < sessions.length(); i++) {
                JSONObject session = sessions.getJSONObject(i);
                if (sessionId.equals(session.getString("sessionId"))) {
                    session.put("sessionPickle", json.getString("sessionPickle"));
                    updated = true;
                    break;
                }
            }

            if (!updated) {
                throw new IllegalStateException("No se encontrÃƒÂ³ la sesiÃƒÂ³n E2EE");
            }

            android.util.Log.d("E2EE_NATIVE", "BEFORE saveSessions"); saveSessions(sessions); android.util.Log.d("E2EE_NATIVE", "AFTER saveSessions");
            android.util.Log.d("E2EE_NATIVE", "BEFORE call.resolve"); call.resolve(JSObject.fromJSONObject(json)); android.util.Log.d("E2EE_NATIVE", "AFTER call.resolve");
        } catch (Exception e) {
            call.reject("E2EE session decryption failed", e);
        }
    }
@PluginMethod
    public void createOutboundSession(PluginCall call) {
        try {
            String remoteIdentityKey = call.getString("remoteIdentityKey");
            String remoteOneTimeKey = call.getString("remoteOneTimeKey");
            String plaintext = call.getString("plaintext");

            if (remoteIdentityKey == null || remoteOneTimeKey == null || plaintext == null) {
                call.reject("Faltan parÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¡metros de sesiÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â³n E2EE");
                return;
            }

            String resultJson = createOutboundSessionNative(
                    remoteIdentityKey,
                    remoteOneTimeKey,
                    plaintext.getBytes(StandardCharsets.UTF_8)
            );

            android.util.Log.d("E2EE_NATIVE", "BEFORE JSONObject"); JSONObject json = new JSONObject(resultJson); android.util.Log.d("E2EE_NATIVE", "AFTER JSONObject");
            android.util.Log.d("E2EE_NATIVE", "BEFORE loadSessions"); JSONArray sessions = loadSessions(); android.util.Log.d("E2EE_NATIVE", "AFTER loadSessions");
            JSONObject session = new JSONObject();
            session.put("sessionId", json.getString("sessionId"));
            session.put("sessionPickle", json.getString("sessionPickle"));
            upsertSession(sessions, session);
            android.util.Log.d("E2EE_NATIVE", "BEFORE saveSessions"); saveSessions(sessions); android.util.Log.d("E2EE_NATIVE", "AFTER saveSessions");

            JSObject result = JSObject.fromJSONObject(json);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("E2EE outbound session failed", e);
        }
    }
    @PluginMethod
    public void createInboundSession(PluginCall call) {
        try {
            String theirIdentityKey = call.getString("theirIdentityKey");
            Integer messageType = call.getInt("messageType");
            String ciphertext = call.getString("ciphertext");

            if (theirIdentityKey == null || messageType == null || ciphertext == null) {
                call.reject("Faltan parÃ¡metros de sesiÃ³n E2EE entrante");
                return;
            }

            File dir = getE2eeDirectory();
            File pickleFile = new File(dir, PICKLE_FILE);
            File wrappedKeyFile = new File(dir, WRAPPED_KEY_FILE);

            if (!pickleFile.exists() || !wrappedKeyFile.exists()) {
                call.reject("No stored E2EE account");
                return;
            }

            byte[] pickleData = readFile(pickleFile);
            byte[] wrappedKey = readFile(wrappedKeyFile);

            try {
                String encryptedAccountPickle = new String(pickleData, StandardCharsets.UTF_8);
                byte[] pickleKey = E2eeKeyStore.unwrap(wrappedKey);

                try {
                    String resultJson = nativeCreateInboundSession(
                            encryptedAccountPickle,
                            pickleKey,
                            theirIdentityKey,
                            messageType,
                            ciphertext
                    );

                    android.util.Log.d("E2EE_NATIVE", "BEFORE JSONObject"); JSONObject json = new JSONObject(resultJson); android.util.Log.d("E2EE_NATIVE", "AFTER JSONObject"); if ("E2EE_INBOUND_VODOZEMAC".equals(json.optString("error"))) { call.reject("E2EE_INBOUND_VODOZEMAC: " + json.optString("detail")); return; }

                    writeFile(
                            pickleFile,
                            json.getString("accountPickle").getBytes(StandardCharsets.UTF_8)
                    );

                    android.util.Log.d("E2EE_NATIVE", "BEFORE loadSessions"); JSONArray sessions = loadSessions(); android.util.Log.d("E2EE_NATIVE", "AFTER loadSessions");
                    JSONObject session = new JSONObject();
                    session.put("sessionId", json.getString("sessionId"));
                    session.put("sessionPickle", json.getString("sessionPickle"));
                    upsertSession(sessions, session);
                    android.util.Log.d("E2EE_NATIVE", "BEFORE saveSessions"); saveSessions(sessions); android.util.Log.d("E2EE_NATIVE", "AFTER saveSessions");

                    android.util.Log.d("E2EE_NATIVE", "BEFORE call.resolve"); call.resolve(JSObject.fromJSONObject(json)); android.util.Log.d("E2EE_NATIVE", "AFTER call.resolve");
                } finally {
                    Arrays.fill(pickleKey, (byte) 0);
                }
            } finally {
                Arrays.fill(pickleData, (byte) 0);
                Arrays.fill(wrappedKey, (byte) 0);
            }
        } catch (Exception e) {
            call.reject("E2EE inbound session failed", e);
        }
    }
    @PluginMethod
    public void encryptWithSession(PluginCall call) {
        try {
            String sessionId = call.getString("sessionId");
            String plaintext = call.getString("plaintext");

            if (sessionId == null || plaintext == null) {
                call.reject("Faltan parÃƒÂ¡metros de cifrado E2EE");
                return;
            }

            String encryptedSessionPickle = getSessionPickle(sessionId);
            String resultJson = encryptWithSessionNative(
                    encryptedSessionPickle,
                    plaintext.getBytes(StandardCharsets.UTF_8)
            );

            android.util.Log.d("E2EE_NATIVE", "BEFORE JSONObject"); JSONObject json = new JSONObject(resultJson); android.util.Log.d("E2EE_NATIVE", "AFTER JSONObject");
            android.util.Log.d("E2EE_NATIVE", "BEFORE loadSessions"); JSONArray sessions = loadSessions(); android.util.Log.d("E2EE_NATIVE", "AFTER loadSessions");
            boolean updated = false;
            for (int i = 0; i < sessions.length(); i++) {
                JSONObject session = sessions.getJSONObject(i);
                if (sessionId.equals(session.getString("sessionId"))) {
                    session.put("sessionPickle", json.getString("sessionPickle"));
                    updated = true;
                    break;
                }
            }
            if (!updated) {
                throw new IllegalStateException("No se encontrÃƒÂ³ la sesiÃƒÂ³n E2EE");
            }
            android.util.Log.d("E2EE_NATIVE", "BEFORE saveSessions"); saveSessions(sessions); android.util.Log.d("E2EE_NATIVE", "AFTER saveSessions");

            android.util.Log.d("E2EE_NATIVE", "BEFORE call.resolve"); call.resolve(JSObject.fromJSONObject(json)); android.util.Log.d("E2EE_NATIVE", "AFTER call.resolve");
        } catch (Exception e) {
            call.reject("E2EE session encryption failed", e);
        }
    }

    @PluginMethod
    public void createIdentity(PluginCall call) {
        try {
            JSObject result = new JSObject();
            result.put("identityKey", nativeCreateIdentity());
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Identity creation failed", e);
        }
    }

    @PluginMethod
    public void createAccount(PluginCall call) {
        try {
            File dir = getE2eeDirectory();
            File pickleFile = new File(dir, PICKLE_FILE);
            File wrappedKeyFile = new File(dir, WRAPPED_KEY_FILE);

            if (pickleFile.exists() || wrappedKeyFile.exists()) {
                call.reject("E2EE account already exists");
                return;
            }

            byte[] pickleKey = E2eeKeyStore.generatePickleKey();

            try {
                String accountJson = nativeCreateAccount(pickleKey);
                JSONObject account = new JSONObject(accountJson);

                String identityKey = account.getString("identityKey");
                JSONObject keys = account.getJSONObject("keys");
                String encryptedPickle = account.getString("pickle");

                byte[] wrappedKey = E2eeKeyStore.wrap(pickleKey);

                writeFile(
                        pickleFile,
                        encryptedPickle.getBytes(StandardCharsets.UTF_8)
                );

                writeFile(wrappedKeyFile, wrappedKey);

                Arrays.fill(wrappedKey, (byte) 0);

                JSObject result = new JSObject();
                result.put("identityKey", identityKey);
                result.put("keys", keys);
                call.resolve(result);
            } finally {
                Arrays.fill(pickleKey, (byte) 0);
            }
        } catch (Exception e) {
            call.reject("Account creation failed", e);
        }
    }

    @PluginMethod
    public void ensureAccount(PluginCall call) {
        try {
            File dir = getE2eeDirectory();
            File pickleFile = new File(dir, PICKLE_FILE);
            File wrappedKeyFile = new File(dir, WRAPPED_KEY_FILE);

            if (pickleFile.exists() != wrappedKeyFile.exists()) {
                call.reject("E2EE account storage is inconsistent");
                return;
            }

            if (!pickleFile.exists()) {
                createAccount(call);
                return;
            }

            restoreAccount(call);
        } catch (Exception e) {
            call.reject("E2EE account preparation failed", e);
        }
    }
    @PluginMethod
    public void restoreAccount(PluginCall call) {
        try {
            File dir = getE2eeDirectory();
            File pickleFile = new File(dir, PICKLE_FILE);
            File wrappedKeyFile = new File(dir, WRAPPED_KEY_FILE);

            if (!pickleFile.exists() || !wrappedKeyFile.exists()) {
                call.reject("No stored E2EE account");
                return;
            }

            byte[] pickleData = readFile(pickleFile);
            byte[] wrappedKey = readFile(wrappedKeyFile);

            try {
                String encryptedPickle =
                        new String(pickleData, StandardCharsets.UTF_8);

                byte[] pickleKey = E2eeKeyStore.unwrap(wrappedKey);

                try {
                    String accountJson =
                            nativeRestoreAccount(encryptedPickle, pickleKey);

                    JSONObject account = new JSONObject(accountJson);
                    String identityKey = account.getString("identityKey");
                    JSONObject keys = account.getJSONObject("keys");

                    JSObject result = new JSObject();
                    result.put("identityKey", identityKey);
                    result.put("keys", keys);
                    call.resolve(result);
                } finally {
                    Arrays.fill(pickleKey, (byte) 0);
                }
            } finally {
                Arrays.fill(pickleData, (byte) 0);
                Arrays.fill(wrappedKey, (byte) 0);
            }
        } catch (Exception e) {
            call.reject("Account restore failed", e);
        }
    }

    @PluginMethod
    public void generateOneTimeKeys(PluginCall call) {
        try {
            File dir = getE2eeDirectory();
            File pickleFile = new File(dir, PICKLE_FILE);
            File wrappedKeyFile = new File(dir, WRAPPED_KEY_FILE);

            if (!pickleFile.exists() || !wrappedKeyFile.exists()) {
                call.reject("No stored E2EE account");
                return;
            }

            int count = call.getInt("count", 10);
            if (count < 1 || count > 50) {
                call.reject("OTK count must be between 1 and 50");
                return;
            }

            byte[] pickleData = readFile(pickleFile);
            byte[] wrappedKey = readFile(wrappedKeyFile);

            try {
                String encryptedPickle =
                        new String(pickleData, StandardCharsets.UTF_8);

                byte[] pickleKey = E2eeKeyStore.unwrap(wrappedKey);

                try {
                    String resultJson =
                            nativeGenerateOneTimeKeys(
                                    encryptedPickle,
                                    pickleKey,
                                    count
                            );

                    JSONObject result = new JSONObject(resultJson);
                    String updatedPickle = result.getString("pickle");
                    JSONObject keys = result.getJSONObject("keys");

                    writeFile(
                            pickleFile,
                            updatedPickle.getBytes(StandardCharsets.UTF_8)
                    );

                    JSObject resultObject = new JSObject();
                    resultObject.put("keys", keys);
                    call.resolve(resultObject);
                } finally {
                    Arrays.fill(pickleKey, (byte) 0);
                }
            } finally {
                Arrays.fill(pickleData, (byte) 0);
                Arrays.fill(wrappedKey, (byte) 0);
            }
        } catch (Exception e) {
            call.reject("E2EE one-time key generation failed", e);
        }
    }
    @PluginMethod
    public void markKeysAsPublished(PluginCall call) {
        try {
            File dir = getE2eeDirectory();
            File pickleFile = new File(dir, PICKLE_FILE);
            File wrappedKeyFile = new File(dir, WRAPPED_KEY_FILE);
            if (!pickleFile.exists() || !wrappedKeyFile.exists()) {
                call.reject("E2EE account storage is missing");
                return;
            }
            byte[] wrappedKey = readFile(wrappedKeyFile);
            byte[] pickleKey = E2eeKeyStore.unwrap(wrappedKey);
            String encryptedPickle = new String(readFile(pickleFile), StandardCharsets.UTF_8);
            String updatedPickle = nativeMarkKeysAsPublished(encryptedPickle, pickleKey);
            writeFile(pickleFile, updatedPickle.getBytes(StandardCharsets.UTF_8));
            call.resolve();
        } catch (Exception e) {
            call.reject("E2EE key publication failed", e);
        }
    }

    @PluginMethod
    public void ensurePreKeys(PluginCall call) {
        try {
            File dir = getE2eeDirectory();
            File pickleFile = new File(dir, PICKLE_FILE);
            File wrappedKeyFile = new File(dir, WRAPPED_KEY_FILE);

            if (!pickleFile.exists() || !wrappedKeyFile.exists()) {
                call.reject("No stored E2EE account");
                return;
            }

            byte[] pickleData = readFile(pickleFile);
            byte[] wrappedKey = readFile(wrappedKeyFile);

            try {
                String encryptedPickle =
                        new String(pickleData, StandardCharsets.UTF_8);

                byte[] pickleKey = E2eeKeyStore.unwrap(wrappedKey);

                try {
                    String accountJson =
                            nativeEnsurePreKeys(encryptedPickle, pickleKey);

                    JSONObject account = new JSONObject(accountJson);
                    String identityKey = account.getString("identityKey");
                    JSONObject keys = account.getJSONObject("keys");
                    String updatedPickle = account.getString("pickle");

                    writeFile(
                            pickleFile,
                            updatedPickle.getBytes(StandardCharsets.UTF_8)
                    );

                    JSObject result = new JSObject();
                    result.put("identityKey", identityKey);
                    result.put("keys", keys);
                    call.resolve(result);
                } finally {
                    Arrays.fill(pickleKey, (byte) 0);
                }
            } finally {
                Arrays.fill(pickleData, (byte) 0);
                Arrays.fill(wrappedKey, (byte) 0);
            }
        } catch (Exception e) {
            call.reject("E2EE prekey preparation failed", e);
        }
    }
    @PluginMethod
    public void keystoreRoundtrip(PluginCall call) {
        try {
            byte[] original = E2eeKeyStore.generatePickleKey();
            byte[] wrapped = E2eeKeyStore.wrap(original);
            byte[] restored = E2eeKeyStore.unwrap(wrapped);

            if (!Arrays.equals(original, restored)) {
                throw new Exception("Keystore roundtrip mismatch");
            }

            Arrays.fill(original, (byte) 0);
            Arrays.fill(wrapped, (byte) 0);
            Arrays.fill(restored, (byte) 0);

            JSObject result = new JSObject();
            result.put("ok", true);
            result.put("keyLength", 32);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Keystore roundtrip failed", e);
        }
    }

    @PluginMethod
    public void version(PluginCall call) {
        try {
            JSObject result = new JSObject();
            result.put("version", nativeVersion());
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Version failed", e);
        }
    }
}














