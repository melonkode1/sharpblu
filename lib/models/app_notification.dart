import 'package:cloud_firestore/cloud_firestore.dart';

class AppNotification {
  const AppNotification({
    required this.id,
    required this.userId,
    required this.title,
    required this.message,
    required this.type,
    required this.read,
    this.timestamp,
    this.link,
  });

  final String id;
  final String userId;
  final String title;
  final String message;

  /// `booking_update` | `payment_received` | `system`
  final String type;
  final bool read;
  final DateTime? timestamp;
  final String? link;

  factory AppNotification.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const {};
    return AppNotification(
      id: doc.id,
      userId: (d['userId'] as String?) ?? '',
      title: (d['title'] as String?) ?? '',
      message: (d['message'] as String?) ?? '',
      type: (d['type'] as String?) ?? 'system',
      read: (d['read'] as bool?) ?? false,
      timestamp: (d['timestamp'] as Timestamp?)?.toDate(),
      link: d['link'] as String?,
    );
  }
}
