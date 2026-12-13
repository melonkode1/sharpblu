import 'dart:math';

import 'package:intl/intl.dart';

/// Great-circle distance in km (haversine).
double distanceKm(double lat1, double lng1, double lat2, double lng2) {
  const r = 6371.0;
  double rad(double d) => d * pi / 180;
  final dLat = rad(lat2 - lat1);
  final dLng = rad(lng2 - lng1);
  final a =
      sin(dLat / 2) * sin(dLat / 2) +
      cos(rad(lat1)) * cos(rad(lat2)) * sin(dLng / 2) * sin(dLng / 2);
  return r * 2 * atan2(sqrt(a), sqrt(1 - a));
}

/// Rough ETA: 4 minutes per km plus 2 minutes of preparation.
int etaMinutes(double km) => (km * 4).ceil() + 2;

final _rand = Random.secure();

String generateOtp([int length = 4]) =>
    List.generate(length, (_) => _rand.nextInt(10)).join();

String formatDate(DateTime? d) =>
    d == null ? '-' : DateFormat('d MMM yyyy').format(d);
String formatTime(DateTime? d) =>
    d == null ? '-' : DateFormat('hh:mm a').format(d);
String formatShortDate(DateTime? d) =>
    d == null ? '-' : DateFormat('d MMM').format(d);
String rupees(num v) => '₹${v % 1 == 0 ? v.toInt() : v.toStringAsFixed(2)}';
