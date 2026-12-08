// Funciones C del módulo de cifrado en Rust (native/e2ee/src/ffi.rs).
// Todas devuelven un JSON que hay que liberar con blinder_e2ee_free.
#ifndef BLINDER_E2EE_H
#define BLINDER_E2EE_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

void blinder_e2ee_free(char *s);
char *blinder_e2ee_version(void);
char *blinder_e2ee_create_identity(void);
char *blinder_e2ee_create_account(const uint8_t *key, size_t key_len);
char *blinder_e2ee_restore_account(const char *pickle, const uint8_t *key, size_t key_len);
char *blinder_e2ee_ensure_prekeys(const char *pickle, const uint8_t *key, size_t key_len);
char *blinder_e2ee_generate_one_time_keys(const char *pickle, const uint8_t *key, size_t key_len, int32_t count);
char *blinder_e2ee_mark_keys_as_published(const char *pickle, const uint8_t *key, size_t key_len);
char *blinder_e2ee_create_outbound_session(const char *pickle, const uint8_t *key, size_t key_len,
                                           const char *remote_identity_key, const char *remote_one_time_key,
                                           const uint8_t *plaintext, size_t plaintext_len);
char *blinder_e2ee_create_inbound_session(const char *pickle, const uint8_t *key, size_t key_len,
                                          const char *their_identity_key, int32_t message_type, const char *ciphertext);
char *blinder_e2ee_encrypt(const char *session_pickle, const uint8_t *key, size_t key_len,
                           const uint8_t *plaintext, size_t plaintext_len);
char *blinder_e2ee_decrypt(const char *session_pickle, const uint8_t *key, size_t key_len,
                           int32_t message_type, const char *ciphertext);

#ifdef __cplusplus
}
#endif

#endif
