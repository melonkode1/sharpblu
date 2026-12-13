import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';

import '../models/geo.dart';
import '../models/user_profile.dart';
import 'db.dart';

/// Device GPS access (port of `LocationProvider.tsx`). Providers push their
/// position to their profile every 30 seconds so customers can be matched.
class LocationService extends ChangeNotifier {
  GeoPoint2? current;
  bool locating = false;
  Timer? _providerTimer;
  String? _boundUid;

  /// Returns the current position, or null if permission is denied or GPS is off.
  Future<GeoPoint2?> refresh() async {
    locating = true;
    notifyListeners();
    try {
      if (!await Geolocator.isLocationServiceEnabled()) return null;
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied ||
          perm == LocationPermission.deniedForever) {
        return null;
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 10),
        ),
      );
      current = GeoPoint2(lat: pos.latitude, lng: pos.longitude);
      return current;
    } catch (e) {
      debugPrint('Location error: $e');
      return null;
    } finally {
      locating = false;
      notifyListeners();
    }
  }

  /// Starts or stops the periodic provider location push.
  void bindProfile(UserProfile? profile) {
    final uid = profile?.role == UserRole.provider ? profile!.uid : null;
    if (uid == _boundUid) return;
    _boundUid = uid;
    _providerTimer?.cancel();
    _providerTimer = null;
    if (uid == null) return;
    _providerTimer = Timer.periodic(const Duration(seconds: 30), (_) async {
      final loc = await refresh();
      if (loc == null) return;
      try {
        final snap = await Db.users.doc(uid).get();
        final address =
            GeoPoint2.fromMap(snap.data()?['location'])?.address ??
            'Mobile Location';
        await Db.users.doc(uid).update({
          'location': loc.copyWith(address: address).toMap(),
        });
      } catch (e) {
        debugPrint('Failed to update provider location: $e');
      }
    });
  }

  @override
  void dispose() {
    _providerTimer?.cancel();
    super.dispose();
  }
}
