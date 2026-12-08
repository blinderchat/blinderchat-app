// Módulo de cifrado de extremo a extremo de Blinder Chat (Olm / vodozemac).
// - Android: funciones JNI en `android.rs` (sin cambios respecto al original).
// - iOS: funciones C en `ffi.rs`, mismo comportamiento.

#[cfg(target_os = "android")]
mod android;

pub mod ffi;

#[cfg(test)]
mod pruebas_ffi {
    use super::ffi::*;
    use serde_json::Value;

    fn s(v: &Value, k: &str) -> String { v[k].as_str().unwrap().to_string() }

    // Flujo completo como lo hace la app: Ana escribe a Bea por primera vez,
    // Bea responde, y siguen hablando. Todo a través de la interfaz de iOS.
    #[test]
    fn conversacion_completa_por_la_interfaz_ios() {
        let ka = [1u8; 32];
        let kb = [2u8; 32];
        let ana = crear_cuenta(&ka).unwrap();
        let bea = crear_cuenta(&kb).unwrap();
        let bea_otk = bea["keys"]["oneTimeKeys"][0]["publicKey"].as_str().unwrap().to_string();

        // Primer mensaje (pre-key, base64 sin relleno)
        let out = sesion_saliente(&s(&ana, "pickle"), &ka, &s(&bea, "identityKey"), &bea_otk, "Hola Bea 👋 \"comillas\"".as_bytes()).unwrap();
        assert_eq!(out["messageType"], 0);
        assert!(!s(&out, "ciphertext").ends_with('='));

        let inb = sesion_entrante(&s(&bea, "pickle"), &kb, &s(&ana, "identityKey"), 0, &s(&out, "ciphertext")).unwrap();
        assert!(inb.get("error").is_none(), "{inb}");
        assert_eq!(s(&inb, "sessionId"), s(&out, "sessionId"));
        let claro = base64::Engine::decode(&base64::engine::general_purpose::STANDARD, s(&inb, "plaintext")).unwrap();
        assert_eq!(String::from_utf8(claro).unwrap(), "Hola Bea 👋 \"comillas\"");

        // Bea responde con su sesión
        let r = cifrar(&s(&inb, "sessionPickle"), &kb, "¡Hola Ana!".as_bytes()).unwrap();
        let d = descifrar(&s(&out, "sessionPickle"), &ka, r["messageType"].as_i64().unwrap() as i32, &s(&r, "ciphertext")).unwrap();
        assert_eq!(s(&d, "plaintext"), "¡Hola Ana!");

        // Ana contesta con la sesión ya actualizada
        let r2 = cifrar(&s(&d, "sessionPickle"), &ka, "¿Qué tal?".as_bytes()).unwrap();
        let d2 = descifrar(&s(&r, "sessionPickle"), &kb, r2["messageType"].as_i64().unwrap() as i32, &s(&r2, "ciphertext")).unwrap();
        assert_eq!(s(&d2, "plaintext"), "¿Qué tal?");
    }

    #[test]
    fn claves_y_errores() {
        let k = [9u8; 32];
        let a = crear_cuenta(&k).unwrap();
        assert_eq!(a["keys"]["oneTimeKeys"].as_array().unwrap().len(), 10);
        let p = marcar_publicadas(&s(&a, "pickle"), &k).unwrap();
        let r = restaurar_cuenta(&s(&p, "pickle"), &k).unwrap();
        assert_eq!(r["keys"]["oneTimeKeys"].as_array().unwrap().len(), 0);
        let e = asegurar_prekeys(&s(&p, "pickle"), &k).unwrap();
        assert_eq!(e["keys"]["oneTimeKeys"].as_array().unwrap().len(), 10);
        let g = generar_otk(&s(&e, "pickle"), &k, 5).unwrap();
        assert_eq!(g["keys"]["oneTimeKeys"].as_array().unwrap().len(), 15);
        assert!(generar_otk(&s(&e, "pickle"), &k, 0).is_err());
        assert!(restaurar_cuenta(&s(&a, "pickle"), &[0u8; 32]).is_err());
    }
}

#[cfg(test)]
mod olm_tests {
    use vodozemac::olm::{Account, OlmMessage, SessionConfig};

    #[test]
    fn olm_a_to_b_roundtrip() {
        let alice = Account::new();
        let mut bob = Account::new();
        bob.generate_one_time_keys(1);
        let bob_otk = bob.one_time_keys().into_iter().next().map(|(_, key)| key).expect("Bob must have a one-time key");
        let mut alice_session = alice.create_outbound_session(SessionConfig::version_1(), bob.curve25519_key(), bob_otk).expect("Alice outbound session");
        let plaintext = b"BlinderChat E2EE test";
        let message = alice_session.encrypt(plaintext).expect("Alice encrypt");
        let pre_key = match message { OlmMessage::PreKey(message) => message, _ => panic!("Initial Olm message must be a PreKey message") };
        let result = bob.create_inbound_session(SessionConfig::version_1(), alice.curve25519_key(), &pre_key).expect("Bob inbound session");
        let mut bob_session = result.session;
        assert_eq!(result.plaintext, plaintext);
        assert_eq!(alice_session.session_id(), bob_session.session_id());
        let reply = b"BlinderChat reply";
        let reply_message = bob_session.encrypt(reply).expect("Bob encrypt");
        let decrypted_reply = alice_session.decrypt(&reply_message).expect("Alice decrypt");
        assert_eq!(decrypted_reply, reply);
    }
}
