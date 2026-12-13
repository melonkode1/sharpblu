import 'package:cloud_firestore/cloud_firestore.dart';

import 'geo.dart';

enum BookingStatus {
  pending('pending', 'Pending'),
  accepted('accepted', 'Accepted'),
  rejected('rejected', 'Rejected'),
  arrived('arrived', 'Arrived'),
  inProgress('in-progress', 'In Progress'),
  paymentPending('payment-pending', 'Payment Pending'),
  completed('completed', 'Completed'),
  cancelled('cancelled', 'Cancelled');

  const BookingStatus(this.value, this.label);

  /// Value stored in Firestore.
  final String value;
  final String label;

  static BookingStatus parse(Object? v) =>
      values.firstWhere((s) => s.value == v, orElse: () => pending);

  /// Statuses where the provider is on the way or on site.
  static const tracking = {accepted, arrived, inProgress};

  static const active = {accepted, arrived, inProgress, paymentPending};
}

class Booking {
  const Booking({
    required this.id,
    required this.customerId,
    required this.category,
    required this.location,
    required this.status,
    required this.paymentStatus,
    required this.totalAmount,
    this.customerName,
    this.providerId,
    this.providerName,
    this.serviceId,
    this.serviceName,
    this.subCategory,
    this.timestamp,
    this.rejectedBy = const [],
    this.cancellationReason,
    this.otp,
    this.otpVerified = false,
    this.customerLiveLocation,
    this.providerLocation,
  });

  final String id;
  final String customerId;
  final String? customerName;
  final String? providerId;
  final String? providerName;
  final String? serviceId;
  final String? serviceName;
  final String category;
  final String? subCategory;
  final GeoPoint2 location;
  final BookingStatus status;
  final DateTime? timestamp;
  final String paymentStatus;
  final num totalAmount;
  final List<String> rejectedBy;
  final String? cancellationReason;
  final String? otp;
  final bool otpVerified;
  final GeoPoint2? customerLiveLocation;
  final GeoPoint2? providerLocation;

  bool get isPaid => paymentStatus == 'paid';
  String get title => serviceName ?? 'Service';

  factory Booking.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const {};
    return Booking(
      id: doc.id,
      customerId: (d['customerId'] as String?) ?? '',
      customerName: d['customerName'] as String?,
      providerId: d['providerId'] as String?,
      providerName: d['providerName'] as String?,
      serviceId: d['serviceId'] as String?,
      serviceName: d['serviceName'] as String?,
      category: (d['category'] as String?) ?? 'General',
      subCategory: d['subCategory'] as String?,
      location:
          GeoPoint2.fromMap(d['location']) ?? const GeoPoint2(lat: 0, lng: 0),
      status: BookingStatus.parse(d['status']),
      timestamp: (d['timestamp'] as Timestamp?)?.toDate(),
      paymentStatus: (d['paymentStatus'] as String?) ?? 'unpaid',
      totalAmount: (d['totalAmount'] as num?) ?? 0,
      rejectedBy: ((d['rejectedBy'] as List?) ?? const [])
          .whereType<String>()
          .toList(),
      cancellationReason: d['cancellationReason'] as String?,
      otp: d['otp'] as String?,
      otpVerified: (d['otpVerified'] as bool?) ?? false,
      customerLiveLocation: GeoPoint2.fromMap(d['customerLiveLocation']),
      providerLocation: GeoPoint2.fromMap(d['providerLocation']),
    );
  }
}
