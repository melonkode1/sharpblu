import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

import '../models/app_notification.dart';
import 'db.dart';

/// In-app notifications stored in Firestore (port of `NotificationProvider.tsx`).
class NotificationService extends ChangeNotifier {
  StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? _sub;
  String? _uid;
  List<AppNotification> notifications = const [];

  int get unreadCount => notifications.where((n) => !n.read).length;

  /// Called whenever the signed in user changes.
  void bindUser(String? uid) {
    if (uid == _uid) return;
    _uid = uid;
    _sub?.cancel();
    notifications = const [];
    if (uid == null) {
      notifyListeners();
      return;
    }
    _sub = Db.notifications
        .where('userId', isEqualTo: uid)
        .orderBy('timestamp', descending: true)
        .limit(20)
        .snapshots()
        .listen((s) {
          notifications = s.docs.map(AppNotification.fromDoc).toList();
          notifyListeners();
        }, onError: (Object e) => debugPrint('Notifications error: $e'));
  }

  Future<void> markAsRead(String id) =>
      Db.notifications.doc(id).update({'read': true});

  Future<void> markAllAsRead() => Future.wait(
    notifications.where((n) => !n.read).map((n) => markAsRead(n.id)),
  );

  Future<void> delete(String id) async {
    notifications = notifications.where((n) => n.id != id).toList();
    notifyListeners();
    await Db.notifications.doc(id).delete();
  }

  Future<void> clearAll() async {
    final uid = _uid;
    if (uid == null) return;
    final snap = await Db.notifications.where('userId', isEqualTo: uid).get();
    final batch = Db.instance.batch();
    for (final d in snap.docs) {
      batch.delete(d.reference);
    }
    await batch.commit();
    notifications = const [];
    notifyListeners();
  }

  static Future<void> send({
    required String userId,
    required String title,
    required String message,
    String type = 'booking_update',
    String? link,
  }) async {
    try {
      await Db.notifications.add({
        'userId': userId,
        'title': title,
        'message': message,
        'type': type,
        'read': false,
        'timestamp': FieldValue.serverTimestamp(),
        'link': link,
      });
    } catch (e) {
      debugPrint('Failed to send notification: $e');
    }
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }
}
