import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:fl_chart/fl_chart.dart';
import 'package:material_ui/material_ui.dart';

import '../core/constants.dart';
import '../core/theme.dart';
import '../core/utils.dart';
import '../models/booking.dart';
import '../models/service.dart';
import '../models/user_profile.dart';
import '../services/db.dart';
import '../widgets/common.dart';

/// Admin control panel: overview, service templates, categories and users
/// (port of `AdminDashboard.tsx`).
class AdminDashboardScreen extends StatefulWidget {
  const AdminDashboardScreen({super.key});

  @override
  State<AdminDashboardScreen> createState() => _AdminDashboardScreenState();
}

class _AdminDashboardScreenState extends State<AdminDashboardScreen> {
  final _subs = <StreamSubscription<Object?>>[];
  List<UserProfile> _users = [];
  List<ServiceTemplate> _templates = [];
  List<Booking> _bookings = [];
  List<Category> _categories = [];
  String _roleFilter = 'all';
  String _statusFilter = 'all';

  @override
  void initState() {
    super.initState();
    _subs.add(
      Db.users.snapshots().listen(
        (s) =>
            setState(() => _users = s.docs.map(UserProfile.fromDoc).toList()),
      ),
    );
    _subs.add(
      Db.templates.snapshots().listen(
        (s) => setState(
          () => _templates = s.docs.map(ServiceTemplate.fromDoc).toList(),
        ),
      ),
    );
    _subs.add(
      Db.bookings.snapshots().listen(
        (s) => setState(() => _bookings = s.docs.map(Booking.fromDoc).toList()),
      ),
    );
    _subs.add(
      Db.categories.snapshots().listen(
        (s) =>
            setState(() => _categories = s.docs.map(Category.fromDoc).toList()),
      ),
    );
  }

  @override
  void dispose() {
    for (final s in _subs) {
      s.cancel();
    }
    super.dispose();
  }

  Future<void> _act(Future<void> Function() f, String ok) async {
    try {
      await f();
      if (mounted) toast(context, ok);
    } catch (e) {
      if (mounted) toast(context, errorText(e), error: true);
    }
  }

  Future<void> _seedCategories() => _act(() async {
    const cats = [
      {'name': 'Plumbing', 'icon': 'Droplets'},
      {'name': 'Electrical', 'icon': 'Zap'},
      {'name': 'Cleaning', 'icon': 'Brush'},
      {'name': 'Tutoring', 'icon': 'GraduationCap'},
      {'name': 'General', 'icon': 'Hammer'},
    ];
    for (final c in cats) {
      await Db.categories.add(c);
    }
  }, 'Categories seeded successfully!');

  Future<void> _seedTemplates() => _act(() async {
    const items = [
      ServiceTemplate(
        id: '',
        name: 'Bulb Fixing',
        category: 'Electrical',
        subCategory: 'Lighting',
        basePrice: 300,
        baseVisitingCharge: 150,
        description: 'Professional bulb fixing and lighting check.',
      ),
      ServiceTemplate(
        id: '',
        name: 'Fan Repair',
        category: 'Electrical',
        subCategory: 'Appliances',
        basePrice: 500,
        baseVisitingCharge: 150,
        description: 'Expert fan repair and maintenance.',
      ),
      ServiceTemplate(
        id: '',
        name: 'Plumbing Leak Fix',
        category: 'Plumbing',
        subCategory: 'Pipes & Drains',
        basePrice: 600,
        baseVisitingCharge: 200,
        description: 'Fixing all types of plumbing leaks.',
      ),
      ServiceTemplate(
        id: '',
        name: 'AC Servicing',
        category: 'Home Maintenance',
        subCategory: 'Cooling Systems',
        basePrice: 1200,
        baseVisitingCharge: 300,
        description: 'Complete AC servicing and gas refilling.',
      ),
      ServiceTemplate(
        id: '',
        name: 'Math Tutoring',
        category: 'Tutoring',
        subCategory: 'Mathematics',
        basePrice: 800,
        baseVisitingCharge: 0,
        description: 'Personal math tutoring for all grades.',
      ),
    ];
    for (final t in items) {
      await Db.templates.add({
        ...t.toMap(),
        'createdAt': FieldValue.serverTimestamp(),
      });
    }
  }, 'Service templates seeded successfully!');

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return DefaultTabController(
      length: 4,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Admin Control Panel',
                        style: t.textTheme.headlineSmall?.copyWith(
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      Text(
                        'Global overview and system management.',
                        style: t.textTheme.bodyMedium?.copyWith(
                          color: t.colorScheme.outline,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const TabBar(
            isScrollable: true,
            tabAlignment: TabAlignment.start,
            tabs: [
              Tab(text: 'Overview'),
              Tab(text: 'Templates'),
              Tab(text: 'Categories'),
              Tab(text: 'Users'),
            ],
          ),
          Expanded(
            child: TabBarView(
              children: [
                _overview(),
                _templatesTab(),
                _categoriesTab(),
                _usersTab(),
              ],
            ),
          ),
        ],
      ),
    );
  }

