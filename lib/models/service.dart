import 'package:cloud_firestore/cloud_firestore.dart';

/// A service a provider offers (`/services`).
class ProviderService {
  const ProviderService({
    required this.id,
    required this.providerId,
    required this.name,
    required this.category,
    required this.price,
    required this.radius,
    required this.active,
    this.providerName,
    this.subCategory,
    this.description,
    this.visitingCharge,
    this.featured = false,
    this.deleted = false,
  });

  final String id;
  final String providerId;
  final String? providerName;
  final String name;
  final String category;
  final String? subCategory;
  final String? description;
  final num price;
  final num radius;
  final bool active;
  final num? visitingCharge;
  final bool featured;
  final bool deleted;

  factory ProviderService.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const {};
    return ProviderService(
      id: doc.id,
      providerId: (d['providerId'] as String?) ?? '',
      providerName: d['providerName'] as String?,
      name: (d['name'] as String?) ?? '',
      category: (d['category'] as String?) ?? '',
      subCategory: d['subCategory'] as String?,
      description: d['description'] as String?,
      price: (d['price'] as num?) ?? 0,
      radius: (d['radius'] as num?) ?? 0,
      active: (d['active'] as bool?) ?? false,
      visitingCharge: d['visitingCharge'] as num?,
      featured: (d['featured'] as bool?) ?? false,
      deleted: (d['deleted'] as bool?) ?? false,
    );
  }
}

/// A global service definition managed by admins (`/serviceTemplates`).
class ServiceTemplate {
  const ServiceTemplate({
    required this.id,
    required this.name,
    required this.category,
    required this.basePrice,
    this.subCategory,
    this.description,
    this.baseVisitingCharge,
  });

  final String id;
  final String name;
  final String category;
  final String? subCategory;
  final String? description;
  final num basePrice;
  final num? baseVisitingCharge;

  factory ServiceTemplate.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const {};
    return ServiceTemplate(
      id: doc.id,
      name: (d['name'] as String?) ?? '',
      category: (d['category'] as String?) ?? '',
      subCategory: d['subCategory'] as String?,
      description: d['description'] as String?,
      basePrice: (d['basePrice'] as num?) ?? 0,
      baseVisitingCharge: d['baseVisitingCharge'] as num?,
    );
  }

  Map<String, dynamic> toMap() => {
    'name': name,
    'category': category,
    'subCategory': subCategory,
    'description': description,
    'basePrice': basePrice,
    'baseVisitingCharge': baseVisitingCharge,
  };
}

class Category {
  const Category({required this.id, required this.name, this.icon});

  final String id;
  final String name;
  final String? icon;

  factory Category.fromDoc(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const {};
    return Category(
      id: doc.id,
      name: (d['name'] as String?) ?? '',
      icon: d['icon'] as String?,
    );
  }
}
