Pod::Spec.new do |s|
  s.name           = 'StokeSiri'
  s.version        = '1.0.0'
  s.summary        = 'Keeps the key that lets Siri log to Stoke without opening the app.'
  s.author         = 'Stoke'
  s.homepage       = 'https://stokecoach.app'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
