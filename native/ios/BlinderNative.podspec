Pod::Spec.new do |s|
  s.name             = 'BlinderNative'
  s.version          = '0.1.0'
  s.summary          = 'Plugins nativos de Blinder Chat para iOS (cifrado E2EE, galería).'
  s.homepage         = 'https://blinderchat.app'
  s.license          = { :type => 'Proprietary' }
  s.author           = 'Blinder Chat'
  s.source           = { :git => '' }
  s.platform         = :ios, '13.0'
  s.swift_version    = '5.1'
  s.source_files     = 'Sources/**/*.{swift,h,m}'
  s.public_header_files = 'Sources/blinder_e2ee.h'
  # Librería del cifrado en Rust, compilada por build-rust-ios.sh
  s.vendored_frameworks = 'BlinderE2eeCore.xcframework'
  s.frameworks       = 'Security', 'Photos', 'AVFoundation', 'MobileCoreServices', 'UserNotifications'
  s.dependency 'Capacitor'
end
