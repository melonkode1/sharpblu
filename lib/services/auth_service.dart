import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

import '../core/constants.dart';
import '../models/user_profile.dart';
import 'db.dart';

/// Holds the signed-in Firebase user and their live Firestore profile
/// (port of `AuthProvider.tsx`).
class AuthService extends ChangeNotifier {
  AuthService() {
    _authSub = _auth.authStateChanges().listen(_onAuthChanged);
  }

  final _auth = FirebaseAuth.instance;
  late final StreamSubscription<User?> _authSub;
  StreamSubscription<DocumentSnapshot<Map<String, dynamic>>>? _profileSub;

  User? user;
  UserProfile? profile;
  bool loading = true;

  bool get isSignedIn => user != null;

  static bool isAdminEmail(String? email) =>
      adminEmails.contains(email?.toLowerCase().trim());

  void _onAuthChanged(User? u) {
    user = u;
    _profileSub?.cancel();
    _profileSub = null;
    if (u == null) {
      profile = null;
      loading = false;
      notifyListeners();
      return;
    }
    loading = true;
    notifyListeners();
    final ref = Db.users.doc(u.uid);
    _profileSub = ref.snapshots().listen(
      (snap) async {
        if (snap.exists) {
          final p = UserProfile.fromDoc(snap);
          if (isAdminEmail(u.email) && p.role != UserRole.admin) {
            await ref.set({'role': 'admin'}, SetOptions(merge: true));
            return; // the next snapshot carries the new role
          }
          profile = p;
        } else {
          if (isAdminEmail(u.email)) {
            await ref.set({
              'uid': u.uid,
              'email': u.email,
              'name': u.displayName ?? 'Admin User',
              'role': 'admin',
              'createdAt': FieldValue.serverTimestamp(),
            });
            return;
          }
          profile = null;
        }
        loading = false;
        notifyListeners();
      },
      onError: (Object e) {
        debugPrint('Profile listener error: $e');
        loading = false;
        notifyListeners();
      },
    );
  }

  // ---- Sign in / sign up -------------------------------------------------

  Future<void> signInWithEmail(String email, String password) =>
      _auth.signInWithEmailAndPassword(email: email.trim(), password: password);

  Future<void> signUpWithEmail({
    required String name,
    required String email,
    required String password,
    required UserRole role,
  }) async {
    final cred = await _auth.createUserWithEmailAndPassword(
      email: email.trim(),
      password: password,
    );
    final u = cred.user!;
    await u.updateDisplayName(name);
    await Db.users.doc(u.uid).set({
      'uid': u.uid,
      'email': u.email,
      'name': name,
      'role': isAdminEmail(email) ? 'admin' : role.name,
      'createdAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> signInWithGoogle() async {
    final provider = GoogleAuthProvider();
    final cred = kIsWeb
        ? await _auth.signInWithPopup(provider)
        : await _auth.signInWithProvider(provider);
    await _ensureProfile(cred.user!, fallbackName: 'Google User');
  }

  /// Starts phone sign in. [onCodeSent] receives a callback that confirms
  /// the SMS code. On Android the code may be auto-verified.
  Future<void> startPhoneSignIn({
    required String phoneNumber,
    required void Function(Future<void> Function(String code) confirm)
    onCodeSent,
    required void Function(String message) onError,
  }) async {
    if (defaultTargetPlatform == TargetPlatform.macOS && !kIsWeb) {
      onError('Phone login is not available in the Mac app. Use email or Google.');
      return;
    }
    if (kIsWeb) {
      final result = await _auth.signInWithPhoneNumber(phoneNumber);
      onCodeSent((code) async {
        final cred = await result.confirm(code);
        await _ensureProfile(cred.user!, fallbackName: 'Phone User');
      });
      return;
    }
    await _auth.verifyPhoneNumber(
      phoneNumber: phoneNumber,
      verificationCompleted: (credential) async {
        final cred = await _auth.signInWithCredential(credential);
        await _ensureProfile(cred.user!, fallbackName: 'Phone User');
      },
      verificationFailed: (e) => onError(e.message ?? 'Failed to send OTP'),
      codeSent: (verificationId, _) {
        onCodeSent((code) async {
          final credential = PhoneAuthProvider.credential(
            verificationId: verificationId,
            smsCode: code,
          );
          final cred = await _auth.signInWithCredential(credential);
          await _ensureProfile(cred.user!, fallbackName: 'Phone User');
        });
      },
      codeAutoRetrievalTimeout: (_) {},
    );
  }

  Future<void> _ensureProfile(User u, {required String fallbackName}) async {
    final ref = Db.users.doc(u.uid);
    final snap = await ref.get();
    if (snap.exists) return;
    await ref.set({
      'uid': u.uid,
      'email': u.email ?? '',
      'name': u.displayName ?? fallbackName,
      'role': isAdminEmail(u.email) ? 'admin' : 'customer',
      'createdAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> signOut() => _auth.signOut();

  // ---- Profile updates ---------------------------------------------------

  Future<void> updateProfile(Map<String, dynamic> data) async {
    final uid = user?.uid;
    if (uid == null) return;
    await Db.users.doc(uid).update(data);
  }

  @override
  void dispose() {
    _authSub.cancel();
    _profileSub?.cancel();
    super.dispose();
  }
}
