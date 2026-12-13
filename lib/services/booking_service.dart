import 'package:cloud_firestore/cloud_firestore.dart';

import '../core/constants.dart';
import '../core/utils.dart';
import '../models/booking.dart';
import '../models/geo.dart';
import '../models/service.dart';
import '../models/user_profile.dart';
import 'db.dart';
import 'notification_service.dart';

/// A provider that can take a job, with distance and ETA from the customer.
class MatchedProvider {
  const MatchedProvider({
    required this.profile,
    required this.distanceKm,
    required this.serviceId,
  });

  final UserProfile profile;
  final double distanceKm;
  final String? serviceId;

  int get eta => etaMinutes(distanceKm);
}

class BookingException implements Exception {
  BookingException(this.message);
  final String message;
  @override
  String toString() => message;
}

/// Booking logic shared by all screens: provider matching, creation and the
/// status lifecycle (pending → accepted → arrived → in-progress →
/// payment-pending → completed).
class BookingService {
  BookingService._();

  /// Finds the nearest free provider within [matchRadiusKm] who offers a
  /// service named [serviceName] (or any service in [category] when no name).
  static Future<MatchedProvider> findNearestProvider({
    String? serviceName,
    String? category,
    required GeoPoint2 near,
    List<String> exclude = const [],
  }) async {
    Query<Map<String, dynamic>> q = Db.services.where(
      'active',
      isEqualTo: true,
    );
    q = serviceName != null
        ? q.where('name', isEqualTo: serviceName)
        : q.where('category', isEqualTo: category);
    final services = (await q.get()).docs.map(ProviderService.fromDoc).toList();
    final providerIds = services.map((s) => s.providerId).toSet();
    if (providerIds.isEmpty) {
      throw BookingException('No providers offer this service currently.');
    }

    final providersSnap = await Db.users
        .where('role', isEqualTo: 'provider')
        .where('active', isEqualTo: true)
        .where('engaged', isEqualTo: false)
        .get();

    final candidates =
        providersSnap.docs
            .map(UserProfile.fromDoc)
            .where(
              (p) =>
                  providerIds.contains(p.uid) &&
                  p.location != null &&
                  !exclude.contains(p.uid),
            )
            .map(
              (p) => (
                p,
                distanceKm(
                  near.lat,
                  near.lng,
                  p.location!.lat,
                  p.location!.lng,
                ),
              ),
            )
            .where((e) => e.$2 <= matchRadiusKm)
            .toList()
          ..sort((a, b) => a.$2.compareTo(b.$2));

    if (candidates.isEmpty) {
      throw BookingException('No providers available nearby at the moment.');
    }
    final (best, dist) = candidates.first;
    final svc = services.where((s) => s.providerId == best.uid).firstOrNull;
    return MatchedProvider(profile: best, distanceKm: dist, serviceId: svc?.id);
  }

  /// Atomically marks [provider] engaged and creates the booking.
  /// Returns the new booking id.
  static Future<String> createBooking({
    required UserProfile customer,
    required MatchedProvider provider,
    required String serviceName,
    required String category,
    String? subCategory,
    required GeoPoint2 location,
    required num totalAmount,
    Map<String, dynamic>? extra,
  }) async {
    final providerRef = Db.users.doc(provider.profile.uid);
    final bookingRef = Db.bookings.doc();
    await Db.instance.runTransaction((tx) async {
      final pSnap = await tx.get(providerRef);
      if (!pSnap.exists) throw BookingException('Provider not found');
      if (pSnap.data()?['engaged'] == true) {
        throw BookingException('Provider just became busy. Please try again.');
      }
      tx.update(providerRef, {'engaged': true});
      tx.set(bookingRef, {
        'customerId': customer.uid,
        'customerName': customer.displayName,
        'providerId': provider.profile.uid,
        'providerName': provider.profile.displayName,
        'serviceId': provider.serviceId,
        'serviceName': serviceName,
        'category': category,
        'subCategory': subCategory,
        'location': location.toMap(),
        'status': BookingStatus.pending.value,
        'timestamp': FieldValue.serverTimestamp(),
        'paymentStatus': 'unpaid',
        'totalAmount': totalAmount,
        'otp': generateOtp(4),
        'providerLocation': provider.profile.location?.toMap(
          withAddress: false,
        ),
        ...?extra,
      });
    });
    await NotificationService.send(
      userId: provider.profile.uid,
      title: 'New Job Assigned',
      message: 'You have been assigned a new $serviceName request.',
      link: '/bookings/${bookingRef.id}',
    );
    return bookingRef.id;
  }

  /// When a provider declines, the customer's screen calls this to hand the
  /// job to the next nearest provider, or closes it if nobody is left.
  static Future<bool> reassign(Booking b) async {
    try {
      final next = await findNearestProvider(
        serviceName: b.serviceName,
        category: b.category,
        near: b.location,
        exclude: b.rejectedBy,
      );
      await Db.instance.runTransaction((tx) async {
        final pRef = Db.users.doc(next.profile.uid);
        final pSnap = await tx.get(pRef);
        if (!pSnap.exists || pSnap.data()?['engaged'] == true) {
          throw BookingException('Busy');
        }
        tx.update(pRef, {'engaged': true});
        tx.update(Db.bookings.doc(b.id), {
          'providerId': next.profile.uid,
          'providerName': next.profile.displayName,
          'providerLocation': next.profile.location?.toMap(withAddress: false),
        });
      });
      await NotificationService.send(
        userId: next.profile.uid,
        title: 'New Job Assigned',
        message: 'You have been assigned a new ${b.title} request.',
        link: '/bookings/${b.id}',
      );
      return true;
    } on BookingException catch (e) {
      if (e.message == 'Busy') return false;
      await Db.bookings.doc(b.id).update({
        'status': BookingStatus.rejected.value,
        'cancellationReason': 'No professionals available nearby.',
      });
      return false;
    }
  }