  // ---- Overview -----------------------------------------------------------

  Widget _overview() {
    final t = Theme.of(context);
    final customers = _users.where((u) => u.role == UserRole.customer).length;
    final providers = _users.where((u) => u.role == UserRole.provider).length;
    final admins = _users.where((u) => u.role == UserRole.admin).length;

    // Bookings per weekday over the last 7 days.
    final today = DateTime.now();
    final days = List.generate(
      7,
      (i) => DateTime(
        today.year,
        today.month,
        today.day,
      ).subtract(Duration(days: 6 - i)),
    );
    final perDay = [
      for (final d in days)
        _bookings.where((b) {
          final ts = b.timestamp;
          return ts != null &&
              ts.year == d.year &&
              ts.month == d.month &&
              ts.day == d.day;
        }).length,
    ];
    final maxY = (perDay.fold<int>(0, (a, b) => a > b ? a : b) + 2).toDouble();
    const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 10,
          crossAxisSpacing: 10,
          childAspectRatio: 1.5,
          children: [
            StatCard(
              label: 'Total Users',
              value: '${_users.length}',
              icon: Icons.people_outline,
              caption: 'C: $customers  P: $providers',
            ),
            StatCard(
              label: 'Templates',
              value: '${_templates.length}',
              icon: Icons.work_outline,
              caption: 'Global definitions',
            ),
            StatCard(
              label: 'Total Bookings',
              value: '${_bookings.length}',
              icon: Icons.credit_card,
              caption: 'Transactions processed',
            ),
            StatCard(
              label: 'Categories',
              value: '${_categories.length}',
              icon: Icons.category_outlined,
            ),
          ],
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'System Seeding',
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
                const Text(
                  'Populate database with default categories and sample service templates.',
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _seedCategories,
                        icon: const Icon(Icons.storage),
                        label: const Text('Seed Categories'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _seedTemplates,
                        icon: const Icon(Icons.work_outline),
                        label: const Text('Seed Templates'),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Booking Trends (last 7 days)',
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 16),
                SizedBox(
                  height: 200,
                  child: BarChart(
                    BarChartData(
                      maxY: maxY,
                      gridData: const FlGridData(drawVerticalLine: false),
                      borderData: FlBorderData(show: false),
                      titlesData: FlTitlesData(
                        topTitles: const AxisTitles(),
                        rightTitles: const AxisTitles(),
                        leftTitles: const AxisTitles(
                          sideTitles: SideTitles(
                            showTitles: true,
                            reservedSize: 28,
                          ),
                        ),
                        bottomTitles: AxisTitles(
                          sideTitles: SideTitles(
                            showTitles: true,
                            getTitlesWidget: (v, _) => Text(
                              weekday[days[v.toInt()].weekday - 1],
                              style: t.textTheme.labelSmall,
                            ),
                          ),
                        ),
                      ),
                      barGroups: [
                        for (var i = 0; i < 7; i++)
                          BarChartGroupData(
                            x: i,
                            barRods: [
                              BarChartRodData(
                                toY: perDay[i].toDouble(),
                                color: brandOrange,
                                width: 18,
                                borderRadius: const BorderRadius.vertical(
                                  top: Radius.circular(4),
                                ),
                              ),
                            ],
                          ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'User Distribution',
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                SizedBox(
                  height: 180,
                  child: _users.isEmpty
                      ? const Center(child: Text('No users yet'))
                      : PieChart(
                          PieChartData(
                            centerSpaceRadius: 50,
                            sectionsSpace: 4,
                            sections: [
                              PieChartSectionData(
                                value: customers.toDouble(),
                                color: brandOrange,
                                title: '',
                                radius: 24,
                              ),
                              PieChartSectionData(
                                value: providers.toDouble(),
                                color: brandInk,
                                title: '',
                                radius: 24,
                              ),
                              PieChartSectionData(
                                value: admins.toDouble(),
                                color: Colors.grey,
                                title: '',
                                radius: 24,
                              ),
                            ],
                          ),
                        ),
                ),
                Wrap(
                  spacing: 16,
                  children: [
                    _legend(brandOrange, 'Customers: $customers'),
                    _legend(brandInk, 'Providers: $providers'),
                    _legend(Colors.grey, 'Admins: $admins'),
                  ],
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _legend(Color c, String label) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Container(
        width: 10,
        height: 10,
        decoration: BoxDecoration(color: c, shape: BoxShape.circle),
      ),
      const SizedBox(width: 6),
      Text(label),
    ],
  );

  // ---- Templates ----------------------------------------------------------

  Widget _templatesTab() => Scaffold(
    floatingActionButton: FloatingActionButton.extended(
      heroTag: 'tpl',
      onPressed: () => _templateForm(),
      icon: const Icon(Icons.add),
      label: const Text('Add Template'),
    ),
    body: _templates.isEmpty
        ? EmptyState(
            icon: Icons.work_off_outlined,
            title: 'No templates yet',
            action: OutlinedButton(
              onPressed: _seedTemplates,
              child: const Text('Seed Templates'),
            ),
          )
        : ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
            children: [
              for (final tpl in _templates) ...[
                Card(
                  child: ListTile(
                    leading: CircleAvatar(
                      backgroundColor: brandOrange.withValues(alpha: 0.12),
                      child: Icon(
                        categoryIcon(tpl.category),
                        color: brandOrange,
                      ),
                    ),
                    title: Text(
                      tpl.name,
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    subtitle: Text(
                      '${tpl.category}${tpl.subCategory?.isNotEmpty == true ? ' • ${tpl.subCategory}' : ''}\n'
                      '${rupees(tpl.basePrice)} + ${rupees(tpl.baseVisitingCharge ?? 0)} visit',
                    ),
                    isThreeLine: true,
                    trailing: PopupMenuButton<String>(
                      onSelected: (v) {
                        if (v == 'edit') _templateForm(tpl);
                        if (v == 'delete') {
                          _act(
                            () => Db.templates.doc(tpl.id).delete(),
                            'Template deleted',
                          );
                        }
                      },
                      itemBuilder: (_) => const [
                        PopupMenuItem(value: 'edit', child: Text('Edit')),
                        PopupMenuItem(value: 'delete', child: Text('Delete')),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 8),
              ],
            ],
          ),
  );

  Future<void> _templateForm([ServiceTemplate? editing]) async {
    final name = TextEditingController(text: editing?.name ?? '');
    final price = TextEditingController(
      text: editing?.basePrice.toString() ?? '',
    );
    final visiting = TextEditingController(
      text: (editing?.baseVisitingCharge ?? defaultVisitingCharge).toString(),
    );
    final desc = TextEditingController(text: editing?.description ?? '');
    String? category = editing?.category;
    String? sub = editing?.subCategory;
    final cats = {
      ..._categories.map((c) => c.name),
      ...subCategories.keys,
    }.toList();

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(
            20,
            0,
            20,
            20 + MediaQuery.viewInsetsOf(ctx).bottom,
          ),
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  editing != null ? 'Edit Template' : 'Add New Template',
                  style: Theme.of(ctx).textTheme.titleLarge
                      ?.copyWith(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: name,
                  decoration: const InputDecoration(labelText: 'Service Name'),
                ),
                const SizedBox(height: 12),
                LabeledDropdown<String>(
                  label: 'Category',
                  value: category,
                  items: [for (final c in cats) (c, c)],
                  onChanged: (v) => setSheet(() {
                    category = v;
                    sub = null;
                  }),
                ),
                const SizedBox(height: 12),
                LabeledDropdown<String>(
                  label: 'Sub-category',
                  value: sub ?? '',
                  items: [
                    ('', 'None'),
                    for (final s in subCategories[category] ?? const <String>[])
                      (s, s),
                  ],
                  onChanged: (v) => setSheet(() => sub = v),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: price,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: 'Base Price (₹)',
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: visiting,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: 'Base Visiting (₹)',
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: desc,
                  maxLines: 3,
                  decoration: const InputDecoration(labelText: 'Description'),
                ),
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: () {
                    final p = num.tryParse(price.text),
                        v = num.tryParse(visiting.text);
                    if (name.text.trim().isEmpty ||
                        category == null ||
                        p == null) {
                      toast(
                        ctx,
                        'Name, category and price are required',
                        error: true,
                      );
                      return;
                    }
                    final data = {
                      'name': name.text.trim(),
                      'category': category,
                      'subCategory': sub ?? '',
                      'basePrice': p,
                      'baseVisitingCharge': v ?? 0,
                      'description': desc.text.trim(),
                    };
                    Navigator.pop(ctx);
                    _act(
                      () => editing != null
                          ? Db.templates.doc(editing.id).update(data)
                          : Db.templates.add({
                              ...data,
                              'createdAt': FieldValue.serverTimestamp(),
                            }),
                      editing != null ? 'Template updated' : 'Template added',
                    );
                  },
                  child: Text(
                    editing != null ? 'Update Template' : 'Create Template',
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    for (final c in [name, price, visiting, desc]) {
      c.dispose();
    }
  }

  // ---- Categories ---------------------------------------------------------

  Widget _categoriesTab() => Scaffold(
    floatingActionButton: FloatingActionButton.extended(
      heroTag: 'cat',
      onPressed: _addCategory,
      icon: const Icon(Icons.add),
      label: const Text('Add Category'),
    ),
    body: _categories.isEmpty
        ? EmptyState(
            icon: Icons.category_outlined,
            title: 'No categories yet',
            action: OutlinedButton(
              onPressed: _seedCategories,
              child: const Text('Seed Categories'),
            ),
          )
        : ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
            children: [
              for (final c in _categories)
                Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    leading: Icon(categoryIcon(c.name), color: brandOrange),
                    title: Text(
                      c.name,
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    subtitle: Text(
                      '${_templates.where((t) => t.category == c.name).length} templates',
                    ),
                    trailing: IconButton(
                      icon: const Icon(Icons.delete_outline),
                      onPressed: () async {
                        final ok = await showDialog<bool>(
                          context: context,
                          builder: (ctx) => AlertDialog(
                            title: const Text('Delete Category'),
                            content: Text(
                              'Delete "${c.name}"? Services that use it are not changed.',
                            ),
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
                        if (ok == true) {
                          await _act(
                            () => Db.categories.doc(c.id).delete(),
                            'Category deleted',
                          );
                        }
                      },
                    ),
                  ),
                ),
            ],
          ),
  );

  Future<void> _addCategory() async {
    final ctrl = TextEditingController();
    final name = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add New Category'),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          decoration: const InputDecoration(labelText: 'Category Name'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text.trim()),
            child: const Text('Add'),
          ),
        ],
      ),
    );
    ctrl.dispose();
    if (name == null || name.isEmpty) return;
    await _act(
      () => Db.categories.add({'name': name, 'icon': 'Hammer'}),
      'Category added',
    );
  }

  // ---- Users --------------------------------------------------------------

  Widget _usersTab() {
    final list = _users.where((u) {
      final roleOk = _roleFilter == 'all' || u.role?.name == _roleFilter;
      final statusOk =
          _statusFilter == 'all' ||
          (_statusFilter == 'active' ? u.active == true : u.active != true);
      return roleOk && statusOk;
    }).toList();
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          children: [
            Expanded(
              child: LabeledDropdown<String>(
                label: 'Role',
                value: _roleFilter,
                items: const [
                  ('all', 'All Roles'),
                  ('customer', 'Customers'),
                  ('provider', 'Providers'),
                  ('admin', 'Admins'),
                ],
                onChanged: (v) => setState(() => _roleFilter = v ?? 'all'),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: LabeledDropdown<String>(
                label: 'Status',
                value: _statusFilter,
                items: const [
                  ('all', 'All Status'),
                  ('active', 'Active'),
                  ('inactive', 'Inactive'),
                ],
                onChanged: (v) => setState(() => _statusFilter = v ?? 'all'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        for (final u in list)
          Card(
            margin: const EdgeInsets.only(bottom: 8),
            child: ListTile(
              leading: CircleAvatar(child: Text(u.initial)),
              title: Text(
                u.name ?? 'Anonymous',
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              subtitle: Text(u.email),
              trailing: Pill((u.role?.name ?? '-').toUpperCase()),
              onTap: () => _showUser(u),
            ),
          ),
        if (list.isEmpty)
          const EmptyState(
            icon: Icons.person_off_outlined,
            title: 'No users match these filters',
          ),
      ],
    );
  }

  void _showUser(UserProfile u) => showDialog<void>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('User Profile'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: CircleAvatar(child: Text(u.initial)),
            title: Text(
              u.name ?? 'Anonymous',
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
            subtitle: Text(u.email),
          ),
          Text('Role: ${u.role?.name ?? '-'}'),
          Text('Status: ${u.active == true ? 'Active' : 'Inactive'}'),
          Text('User ID: ${u.uid}'),
          if (u.location != null) Text('Address: ${u.location!.address}'),
          if (u.createdAt != null) Text('Joined: ${formatDate(u.createdAt)}'),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(ctx),
          child: const Text('Close'),
        ),
      ],
    ),
  );
}
