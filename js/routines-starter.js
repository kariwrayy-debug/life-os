// Practical starter Cleaning/Maintenance tasks & Life Routines so you can see the whole system in action right away.
// Edit, reschedule, or delete any item anytime!

export const STARTER_CLEAN_TASKS = [
  // Daily quick resets
  { name: "Wipe kitchen counters & stove", zone: "Kitchen", level: "Quick", kind: "clean", frequency: "interval:1", assignedTo: "Me" },
  { name: "10-minute living room tidy", zone: "Living Room", level: "Quick", kind: "clean", frequency: "interval:1", assignedTo: "Me" },

  // Weekly rhythm (spread out so no single day feels overwhelming!)
  { name: "Vacuum main floors", zone: "Floors", level: "Medium", kind: "clean", frequency: "weekly:1,4", assignedTo: "Me" },
  { name: "Mop kitchen & dining floor", zone: "Kitchen", level: "Medium", kind: "clean", frequency: "weekly:1", assignedTo: "Me" },
  { name: "Laundry catch-up (wash & fold)", zone: "Laundry", level: "Medium", kind: "clean", frequency: "weekly:2,5", assignedTo: "Me" },
  { name: "Take out trash & recycling", zone: "Kitchen", level: "Quick", kind: "clean", frequency: "weekly:1,4", assignedTo: "Me" },
  { name: "Wipe dust & surfaces", zone: "Living Room", level: "Quick", kind: "clean", frequency: "weekly:3", assignedTo: "Me" },
  { name: "Scrub toilets & sinks", zone: "Bathrooms", level: "Medium", kind: "clean", frequency: "weekly:5", assignedTo: "Me" },
  { name: "Wipe mirrors & bathroom counters", zone: "Bathrooms", level: "Quick", kind: "clean", frequency: "weekly:5", assignedTo: "Me" },
  { name: "Wash bed sheets", zone: "Bedrooms", level: "Medium", kind: "clean", frequency: "weekly:0", assignedTo: "Me" },

  // Bi-weekly / Monthly / Home Maintenance
  { name: "Wash bath mats & towels", zone: "Bathrooms", level: "Quick", kind: "clean", frequency: "interval:14", assignedTo: "Me" },
  { name: "Clean out fridge & check expired food", zone: "Kitchen", level: "Deep", kind: "clean", frequency: "monthly:1:0", assignedTo: "Me" },
  { name: "Run dishwasher & washer clean cycle", zone: "Kitchen", level: "Quick", kind: "maint", frequency: "monthly:1:6", assignedTo: "Me" },
  { name: "Replace HVAC air filter", zone: "Home", level: "Quick", kind: "maint", frequency: "interval:90", assignedTo: "Me" },
  { name: "Change fridge water filter", zone: "Kitchen", level: "Quick", kind: "maint", frequency: "interval:180", assignedTo: "Me" },
  { name: "Test smoke & CO detectors", zone: "Home", level: "Quick", kind: "maint", frequency: "interval:180", assignedTo: "Me" }
];

export const STARTER_LIFE_ROUTINES = [
  // Daily anchors
  { name: "Make bed & open blinds", category: "Morning", frequency: "interval:1", time: "07:00", assignedTo: "Me" },
  { name: "Vitamins & meds", category: "Health", frequency: "interval:1", time: "08:00", assignedTo: "Me" },
  { name: "Quick check: today's meals & tasks", category: "Planning", frequency: "interval:1", time: "08:30", assignedTo: "Me" },
  { name: "Evening reset (dishes & tomorrow clothes)", category: "Evening", frequency: "interval:1", time: "20:30", assignedTo: "Me" },

  // Weekly anchors
  { name: "Meal plan & grocery check", category: "Planning", frequency: "weekly:0", time: "15:00", assignedTo: "Me" },
  { name: "School / bag prep for the week", category: "Kids", frequency: "weekly:0", time: "18:00", assignedTo: "Me" },
  { name: "Mid-week walk or stretch", category: "Health", frequency: "weekly:3", time: "", assignedTo: "Me" },
  { name: "Check bills & budget", category: "Admin", frequency: "weekly:5", time: "", assignedTo: "Me" },

  // Monthly anchor
  { name: "Review appointments & subscriptions", category: "Admin", frequency: "monthly:1:6", time: "", assignedTo: "Me" }
];
