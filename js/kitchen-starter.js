// Starter Pantry & Recipes so Kari can test the live Pantry <-> Recipes <-> Plan <-> Shop loop in 1 tap.
// Mix of In Stock & Out of Stock items immediately demonstrates "Ready Now" vs "Missing 1-2" badges!

export const STARTER_PANTRY = [
  { name: "Spaghetti Pasta", store: "Walmart", stockStatus: "In Stock", shopStatus: "None", type: "Staple" },
  { name: "Marinara Sauce", store: "Costco", stockStatus: "Out of Stock", shopStatus: "List", type: "Staple" },
  { name: "Ground Turkey", store: "Costco", stockStatus: "In Stock", shopStatus: "None", type: "Staple" },
  { name: "Chicken Breast", store: "Costco", stockStatus: "In Stock", shopStatus: "None", type: "Staple" },
  { name: "Flour Tortillas", store: "Walmart", stockStatus: "In Stock", shopStatus: "None", type: "Staple" },
  { name: "Shredded Cheese", store: "Costco", stockStatus: "In Stock", shopStatus: "None", type: "Staple" },
  { name: "Greek Yogurt", store: "Costco", stockStatus: "In Stock", shopStatus: "None", type: "Staple" },
  { name: "Mixed Berries", store: "Costco", stockStatus: "In Stock", shopStatus: "None", type: "Staple" },
  { name: "Honey", store: "Nugget", stockStatus: "In Stock", shopStatus: "None", type: "Staple" },
  { name: "Jasmine Rice", store: "Costco", stockStatus: "In Stock", shopStatus: "None", type: "Staple" },
  { name: "Broccoli", store: "Nugget", stockStatus: "Out of Stock", shopStatus: "None", type: "Staple" },
  { name: "Salmon Fillets", store: "Costco", stockStatus: "In Stock", shopStatus: "None", type: "Staple" },
  { name: "Salsa", store: "Walmart", stockStatus: "In Stock", shopStatus: "None", type: "Staple" },
  { name: "Black Beans", store: "Walmart", stockStatus: "In Stock", shopStatus: "None", type: "Staple" },
  { name: "Olive Oil", store: "Costco", stockStatus: "In Stock", shopStatus: "None", type: "Staple" },
  { name: "Garlic", store: "Nugget", stockStatus: "In Stock", shopStatus: "None", type: "Staple" }
];

export const STARTER_RECIPES = [
  {
    name: "Greek Yogurt Berry Bowl",
    servings: "1",
    calories: "340 kcal",
    protein: "24g",
    tags: ["Quick", "High Protein", "Favorite"],
    ingredients: [
      "1 cup Greek yogurt",
      "1/2 cup mixed berries",
      "1 tbsp honey"
    ],
    instructions: [
      "Scoop Greek yogurt into a bowl.",
      "Top with mixed berries and drizzle with honey."
    ]
  },
  {
    name: "Chicken & Cheese Quesadillas",
    servings: "2",
    calories: "490 kcal",
    protein: "38g",
    tags: ["Quick", "High Protein", "Kid-Friendly"],
    ingredients: [
      "2 flour tortillas",
      "8 oz cooked chicken breast, shredded",
      "1 cup shredded cheese",
      "1/4 cup salsa"
    ],
    instructions: [
      "Heat a non-stick skillet over medium heat.",
      "Layer cheese and shredded chicken on half of each tortilla and fold.",
      "Cook 2-3 minutes per side until golden and melted.",
      "Slice and serve with salsa."
    ]
  },
  {
    name: "Spaghetti & Turkey Marinara",
    servings: "4",
    calories: "540 kcal",
    protein: "34g",
    tags: ["Kid-Friendly", "Favorite"],
    ingredients: [
      "12 oz spaghetti pasta",
      "1 lb ground turkey",
      "1 jar marinara sauce",
      "2 cloves garlic, minced",
      "1 tbsp olive oil"
    ],
    instructions: [
      "Boil spaghetti in salted water according to package directions.",
      "Heat olive oil in a large pan and brown ground turkey with garlic.",
      "Pour in marinara sauce and simmer 8-10 minutes.",
      "Toss pasta with sauce and serve."
    ]
  },
  {
    name: "Taco Rice Bowls",
    servings: "4",
    calories: "520 kcal",
    protein: "36g",
    tags: ["Quick", "High Protein"],
    ingredients: [
      "2 cups jasmine rice, cooked",
      "1 lb ground turkey",
      "1 can black beans, rinsed",
      "1 cup salsa",
      "1 cup shredded cheese"
    ],
    instructions: [
      "Brown ground turkey in a skillet and stir in half the salsa and black beans.",
      "Divide warm jasmine rice into bowls.",
      "Top with turkey mixture, cheese, and extra salsa."
    ]
  },
  {
    name: "Sheet-Pan Salmon & Broccoli",
    servings: "2",
    calories: "510 kcal",
    protein: "40g",
    tags: ["High Protein", "Quick"],
    ingredients: [
      "2 salmon fillets",
      "3 cups broccoli florets",
      "2 tbsp olive oil",
      "2 cloves garlic, minced"
    ],
    instructions: [
      "Preheat oven to 400°F and line a sheet pan.",
      "Toss broccoli with olive oil, garlic, salt, and pepper on one side.",
      "Place salmon fillets on the other side, brush with olive oil and season.",
      "Bake 12-15 minutes until salmon flakes easily."
    ]
  }
];
