/// Business constants shared across the app (ported from `src/constants.ts`).
library;

/// Emails that are automatically promoted to the `admin` role.
const adminEmails = {'sanketsaurabh9@gmail.com'};

/// Max distance (km) between a customer and a provider for matching.
const matchRadiusKm = 3.0;

/// Pending requests older than this are auto-cancelled.
const pendingTimeout = Duration(minutes: 30);

/// Default visiting charge when a template does not define one.
const defaultVisitingCharge = 150;

const fallbackCategories = [
  'Plumbing',
  'Electrical',
  'Cleaning',
  'Tutoring',
  'General',
];

const Map<String, List<String>> subCategories = {
  'Plumbing': [
    'Leak Repair',
    'Pipe Installation',
    'Drain Cleaning',
    'Water Heater Service',
    'Emergency Plumbing',
    'Pipes & Drains',
  ],
  'Electrical': [
    'Wiring',
    'Lighting Installation',
    'Panel Upgrade',
    'Appliance Repair',
    'Electrical Inspection',
    'Lighting',
    'Appliances',
  ],
  'Cleaning': [
    'Deep Cleaning',
    'Regular Maintenance',
    'Move-in/Move-out',
    'Window Cleaning',
    'Carpet Cleaning',
  ],
  'Tutoring': [
    'Mathematics',
    'Science',
    'English',
    'History',
    'Computer Science',
    'Music',
    'Languages',
  ],
  'Home Maintenance': [
    'Cooling Systems',
    'General Repairs',
    'Roofing',
    'Flooring',
  ],
  'Carpentry': [
    'Furniture Repair',
    'Cabinet Installation',
    'Door/Window Repair',
    'Deck Building',
  ],
  'Painting': [
    'Interior Painting',
    'Exterior Painting',
    'Wall Texturing',
    'Wallpaper Removal',
  ],
  'Gardening': [
    'Lawn Mowing',
    'Hedge Trimming',
    'Garden Design',
    'Pest Control',
  ],
  'Moving': [
    'Local Moving',
    'Packing Service',
    'Furniture Moving',
    'Heavy Lifting',
  ],
  'Beauty': [
    'Hair Styling',
    'Makeup Artist',
    'Manicure/Pedicure',
    'Massage Therapy',
  ],
  'Tech Support': [
    'Computer Repair',
    'Network Setup',
    'Software Install',
    'Device Setup',
  ],
  'General': [
    'Handyman',
    'Furniture Assembly',
    'Painting',
    'Gardening',
    'Moving Help',
  ],
};
