//! Interfaz C para iOS (y pruebas en escritorio).
//!
//! Hace exactamente lo mismo que las funciones JNI de Android (`android.rs`):
//! mismo vodozemac, mismo formato de "pickle" y mismas reglas de base64 en cada
//! función, para que los mensajes entre Android e iPhone sean compatibles.
//!
//! Cada función devuelve un texto JSON reservado con `malloc` de Rust que hay que
//! liberar con `blinder_e2ee_free`. Si algo falla, el JSON es `{"error":"..."}`.

use base64::Engine;
use serde_json::{json, Value};
use std::ffi::{c_char, CStr, CString};
use vodozemac::olm::{Account, AccountPickle, OlmMessage, PreKeyMessage, Session, SessionConfig, SessionPickle};
use vodozemac::Curve25519PublicKey;

type R = Result<Value, String>;

fn clave(ptr: *const u8, len: usize) -> Result<[u8; 32], String> {
    if ptr.is_null() || len != 32 {
        return Err("pickle key must be 32 bytes".into());
    }
    let mut k = [0u8; 32];
    k.copy_from_slice(unsafe { std::slice::from_raw_parts(ptr, len) });
    Ok(k)
}

fn texto(ptr: *const c_char) -> Result<String, String> {
    if ptr.is_null() {
        return Err("null string".into());
    }
    unsafe { CStr::from_ptr(ptr) }.to_str().map(|s| s.to_owned()).map_err(|_| "invalid UTF-8 string".into())
}

fn bytes<'a>(ptr: *const u8, len: usize) -> &'a [u8] {
    if ptr.is_null() || len == 0 { &[] } else { unsafe { std::slice::from_raw_parts(ptr, len) } }
}

fn cuenta(pickle: &str, k: &[u8; 32]) -> Result<Account, String> {
    AccountPickle::from_encrypted(pickle, k).map(Account::from_pickle).map_err(|_| "invalid encrypted account pickle".into())
}

fn sesion(pickle: &str, k: &[u8; 32]) -> Result<Session, String> {
    SessionPickle::from_encrypted(pickle, k).map(Session::from_pickle).map_err(|_| "invalid encrypted session pickle".into())
}

fn lista_claves<I: IntoIterator<Item = (vodozemac::KeyId, Curve25519PublicKey)>>(it: I) -> Vec<Value> {
    it.into_iter()
        .map(|(id, k)| json!({ "keyId": id.to_base64(), "publicKey": k.to_base64() }))
        .collect()
}

fn claves_cuenta(a: &Account) -> Value {
    json!({
        "identityKey": a.identity_keys().curve25519.to_base64(),
        "signingKey": a.identity_keys().ed25519.to_base64(),
        "oneTimeKeys": lista_claves(a.one_time_keys()),
        "fallbackKey": lista_claves(a.fallback_key()),
    })
}

fn salida(r: R) -> *mut c_char {
    let v = match r { Ok(v) => v, Err(e) => json!({ "error": e }) };
    CString::new(v.to_string()).unwrap_or_else(|_| CString::new("{\"error\":\"nul byte\"}").unwrap()).into_raw()
}

// ---- Lógica (testeable sin punteros) ----

pub fn crear_cuenta(k: &[u8; 32]) -> R {
    let mut a = Account::new();
    a.generate_one_time_keys(10);
    a.generate_fallback_key();
    Ok(json!({
        "identityKey": a.identity_keys().curve25519.to_base64(),
        "keys": claves_cuenta(&a),
        "pickle": a.pickle().encrypt(k),
    }))
}

pub fn restaurar_cuenta(p: &str, k: &[u8; 32]) -> R {
    let a = cuenta(p, k)?;
    Ok(json!({ "identityKey": a.identity_keys().curve25519.to_base64(), "keys": claves_cuenta(&a) }))
}

pub fn asegurar_prekeys(p: &str, k: &[u8; 32]) -> R {
    let mut a = cuenta(p, k)?;
    if a.one_time_keys().is_empty() { a.generate_one_time_keys(10); }
    if a.fallback_key().is_empty() { a.generate_fallback_key(); }
    Ok(json!({
        "identityKey": a.identity_keys().curve25519.to_base64(),
        "keys": claves_cuenta(&a),
        "pickle": a.pickle().encrypt(k),
    }))
}

