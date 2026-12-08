package com.blinderchat.chat;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import java.nio.ByteBuffer;
import java.security.KeyStore;
import java.security.SecureRandom;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

public final class E2eeKeyStore {

    private static final String ANDROID_KEYSTORE = "AndroidKeyStore";
    private static final String KEY_ALIAS = "blinderchat_e2ee_storage";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";

    private E2eeKeyStore() {
    }

    public static SecretKey getOrCreateStorageKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance(ANDROID_KEYSTORE);
        keyStore.load(null);

        if (keyStore.containsAlias(KEY_ALIAS)) {
            return ((KeyStore.SecretKeyEntry) keyStore.getEntry(KEY_ALIAS, null)).getSecretKey();
        }

        javax.crypto.KeyGenerator keyGenerator = javax.crypto.KeyGenerator.getInstance(
                KeyProperties.KEY_ALGORITHM_AES,
                ANDROID_KEYSTORE
        );

        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
                .setKeySize(256)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build();

        keyGenerator.init(spec);
        return keyGenerator.generateKey();
    }

    public static byte[] wrap(byte[] plaintext) throws Exception {
        Cipher cipher = Cipher.getInstance(TRANSFORMATION);
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateStorageKey());

        byte[] iv = cipher.getIV();
        byte[] ciphertext = cipher.doFinal(plaintext);

        ByteBuffer result = ByteBuffer.allocate(4 + iv.length + ciphertext.length);
        result.putInt(iv.length);
        result.put(iv);
        result.put(ciphertext);

        return result.array();
    }

    public static byte[] unwrap(byte[] wrapped) throws Exception {
        ByteBuffer input = ByteBuffer.wrap(wrapped);

        int ivLength = input.getInt();

        if (ivLength <= 0 || ivLength > 32 || input.remaining() <= ivLength) {
            throw new IllegalArgumentException("Invalid wrapped key");
        }

        byte[] iv = new byte[ivLength];
        input.get(iv);

        byte[] ciphertext = new byte[input.remaining()];
        input.get(ciphertext);

        Cipher cipher = Cipher.getInstance(TRANSFORMATION);
        cipher.init(
                Cipher.DECRYPT_MODE,
                getOrCreateStorageKey(),
                new GCMParameterSpec(128, iv)
        );

        return cipher.doFinal(ciphertext);
    }

    public static byte[] generatePickleKey() {
        byte[] key = new byte[32];
        new SecureRandom().nextBytes(key);
        return key;
    }
}
