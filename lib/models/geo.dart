/// A point with an optional human readable address.
class GeoPoint2 {
  const GeoPoint2({required this.lat, required this.lng, this.address = ''});

  final double lat;
  final double lng;
  final String address;

  static GeoPoint2? fromMap(Object? raw) {
    if (raw is! Map) return null;
    final lat = raw['lat'];
    final lng = raw['lng'];
    if (lat is! num || lng is! num) return null;
    return GeoPoint2(
      lat: lat.toDouble(),
      lng: lng.toDouble(),
      address: (raw['address'] as String?) ?? '',
    );
  }

  Map<String, dynamic> toMap({bool withAddress = true}) => {
    'lat': lat,
    'lng': lng,
    if (withAddress) 'address': address,
  };

  GeoPoint2 copyWith({double? lat, double? lng, String? address}) => GeoPoint2(
    lat: lat ?? this.lat,
    lng: lng ?? this.lng,
    address: address ?? this.address,
  );
}