pub fn generar_otk(p: &str, k: &[u8; 32], n: i32) -> R {
    if !(1..=50).contains(&n) {
        return Err("one-time key count must be between 1 and 50".into());
    }
    let mut a = cuenta(p, k)?;
    a.generate_one_time_keys(n as usize);
    Ok(json!({ "keys": { "oneTimeKeys": lista_claves(a.one_time_keys()) }, "pickle": a.pickle().encrypt(k) }))
}

pub fn marcar_publicadas(p: &str, k: &[u8; 32]) -> R {
    let mut a = cuenta(p, k)?;
    a.mark_keys_as_published();
    Ok(json!({ "pickle": a.pickle().encrypt(k) }))
}

pub fn sesion_saliente(p: &str, k: &[u8; 32], id_remota: &str, otk_remota: &str, claro: &[u8]) -> R {
    let ik = Curve25519PublicKey::from_base64(id_remota).map_err(|_| "invalid remote identity key")?;
    let otk = Curve25519PublicKey::from_base64(otk_remota).map_err(|_| "invalid remote one-time key")?;
    let a = cuenta(p, k)?;
    let mut s = a
        .create_outbound_session(SessionConfig::version_1(), ik, otk)
        .map_err(|_| "failed to create outbound session")?;
    let m = s.encrypt(claro).map_err(|_| "failed to create initial Olm message")?;
    let (tipo, cifrado) = m.to_parts();
    Ok(json!({
        "sessionId": s.session_id(),
        "messageType": tipo,
        // Igual que Android: el primer mensaje va en base64 SIN relleno.
        "ciphertext": base64::engine::general_purpose::STANDARD_NO_PAD.encode(cifrado),
        "sessionPickle": s.pickle().encrypt(k),
    }))
}

pub fn sesion_entrante(p: &str, k: &[u8; 32], su_identidad: &str, tipo: i32, cifrado: &str) -> R {
    if tipo != 0 {
        return Err("invalid Olm pre-key message type".into());
    }
    let ik = Curve25519PublicKey::from_base64(su_identidad).map_err(|_| "invalid Curve25519 identity key")?;
    let pre = PreKeyMessage::try_from(cifrado).map_err(|_| "invalid Olm pre-key message")?;
    let mut a = cuenta(p, k)?;
    let r = match a.create_inbound_session(SessionConfig::version_1(), ik, &pre) {
        Ok(r) => r,
        Err(e) => return Ok(json!({ "error": "E2EE_INBOUND_VODOZEMAC", "detail": format!("{:?}", e) })),
    };
    Ok(json!({
        "sessionId": r.session.session_id(),
        "messageType": 0,
        // Igual que Android: el texto del primer mensaje se devuelve en base64.
        "plaintext": base64::engine::general_purpose::STANDARD.encode(&r.plaintext),
        "sessionPickle": r.session.pickle().encrypt(k),
        "accountPickle": a.pickle().encrypt(k),
    }))
}

pub fn cifrar(p: &str, k: &[u8; 32], claro: &[u8]) -> R {
    let mut s = sesion(p, k)?;
    let m = s.encrypt(claro).map_err(|_| "failed to encrypt with Olm session")?;
    let (tipo, cifrado) = m.to_parts();
    Ok(json!({
        "sessionId": s.session_id(),
        "messageType": tipo,
        "ciphertext": base64::engine::general_purpose::STANDARD.encode(cifrado),
        "sessionPickle": s.pickle().encrypt(k),
    }))
}

pub fn descifrar(p: &str, k: &[u8; 32], tipo: i32, cifrado: &str) -> R {
    let datos = base64::engine::general_purpose::STANDARD.decode(cifrado).map_err(|_| "invalid ciphertext base64")?;
    let m = OlmMessage::from_parts(tipo as usize, &datos).map_err(|_| "invalid Olm message")?;
    let mut s = sesion(p, k)?;
    let claro = s.decrypt(&m).map_err(|_| "failed to decrypt with Olm session")?;
    let claro = String::from_utf8(claro).map_err(|_| "invalid UTF-8 plaintext")?;
    Ok(json!({ "plaintext": claro, "sessionPickle": s.pickle().encrypt(k) }))
}