  /// Provider accepts a job (direct assignment or broadcast).
  static Future<void> accept(Booking b, UserProfile provider) async {
    await Db.bookings.doc(b.id).update({
      'providerId': provider.uid,
      'providerName': provider.displayName,
      'status': BookingStatus.accepted.value,
      'otp': generateOtp(4),
      if (provider.location != null)
        'providerLocation': provider.location!.toMap(withAddress: false),
    });
    await NotificationService.send(
      userId: b.customerId,
      title: 'Job Accepted',
      message:
          '${provider.displayName} has accepted your job request for ${b.category}.',
      link: '/bookings/${b.id}',
    );
  }

  /// Provider declines / hides a job. Assigned jobs go back to pending so the
  /// next provider can be found.
  static Future<void> decline(Booking b, UserProfile provider) async {
    final assignedToMe = b.providerId == provider.uid;
    await Db.bookings.doc(b.id).update({
      'rejectedBy': FieldValue.arrayUnion([provider.uid]),
      if (assignedToMe) ...{
        'providerId': null,
        'providerName': null,
        'status': BookingStatus.pending.value,
      },
    });
    if (assignedToMe) {
      await Db.users.doc(provider.uid).update({'engaged': false});
    }
  }

  /// Moves a booking to [status] and notifies the customer.
  static Future<void> updateStatus(Booking b, BookingStatus status) async {
    await Db.bookings.doc(b.id).update({
      'status': status.value,
      if (status == BookingStatus.completed) 'paymentStatus': 'paid',
    });
    if ((status == BookingStatus.completed ||
            status == BookingStatus.cancelled) &&
        b.providerId != null) {
      await Db.users.doc(b.providerId).update({'engaged': false});
    }
    await NotificationService.send(
      userId: b.customerId,
      title: 'Booking Update',
      message:
          'Your booking for ${b.title} has been ${status.label.toLowerCase()}.',
      link: '/bookings/${b.id}',
    );
  }

  /// Provider enters the customer's OTP to start the job.
  static Future<void> verifyOtpAndStart(Booking b, String otp) async {
    if (otp != b.otp) {
      throw BookingException(
        'Invalid OTP. Please ask the customer for the correct code.',
      );
    }
    await Db.bookings.doc(b.id).update({
      'status': BookingStatus.inProgress.value,
      'otpVerified': true,
    });
    await NotificationService.send(
      userId: b.customerId,
      title: 'Service Started',
      message: 'Your service for ${b.title} has started.',
      link: '/bookings/${b.id}',
    );
  }

  /// Customer re-books a finished job. The request is broadcast to nearby
  /// providers, who can accept it from their dashboard.
  static Future<String> bookAgain(Booking b, UserProfile customer) async {
    final ref = await Db.bookings.add({
      'customerId': customer.uid,
      'customerName': customer.displayName,
      'providerId': null,
      'providerName': null,
      'serviceId': b.serviceId,
      'serviceName': b.serviceName,
      'category': b.category,
      'subCategory': b.subCategory,
      'location': b.location.toMap(),
      'status': BookingStatus.pending.value,
      'timestamp': FieldValue.serverTimestamp(),
      'paymentStatus': 'unpaid',
      'totalAmount': b.totalAmount,
      'otp': generateOtp(4),
    });
    try {
      final providers = await Db.users
          .where('role', isEqualTo: 'provider')
          .where('active', isEqualTo: true)
          .get();
      for (final p in providers.docs.map(UserProfile.fromDoc)) {
        final loc = p.location;
        if (loc == null) continue;
        if (distanceKm(loc.lat, loc.lng, b.location.lat, b.location.lng) <=
            matchRadiusKm) {
          await NotificationService.send(
            userId: p.uid,
            title: 'New Nearby Job',
            message: 'A new ${b.category} request is available near you.',
            link: '/bookings/${ref.id}',
          );
        }
      }
    } catch (_) {}
    return ref.id;
  }

  /// Cancels pending requests that nobody accepted within 30 minutes.
  static Future<void> cancelStale(
    Iterable<Booking> bookings, {
    bool notify = false,
  }) async {
    final cutoff = DateTime.now().subtract(pendingTimeout);
    for (final b in bookings) {
      if (b.status != BookingStatus.pending) continue;
      final t = b.timestamp;
      if (t == null || t.isAfter(cutoff)) continue;
      try {
        await Db.bookings.doc(b.id).update({
          'status': BookingStatus.cancelled.value,
          'cancellationReason':
              'No providers accepted the request within 30 minutes.',
        });
        if (b.providerId != null) {
          await Db.users.doc(b.providerId).update({'engaged': false});
        }
        if (notify) {
          await NotificationService.send(
            userId: b.customerId,
            title: 'Booking Cancelled',
            message:
                'Your request for ${b.title} was cancelled as no providers were available.',
            link: '/bookings/${b.id}',
          );
        }
      } catch (_) {}
    }
  }

  /// Live location push during an active job.
  static Future<void> pushLiveLocation(
    Booking b,
    UserRole role,
    GeoPoint2 loc,
  ) => Db.bookings.doc(b.id).update({
    role == UserRole.provider ? 'providerLocation' : 'customerLiveLocation': loc
        .toMap(withAddress: false),
  });
}
