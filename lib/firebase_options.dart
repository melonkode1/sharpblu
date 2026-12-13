import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart' show kIsWeb;

/// Firebase settings, taken from the original web app's
/// `firebase-applet-config.json` so this app talks to the same backend.
///
/// Android and iOS read their settings from `google-services.json` and
/// `GoogleService-Info.plist`. Run `flutterfire configure --project=ridecabapp`
/// once to generate them (see README).
class AppFirebase {
  AppFirebase._();

  /// The app uses a named Firestore database, not `(default)`.
  static const firestoreDatabaseId =
      'ai-studio-aaa88caa-f425-4be7-bdbf-e55c9669eb52';

  static const web = FirebaseOptions(
    apiKey: 'AIzaSyBu15F45n4pNK5BjI-GqPALy3e-s1ZuEok',
    appId: '1:990703560025:web:6cf59e35fc4b3f9a65d848',
    messagingSenderId: '990703560025',
    projectId: 'ridecabapp',
    authDomain: 'ridecabapp.firebaseapp.com',
    storageBucket: 'ridecabapp.firebasestorage.app',
  );

  static Future<FirebaseApp> init() =>
      kIsWeb ? Firebase.initializeApp(options: web) : Firebase.initializeApp();
}