// ---- Funciones C ----

#[unsafe(no_mangle)]
pub extern "C" fn blinder_e2ee_free(s: *mut c_char) {
    if !s.is_null() {
        unsafe { drop(CString::from_raw(s)) };
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn blinder_e2ee_version() -> *mut c_char {
    salida(Ok(json!({ "version": "0.1.0" })))
}

#[unsafe(no_mangle)]
pub extern "C" fn blinder_e2ee_create_identity() -> *mut c_char {
    salida(Ok(json!({ "identityKey": Account::new().identity_keys().curve25519.to_base64() })))
}

#[unsafe(no_mangle)]
pub extern "C" fn blinder_e2ee_create_account(key: *const u8, key_len: usize) -> *mut c_char {
    salida(clave(key, key_len).and_then(|k| crear_cuenta(&k)))
}

#[unsafe(no_mangle)]
pub extern "C" fn blinder_e2ee_restore_account(pickle: *const c_char, key: *const u8, key_len: usize) -> *mut c_char {
    salida((|| restaurar_cuenta(&texto(pickle)?, &clave(key, key_len)?))())
}

#[unsafe(no_mangle)]
pub extern "C" fn blinder_e2ee_ensure_prekeys(pickle: *const c_char, key: *const u8, key_len: usize) -> *mut c_char {
    salida((|| asegurar_prekeys(&texto(pickle)?, &clave(key, key_len)?))())
}

#[unsafe(no_mangle)]
pub extern "C" fn blinder_e2ee_generate_one_time_keys(pickle: *const c_char, key: *const u8, key_len: usize, count: i32) -> *mut c_char {
    salida((|| generar_otk(&texto(pickle)?, &clave(key, key_len)?, count))())
}

#[unsafe(no_mangle)]
pub extern "C" fn blinder_e2ee_mark_keys_as_published(pickle: *const c_char, key: *const u8, key_len: usize) -> *mut c_char {
    salida((|| marcar_publicadas(&texto(pickle)?, &clave(key, key_len)?))())
}

#[unsafe(no_mangle)]
pub extern "C" fn blinder_e2ee_create_outbound_session(
    pickle: *const c_char, key: *const u8, key_len: usize,
    remote_identity_key: *const c_char, remote_one_time_key: *const c_char,
    plaintext: *const u8, plaintext_len: usize,
) -> *mut c_char {
    salida((|| sesion_saliente(
        &texto(pickle)?, &clave(key, key_len)?,
        &texto(remote_identity_key)?, &texto(remote_one_time_key)?,
        bytes(plaintext, plaintext_len),
    ))())
}

#[unsafe(no_mangle)]
pub extern "C" fn blinder_e2ee_create_inbound_session(
    pickle: *const c_char, key: *const u8, key_len: usize,
    their_identity_key: *const c_char, message_type: i32, ciphertext: *const c_char,
) -> *mut c_char {
    salida((|| sesion_entrante(&texto(pickle)?, &clave(key, key_len)?, &texto(their_identity_key)?, message_type, &texto(ciphertext)?))())
}

#[unsafe(no_mangle)]
pub extern "C" fn blinder_e2ee_encrypt(
    session_pickle: *const c_char, key: *const u8, key_len: usize,
    plaintext: *const u8, plaintext_len: usize,
) -> *mut c_char {
    salida((|| cifrar(&texto(session_pickle)?, &clave(key, key_len)?, bytes(plaintext, plaintext_len)))())
}

#[unsafe(no_mangle)]
pub extern "C" fn blinder_e2ee_decrypt(
    session_pickle: *const c_char, key: *const u8, key_len: usize,
    message_type: i32, ciphertext: *const c_char,
) -> *mut c_char {
    salida((|| descifrar(&texto(session_pickle)?, &clave(key, key_len)?, message_type, &texto(ciphertext)?))())
}
