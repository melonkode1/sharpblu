import 'package:cloud_firestore/cloud_firestore.dart';

import 'geo.dart';

enum UserRole { customer, provider, admin }

UserRole? parseRole(Object? v) =>
    UserRole.values.where((r) => r.name == v).firstOrNull;

class UserProfile {
  const UserProfile({
    required this.uid,
    required this.email,
    required this.role,
    this.name,
    this.profilePic,
    this.active,
    this.engaged,
    this.location,
    this.createdAt,
  });

  final String uid;
  final String email;
  final String? name;
  final UserRole? role;
  final String? profilePic;
  final bool? active;
  final bool? engaged;
  final GeoPoint2? location;
  final DateTime? createdAt;

  String get displayName => (name?.isNotEmpty ?? false) ? name! : email;
  String get initial =>
      displayName.isEmpty ? '?' : displayName[0].toUpperCase();

  factory UserProfile.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const {};
    return UserProfile(
      uid: doc.id,
      email: (d['email'] as String?) ?? '',
      name: d['name'] as String?,
      role: parseRole(d['role']),
      profilePic: d['profilePic'] as String?,
      active: d['active'] as bool?,
      engaged: d['engaged'] as bool?,
      location: GeoPoint2.fromMap(d['location']),
      createdAt: (d['createdAt'] as Timestamp?)?.toDate(),
    );
  }
}
