import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_core/firebase_core.dart';

import '../firebase_options.dart';

/// Single entry point to the app's Firestore database.
class Db {
  Db._();

  static final FirebaseFirestore instance = FirebaseFirestore.instanceFor(
    app: Firebase.app(),
    databaseId: AppFirebase.firestoreDatabaseId,
  );

  static CollectionReference<Map<String, dynamic>> get users =>
      instance.collection('users');
  static CollectionReference<Map<String, dynamic>> get services =>
      instance.collection('services');
  static CollectionReference<Map<String, dynamic>> get templates =>
      instance.collection('serviceTemplates');
  static CollectionReference<Map<String, dynamic>> get bookings =>
      instance.collection('bookings');
  static CollectionReference<Map<String, dynamic>> get categories =>
      instance.collection('categories');
  static CollectionReference<Map<String, dynamic>> get notifications =>
      instance.collection('notifications');
}
