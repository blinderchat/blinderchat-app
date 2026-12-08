// Interfaz JNI para Android. Código original sin cambios (solo se compila en Android).
use base64::Engine;
use jni::objects::{JByteArray, JClass, JString};
use jni::EnvUnowned;
use jni::sys::jint;
use jni::errors::ThrowRuntimeExAndDefault;
use serde::{Deserialize, Serialize};
use vodozemac::olm::{Account, AccountPickle, OlmMessage, PreKeyMessage, Session, SessionConfig, SessionPickle};
use vodozemac::Curve25519PublicKey;

#[derive(Debug, Serialize, Deserialize)]
struct PersistedOlmSession {
    session_id: String,
    session_pickle: String,
}

fn restore_account_from_pickle(
    encrypted_pickle: &str,
    pickle_key: &[u8; 32],
) -> Result<Account, jni::errors::Error> {
    let pickle = AccountPickle::from_encrypted(encrypted_pickle, pickle_key)
        .map_err(|_| jni::errors::Error::NullPtr("invalid encrypted account pickle"))?;
    Ok(Account::from_pickle(pickle))
}
fn restore_session_from_pickle(
    encrypted_pickle: &str,
    pickle_key: &[u8; 32],
) -> Result<Session, jni::errors::Error> {
    let pickle = SessionPickle::from_encrypted(encrypted_pickle, pickle_key)
        .map_err(|_| jni::errors::Error::NullPtr("invalid encrypted session pickle"))?;
    Ok(Session::from_pickle(pickle))
}
fn account_keys_json(account: &Account) -> String {
    let identity_key = account.identity_keys().curve25519.to_base64();
    let signing_key = account.identity_keys().ed25519.to_base64();

    let one_time_keys = account
        .one_time_keys()
        .into_iter()
        .map(|(key_id, key)| {
            format!(
                r#"{{"keyId":"{}","publicKey":"{}"}}"#,
                key_id.to_base64(),
                key.to_base64()
            )
        })
        .collect::<Vec<_>>()
        .join(",");

    let fallback_key = account
        .fallback_key()
        .into_iter()
        .map(|(key_id, key)| {
            format!(
                r#"{{"keyId":"{}","publicKey":"{}"}}"#,
                key_id.to_base64(),
                key.to_base64()
            )
        })
        .collect::<Vec<_>>()
        .join(",");

    format!(
        r#"{{"identityKey":"{}","signingKey":"{}","oneTimeKeys":[{}],"fallbackKey":[{}]}}"#,
        identity_key,
        signing_key,
        one_time_keys,
        fallback_key
    )
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_com_blinderchat_chat_E2eeNativePlugin_nativeVersion<'local>(
    mut env: EnvUnowned<'local>,
    _class: JClass<'local>,
) -> JString<'local> {
    env.with_env(|env| JString::from_str(env, "0.1.0"))
        .resolve::<ThrowRuntimeExAndDefault>()
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_com_blinderchat_chat_E2eeNativePlugin_nativeCreateIdentity<'local>(
    mut env: EnvUnowned<'local>,
    _class: JClass<'local>,
) -> JString<'local> {
    env.with_env(|env| -> Result<_, jni::errors::Error> {
        let account = Account::new();
        let identity_key = account.identity_keys().curve25519.to_base64();
        JString::from_str(env, identity_key)
    })
    .resolve::<ThrowRuntimeExAndDefault>()
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_com_blinderchat_chat_E2eeNativePlugin_nativeCreateAccount<'local>(
    mut env: EnvUnowned<'local>,
    _class: JClass<'local>,
    key: JByteArray<'local>,
) -> JString<'local> {
    env.with_env(|env| -> Result<_, jni::errors::Error> {
        let key_bytes = env.convert_byte_array(&key)?;
        if key_bytes.len() != 32 {
            return Err(jni::errors::Error::NullPtr("pickle key must be 32 bytes"));
        }
        let mut pickle_key = [0u8; 32];
        pickle_key.copy_from_slice(&key_bytes);
        let mut account = Account::new();
        account.generate_one_time_keys(10);
        account.generate_fallback_key();
        let identity_key = account.identity_keys().curve25519.to_base64();
        let keys = account_keys_json(&account);
        let pickle = account.pickle().encrypt(&pickle_key);
        let result = format!(
            r#"{{"identityKey":"{}","keys":{},"pickle":"{}"}}"#,
            identity_key,
            keys,
            pickle
        );
        JString::from_str(env, result)
    })
    .resolve::<ThrowRuntimeExAndDefault>()
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_com_blinderchat_chat_E2eeNativePlugin_nativeRestoreAccount<'local>(
    mut env: EnvUnowned<'local>,
    _class: JClass<'local>,
    encrypted_pickle: JString<'local>,
    key: JByteArray<'local>,
) -> JString<'local> {
    env.with_env(|env| -> Result<_, jni::errors::Error> {
        let pickle_string: String = env.get_string(&encrypted_pickle)?.into();
        let key_bytes = env.convert_byte_array(&key)?;

        if key_bytes.len() != 32 {
            return Err(jni::errors::Error::NullPtr("pickle key must be 32 bytes"));
        }

        let mut pickle_key = [0u8; 32];
        pickle_key.copy_from_slice(&key_bytes);

        let account = restore_account_from_pickle(&pickle_string, &pickle_key)?;
        let result = format!(
            r#"{{"identityKey":"{}","keys":{}}}"#,
            account.identity_keys().curve25519.to_base64(),
            account_keys_json(&account)
        );

        JString::from_str(env, result)
    })
    .resolve::<ThrowRuntimeExAndDefault>()
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_com_blinderchat_chat_E2eeNativePlugin_nativeEnsurePreKeys<'local>(
    mut env: EnvUnowned<'local>,
    _class: JClass<'local>,
    encrypted_pickle: JString<'local>,
    key: JByteArray<'local>,
) -> JString<'local> {
    env.with_env(|env| -> Result<_, jni::errors::Error> {
        let pickle_string: String = env.get_string(&encrypted_pickle)?.into();
        let key_bytes = env.convert_byte_array(&key)?;

        if key_bytes.len() != 32 {
            return Err(jni::errors::Error::NullPtr("pickle key must be 32 bytes"));
        }

        let mut pickle_key = [0u8; 32];
        pickle_key.copy_from_slice(&key_bytes);

        let mut account = restore_account_from_pickle(&pickle_string, &pickle_key)?;

        if account.one_time_keys().is_empty() {
            account.generate_one_time_keys(10);
        }

        if account.fallback_key().is_empty() {
            account.generate_fallback_key();
        }

        let identity_key = account.identity_keys().curve25519.to_base64();
        let keys = account_keys_json(&account);
        let pickle = account.pickle().encrypt(&pickle_key);

        let result = format!(
            r#"{{"identityKey":"{}","keys":{},"pickle":"{}"}}"#,
            identity_key,
            keys,
            pickle
        );

        JString::from_str(env, result)
    })
    .resolve::<ThrowRuntimeExAndDefault>()
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_com_blinderchat_chat_E2eeNativePlugin_nativeGenerateOneTimeKeys<'local>(
    mut env: EnvUnowned<'local>,
    _class: JClass<'local>,
    encrypted_pickle: JString<'local>,
    key: JByteArray<'local>,
    count: jint,
) -> JString<'local> {
    env.with_env(|env| -> Result<_, jni::errors::Error> {
        let pickle_string: String = env.get_string(&encrypted_pickle)?.into();
        let key_bytes = env.convert_byte_array(&key)?;

        if key_bytes.len() != 32 {
            return Err(jni::errors::Error::NullPtr("pickle key must be 32 bytes"));
        }
        if count < 1 || count > 50 {
            return Err(jni::errors::Error::NullPtr("one-time key count must be between 1 and 50"));
        }

        let mut pickle_key = [0u8; 32];
        pickle_key.copy_from_slice(&key_bytes);

        let mut account = restore_account_from_pickle(&pickle_string, &pickle_key)?;
        account.generate_one_time_keys(count as usize);
        let pending_keys = account.one_time_keys();

        let keys = pending_keys
            .into_iter()
            .map(|(key_id, key)| {
                format!(
                    r#"{{"keyId":"{}","publicKey":"{}"}}"#,
                    key_id.to_base64(),
                    key.to_base64()
                )
            })
            .collect::<Vec<_>>()
            .join(",");
        let pickle = account.pickle().encrypt(&pickle_key);

        let result = format!(
            r#"{{"keys":{{"oneTimeKeys":[{}]}},"pickle":"{}"}}"#,
            keys,
            pickle
        );

        JString::from_str(env, result)
    })
    .resolve::<ThrowRuntimeExAndDefault>()
}
#[unsafe(no_mangle)]
pub extern "system" fn Java_com_blinderchat_chat_E2eeNativePlugin_nativeMarkKeysAsPublished<'local>(
    mut env: EnvUnowned<'local>,
    _class: JClass<'local>,
    encrypted_pickle: JString<'local>,
    key: JByteArray<'local>,
) -> JString<'local> {
    env.with_env(|env| -> Result<_, jni::errors::Error> {
        let pickle_string: String = env.get_string(&encrypted_pickle)?.into();
        let key_bytes = env.convert_byte_array(&key)?;
        if key_bytes.len() != 32 {
            return Err(jni::errors::Error::NullPtr("pickle key must be 32 bytes"));
        }
        let mut pickle_key = [0u8; 32];
        pickle_key.copy_from_slice(&key_bytes);
        let mut account = restore_account_from_pickle(&pickle_string, &pickle_key)?;
        account.mark_keys_as_published();
        let pickle = account.pickle().encrypt(&pickle_key);
        JString::from_str(env, pickle)
    })
    .resolve::<ThrowRuntimeExAndDefault>()
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_com_blinderchat_chat_E2eeNativePlugin_nativeCreateOutboundSession<'local>(
    mut env: EnvUnowned<'local>,
    _class: JClass<'local>,
    encrypted_pickle: JString<'local>,
    key: JByteArray<'local>,
    remote_identity_key: JString<'local>,
    remote_one_time_key: JString<'local>,
    plaintext: JByteArray<'local>,
) -> JString<'local> {
    env.with_env(|env| -> Result<_, jni::errors::Error> {
        let pickle_string: String = env.get_string(&encrypted_pickle)?.into();
        let key_bytes = env.convert_byte_array(&key)?;

        if key_bytes.len() != 32 {
            return Err(jni::errors::Error::NullPtr("pickle key must be 32 bytes"));
        }

        let mut pickle_key = [0u8; 32];
        pickle_key.copy_from_slice(&key_bytes);

        let remote_identity: String = env.get_string(&remote_identity_key)?.into();
        let remote_one_time: String = env.get_string(&remote_one_time_key)?.into();
        let plaintext_bytes = env.convert_byte_array(&plaintext)?;

        let identity_key = vodozemac::Curve25519PublicKey::from_base64(&remote_identity)
            .map_err(|_| jni::errors::Error::NullPtr("invalid remote identity key"))?;

        let one_time_key = vodozemac::Curve25519PublicKey::from_base64(&remote_one_time)
            .map_err(|_| jni::errors::Error::NullPtr("invalid remote one-time key"))?;

        let account = restore_account_from_pickle(&pickle_string, &pickle_key)?;

        let mut session = account
            .create_outbound_session(
                SessionConfig::version_1(),
                identity_key,
                one_time_key,
            )
            .map_err(|_| jni::errors::Error::NullPtr("failed to create outbound session"))?;

        let message = session
            .encrypt(&plaintext_bytes)
            .map_err(|_| jni::errors::Error::NullPtr("failed to create initial Olm message"))?;

        let (message_type, ciphertext) = message.to_parts();
        let ciphertext = base64::engine::general_purpose::STANDARD_NO_PAD.encode(ciphertext);

        let session_pickle = session.pickle().encrypt(&pickle_key);

        let result = format!(
            r#"{{"sessionId":"{}","messageType":{},"ciphertext":"{}","sessionPickle":"{}"}}"#,
            session.session_id(),
            message_type,
            ciphertext,
            session_pickle
        );

        JString::from_str(env, result)
    })
    .resolve::<ThrowRuntimeExAndDefault>()
}




