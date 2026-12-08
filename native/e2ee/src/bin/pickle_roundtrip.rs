use vodozemac::olm::{Account, AccountPickle};

fn main() {
    let key = [7u8; 32];
    let account = Account::new();
    let public_key = account.identity_keys().curve25519.to_base64();

    let encrypted = account.pickle().encrypt(&key);

    let restored_pickle = AccountPickle::from_encrypted(&encrypted, &key)
        .expect("failed to restore account");

    let restored = Account::from_pickle(restored_pickle);
    let restored_key = restored.identity_keys().curve25519.to_base64();

    assert_eq!(public_key, restored_key);
    println!("account pickle roundtrip: OK");
}
