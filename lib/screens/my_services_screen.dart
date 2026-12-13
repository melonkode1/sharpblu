import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/constants.dart';
import '../core/theme.dart';
import '../core/utils.dart';
import '../models/service.dart';
import '../services/auth_service.dart';
import '../services/db.dart';
import '../widgets/common.dart';

/// Provider's own service listings (port of `MyServices.tsx`).
class MyServicesScreen extends StatefulWidget {
  const MyServicesScreen({super.key});

  @override
  State<MyServicesScreen> createState() => _MyServicesScreenState();
}

class _MyServicesScreenState extends State<MyServicesScreen> {
  final _subs = <StreamSubscription<Object?>>[];
  List<ProviderService> _services = [];
  List<Category> _categories = [];
  List<ServiceTemplate> _templates = [];
  String _catFilter = 'all';
  final _search = TextEditingController();

  @override
  void initState() {
    super.initState();
    final uid = context.read<AuthService>().profile!.uid;
    _subs.add(
      Db.services
          .where('providerId', isEqualTo: uid)
          .snapshots()
          .listen(
            (s) => setState(
              () => _services = s.docs.map(ProviderService.fromDoc).toList(),
            ),
          ),
    );
    _subs.add(
      Db.categories.snapshots().listen(
        (s) =>
            setState(() => _categories = s.docs.map(Category.fromDoc).toList()),
      ),
    );
    _subs.add(
      Db.templates.snapshots().listen(
        (s) => setState(
          () => _templates = s.docs.map(ServiceTemplate.fromDoc).toList(),
        ),
      ),
    );
    _search.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    for (final s in _subs) {
      s.cancel();
    }
    _search.dispose();
    super.dispose();
  }

  Future<void> _delete(ProviderService s) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete service?'),
        content: Text('Are you sure you want to delete "${s.name}"?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await Db.services.doc(s.id).update({'active': false, 'deleted': true});
      if (mounted) toast(context, 'Service deleted successfully!');
    } catch (_) {
      if (mounted) toast(context, 'Failed to delete service', error: true);
    }
  }

  void _openForm([ProviderService? editing]) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _ServiceForm(
        editing: editing,
        categories: _categories.isEmpty
            ? fallbackCategories
            : _categories.map((c) => c.name).toList(),
        templates: _templates,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final q = _search.text.toLowerCase();
    final visible = _services.where((s) => !s.deleted).toList();
    final cats = visible.map((s) => s.category).toSet().toList();
    final list = visible
        .where((s) => _catFilter == 'all' || s.category == _catFilter)
        .where(
          (s) =>
              s.name.toLowerCase().contains(q) ||
              s.category.toLowerCase().contains(q),
        )
        .toList();

    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _openForm,
        icon: const Icon(Icons.add),
        label: const Text('Add Service'),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
        children: [
          Text(
            'My Services',
            style: t.textTheme.headlineSmall?.copyWith(
              fontWeight: FontWeight.w900,
            ),
          ),
          Text(
            'Manage the services you offer to customers.',
            style: t.textTheme.bodyMedium?.copyWith(
              color: t.colorScheme.outline,
            ),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _search,
            decoration: const InputDecoration(
              prefixIcon: Icon(Icons.search),
              hintText: 'Search your services...',
            ),
          ),
          const SizedBox(height: 12),
          LabeledDropdown<String>(
            label: 'Category',
            value: _catFilter,
            items: [('all', 'All Categories'), for (final c in cats) (c, c)],
            onChanged: (v) => setState(() => _catFilter = v ?? 'all'),
          ),
          const SizedBox(height: 16),
          if (list.isEmpty)
            const EmptyState(
              icon: Icons.work_off_outlined,
              title: 'No services yet',
              message: 'Add a service so nearby customers can book you.',
            )
          else
            for (final s in list) ...[
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Pill(s.category.toUpperCase()),
                          const SizedBox(width: 6),
                          Pill(
                            s.active ? 'ACTIVE' : 'INACTIVE',
                            background: s.active ? brandOrange : null,
                            foreground: s.active ? Colors.white : null,
                          ),
                          const Spacer(),
                          IconButton(
                            icon: const Icon(Icons.edit_outlined),
                            onPressed: () => _openForm(s),
                          ),
                          IconButton(
                            icon: const Icon(Icons.delete_outline),
                            onPressed: () => _delete(s),
                          ),
                        ],
                      ),
                      Text(
                        s.name,
                        style: t.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      Text(
                        s.description ?? s.subCategory ?? s.category,
                        style: t.textTheme.bodySmall,
                        maxLines: 2,
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              'Base ${rupees(s.price)}/hr',
                              style: const TextStyle(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                          Text(
                            'Visit ${rupees(s.visitingCharge ?? defaultVisitingCharge)}',
                          ),
                          const SizedBox(width: 12),
                          Text('${s.radius} km'),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 10),
            ],
        ],
      ),
    );
  }
}