#[unsafe(no_mangle)]
pub extern "system" fn Java_com_blinderchat_chat_E2eeNativePlugin_nativeEncryptWithSession<'local>(
    mut env: EnvUnowned<'local>,
    _class: JClass<'local>,
    encrypted_session_pickle: JString<'local>,
    key: JByteArray<'local>,
    plaintext: JByteArray<'local>,
) -> JString<'local> {
    env.with_env(|env| -> Result<_, jni::errors::Error> {
        let pickle_string: String = env.get_string(&encrypted_session_pickle)?.into();
        let key_bytes = env.convert_byte_array(&key)?;

        if key_bytes.len() != 32 {
            return Err(jni::errors::Error::NullPtr("pickle key must be 32 bytes"));
        }

        let mut pickle_key = [0u8; 32];
        pickle_key.copy_from_slice(&key_bytes);

        let plaintext_bytes = env.convert_byte_array(&plaintext)?;
        let mut session = restore_session_from_pickle(&pickle_string, &pickle_key)?;

        let message = session
            .encrypt(&plaintext_bytes)
            .map_err(|_| jni::errors::Error::NullPtr("failed to encrypt with Olm session"))?;

        let (message_type, ciphertext) = message.to_parts();
        let ciphertext = base64::engine::general_purpose::STANDARD.encode(ciphertext);
        let session_pickle = session.pickle().encrypt(&pickle_key);

        let result = format!(
            r#"{{"sessionId":"{}","messageType":{},"ciphertext":"{}","sessionPickle":"{}"}}"#,
            session.session_id(),
            message_type,
            ciphertext,
            session_pickle
        );

        JString::from_str(env, result)
    })
    .resolve::<ThrowRuntimeExAndDefault>()
}
#[unsafe(no_mangle)]
pub extern "system" fn Java_com_blinderchat_chat_E2eeNativePlugin_nativeDecryptWithSession<'local>(
    mut env: EnvUnowned<'local>,
    _class: JClass<'local>,
    encrypted_session_pickle: JString<'local>,
    key: JByteArray<'local>,
    message_type: jint,
    ciphertext: JString<'local>,
) -> JString<'local> {
    env.with_env(|env| -> Result<_, jni::errors::Error> {
        let pickle_string: String = env.get_string(&encrypted_session_pickle)?.into();
        let key_bytes = env.convert_byte_array(&key)?;

        if key_bytes.len() != 32 {
            return Err(jni::errors::Error::NullPtr("pickle key must be 32 bytes"));
        }

        let mut pickle_key = [0u8; 32];
        pickle_key.copy_from_slice(&key_bytes);

        let ciphertext_string: String = env.get_string(&ciphertext)?.into();
        let ciphertext_bytes = base64::engine::general_purpose::STANDARD
            .decode(ciphertext_string)
            .map_err(|_| jni::errors::Error::NullPtr("invalid ciphertext base64"))?;

        let message = OlmMessage::from_parts(message_type as usize, &ciphertext_bytes)
            .map_err(|_| jni::errors::Error::NullPtr("invalid Olm message"))?;

        let mut session = restore_session_from_pickle(&pickle_string, &pickle_key)?;
        let plaintext = session
            .decrypt(&message)
            .map_err(|_| jni::errors::Error::NullPtr("failed to decrypt with Olm session"))?;

        let plaintext = String::from_utf8(plaintext).map_err(|_| jni::errors::Error::NullPtr("invalid UTF-8 plaintext"))?;
        let session_pickle = session.pickle().encrypt(&pickle_key);

        let result = format!(
            r#"{{"plaintext":"{}","sessionPickle":"{}"}}"#,
            plaintext,
            session_pickle
        );

        JString::from_str(env, result)
    })
    .resolve::<ThrowRuntimeExAndDefault>()
}
#[unsafe(no_mangle)]
pub extern "system" fn Java_com_blinderchat_chat_E2eeNativePlugin_nativeCreateInboundSession<'local>
(
    mut env: EnvUnowned<'local>,
    _class: JClass<'local>,
    encrypted_account_pickle: JString<'local>,
    key: JByteArray<'local>,
    their_identity_key: JString<'local>,
    message_type: jint,
    ciphertext: JString<'local>,
) -> JString<'local> {
    env.with_env(|env| -> Result<_, jni::errors::Error> {
        if message_type != 0 {
            return Err(jni::errors::Error::NullPtr("invalid Olm pre-key message type"));
        }
        let pickle_string: String = env.get_string(&encrypted_account_pickle)?.into();
        let key_bytes = env.convert_byte_array(&key)?;
        if key_bytes.len() != 32 {
            return Err(jni::errors::Error::NullPtr("invalid pickle key length"));
        }
        let mut pickle_key = [0u8; 32];
        pickle_key.copy_from_slice(&key_bytes);
        let identity_string: String = env.get_string(&their_identity_key)?.into();
        let their_identity_key = Curve25519PublicKey::from_base64(&identity_string)
            .map_err(|_| jni::errors::Error::NullPtr("invalid Curve25519 identity key"))?;
        let ciphertext_string: String = env.get_string(&ciphertext)?.into();
        let pre_key_message = PreKeyMessage::try_from(ciphertext_string.as_str())
            .map_err(|_| jni::errors::Error::NullPtr("invalid Olm pre-key message"))?;
        let account_pickle = AccountPickle::from_encrypted(&pickle_string, &pickle_key)
            .map_err(|_| jni::errors::Error::NullPtr("invalid encrypted account pickle"))?;
        let mut account = Account::from_pickle(account_pickle);
        let result = account.create_inbound_session(SessionConfig::version_1(), their_identity_key, &pre_key_message);
        let result = match result { Ok(value) => value, Err(e) => { let debug = format!("{:?}", e).replace("\"", "\\\""); return Ok(JString::from_str(env, format!(r#"{{"error":"E2EE_INBOUND_VODOZEMAC","detail":"{}"}}"#, debug)).unwrap()); } };
        let plaintext = base64::engine::general_purpose::STANDARD.encode(&result.plaintext);
        let session_id = result.session.session_id();
        let session_pickle = result.session.pickle().encrypt(&pickle_key);
        let account_pickle = account.pickle().encrypt(&pickle_key);
        let result = format!(r#"{{"sessionId":"{}","messageType":0,"plaintext":"{}","sessionPickle":"{}","accountPickle":"{}"}}"#, session_id, plaintext, session_pickle, account_pickle);
        JString::from_str(env, result)
    }).resolve::<ThrowRuntimeExAndDefault>()
}