class _ServiceForm extends StatefulWidget {
  const _ServiceForm({
    this.editing,
    required this.categories,
    required this.templates,
  });
  final ProviderService? editing;
  final List<String> categories;
  final List<ServiceTemplate> templates;

  @override
  State<_ServiceForm> createState() => _ServiceFormState();
}

class _ServiceFormState extends State<_ServiceForm> {
  late String? _category = widget.editing?.category;
  late String? _sub = widget.editing?.subCategory;
  late String? _name = widget.editing?.name;
  late final _price = TextEditingController(
    text: widget.editing?.price.toString() ?? '',
  );
  late final _visiting = TextEditingController(
    text: (widget.editing?.visitingCharge ?? defaultVisitingCharge).toString(),
  );
  late final _radius = TextEditingController(
    text: widget.editing?.radius.toString() ?? '10',
  );
  late String _desc = widget.editing?.description ?? '';
  bool _saving = false;

  @override
  void dispose() {
    _price.dispose();
    _visiting.dispose();
    _radius.dispose();
    super.dispose();
  }

  List<ServiceTemplate> get _matching => widget.templates
      .where(
        (t) =>
            t.category == _category &&
            (_sub == null || _sub!.isEmpty || t.subCategory == _sub),
      )
      .toList();

  void _pickTemplate(String? name) {
    setState(() => _name = name);
    final tpl = widget.templates.where((t) => t.name == name).firstOrNull;
    if (tpl != null) {
      _price.text = tpl.basePrice.toString();
      _visiting.text = (tpl.baseVisitingCharge ?? defaultVisitingCharge)
          .toString();
      _desc = tpl.description ?? '';
    }
  }

  Future<void> _save() async {
    final profile = context.read<AuthService>().profile!;
    final price = num.tryParse(_price.text),
        visiting = num.tryParse(_visiting.text),
        radius = num.tryParse(_radius.text);
    if (_category == null ||
        _name == null ||
        price == null ||
        visiting == null ||
        radius == null) {
      toast(context, 'Please fill in all fields', error: true);
      return;
    }
    setState(() => _saving = true);
    final data = {
      'name': _name,
      'category': _category,
      'subCategory': _sub ?? '',
      'price': price,
      'radius': radius,
      'visitingCharge': visiting,
      'description': _desc,
    };
    try {
      if (widget.editing != null) {
        await Db.services.doc(widget.editing!.id).update(data);
      } else {
        await Db.services.add({
          ...data,
          'providerId': profile.uid,
          'providerName': profile.displayName,
          'active': profile.active ?? true,
          'createdAt': FieldValue.serverTimestamp(),
        });
      }
      if (!mounted) return;
      Navigator.pop(context);
      toast(
        context,
        widget.editing != null
            ? 'Service updated successfully!'
            : 'Service added successfully!',
      );
    } catch (_) {
      if (mounted) toast(context, 'Failed to save service', error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final subs = subCategories[_category] ?? const <String>[];
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        0,
        20,
        20 + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              widget.editing != null ? 'Edit Service' : 'Add a New Service',
              style: Theme.of(context).textTheme.titleLarge
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 16),
            LabeledDropdown<String>(
              label: 'Category',
              value: _category,
              items: [for (final c in widget.categories) (c, c)],
              onChanged: (v) => setState(() {
                _category = v;
                _sub = null;
                _name = null;
              }),
            ),
            if (_category != null && subs.isNotEmpty) ...[
              const SizedBox(height: 12),
              LabeledDropdown<String>(
                label: 'Sub-category',
                value: _sub,
                items: [for (final s in subs) (s, s)],
                onChanged: (v) => setState(() {
                  _sub = v;
                  _name = null;
                }),
              ),
            ],
            const SizedBox(height: 12),
            if (_matching.isEmpty && _category != null)
              const Text(
                'No templates found for this selection. Ask an admin to add one.',
              )
            else
              LabeledDropdown<String>(
                label: 'Service Name',
                value: _name,
                items: [for (final t in _matching) (t.name, t.name)],
                onChanged: _pickTemplate,
              ),
            if (_desc.isNotEmpty) ...[
              const SizedBox(height: 12),
              Text(_desc, style: Theme.of(context).textTheme.bodySmall),
            ],
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _price,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Price/hr (₹)',
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: _visiting,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Visiting (₹)',
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: _radius,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Radius (km)'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 20),
            FilledButton(
              onPressed: _saving ? null : _save,
              child: Text(
                widget.editing != null ? 'Update Service' : 'Create Service',
              ),
            ),
          ],
        ),
      ),
    );
  }
}
