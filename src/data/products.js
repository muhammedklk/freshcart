const unsplash = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=82`;
const mealdb = (name) => `https://www.themealdb.com/images/ingredients/${encodeURIComponent(name)}.png`;
const spoon = (slug) => `https://img.spoonacular.com/ingredients_500x500/${slug}`;

export const slugify = (value) =>
  String(value)
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const rawCategories = [
  { id: 'fruits', name: 'Fruits', description: 'Sun-ripened & hand-picked', image: unsplash('photo-1610832958506-aa56368176cf'), icon: 'Apple' },
  { id: 'vegetables', name: 'Vegetables', description: 'Picked at peak freshness', image: unsplash('photo-1566385101042-1a0aa0c1268c'), icon: 'Carrot' },
  { id: 'dairy-eggs', name: 'Dairy & Eggs', description: 'Everyday dairy essentials', image: unsplash('photo-1628088062854-d1870b4553da'), icon: 'Milk' },
  { id: 'bakery', name: 'Bakery', description: 'Warm, wholesome & baked today', image: unsplash('photo-1509440159596-0249088772ff'), icon: 'Croissant' },
  { id: 'meat', name: 'Meat', description: 'Clean cuts, expertly selected', image: unsplash('photo-1607623814075-e51df1bdc82f'), icon: 'Beef' },
  { id: 'seafood', name: 'Seafood', description: 'Fresh catch, simply better', image: unsplash('photo-1565680018434-b513d5e5fd47'), icon: 'Fish' },
  { id: 'snacks', name: 'Snacks', description: 'Small joys for every break', image: unsplash('photo-1566478989037-eec170784d0b'), icon: 'Popcorn' },
  { id: 'beverages', name: 'Beverages', description: 'Sips worth looking forward to', image: unsplash('photo-1513558161293-cdaf765ed2fd'), icon: 'Coffee' },
];

// Each entry: [name, brand, price, unit, rating, description, image, originalPrice?, badge?]
const data = {
  fruits: [
    ['Royal Gala Apples', 'FreshCart Orchard', 189, '1 kg', 4.8, 'Crisp, sweet apples with a bright, juicy bite.', mealdb('Braeburn Apples'), 219, '12% off'],
    ['Kesar Mangoes', 'FreshCart Orchard', 249, '1 kg', 4.9, 'Fragrant, golden mangoes selected for sweetness.', mealdb('Mango'), 299, '17% off'],
    ['Green Seedless Grapes', 'FreshCart Orchard', 119, '500 g', 4.7, 'Cool, crunchy grapes for easy everyday snacking.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bb/Table_grapes_on_white.jpg/960px-Table_grapes_on_white.jpg'],
    ['Cavendish Bananas', 'FreshCart Orchard', 59, '1 dozen', 4.8, 'Naturally sweet bananas, ripened just right.', mealdb('Banana')],
    ['Himalayan Kiwi', 'FreshCart Orchard', 159, '3 pcs', 4.6, 'Tangy green kiwi with a refreshing tropical finish.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d3/Kiwi_aka.jpg/960px-Kiwi_aka.jpg'],
    ['Pomegranate', 'FreshCart Orchard', 139, '500 g', 4.8, 'Ruby-red arils, bright flavour and beautiful crunch.', mealdb('Pomegranate')],
    ['Sweet Lime', 'FreshCart Orchard', 99, '1 kg', 4.7, 'Juicy mosambi, ideal for a fresh morning glass.', mealdb('Lime')],
    ['California Oranges', 'FreshCart Orchard', 179, '1 kg', 4.6, 'Sun-kissed oranges with an uplifting citrus sweetness.', mealdb('Orange')],
    ['Dragon Fruit', 'FreshCart Orchard', 149, '1 pc', 4.5, 'Mildly sweet tropical fruit with a striking pink skin.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1d/Hylocereus_undatus_red_pitahaya.jpg/960px-Hylocereus_undatus_red_pitahaya.jpg'],
    ['Papaya Solo', 'FreshCart Orchard', 89, '1 pc', 4.7, 'Velvety, naturally sweet papaya, ready to slice.', spoon('papaya.jpg')],
  ],
  vegetables: [
    ['Baby Spinach', 'FreshCart Farms', 65, '200 g', 4.8, 'Tender leafy greens, triple-washed and ready to cook.', mealdb('Spinach')],
    ['Red Bell Pepper', 'FreshCart Farms', 99, '250 g', 4.7, 'Crisp, colourful peppers with a gentle natural sweetness.', mealdb('Red Pepper')],
    ['English Cucumber', 'FreshCart Farms', 49, '500 g', 4.6, 'Cool, crunchy cucumbers from trusted local growers.', mealdb('Cucumber')],
    ['Cherry Tomatoes', 'FreshCart Farms', 79, '250 g', 4.8, 'Sweet, bright tomatoes for salads, toast and pasta.', mealdb('Cherry Tomatoes'), 95, '17% off'],
    ['Broccoli Crown', 'FreshCart Farms', 89, '1 pc', 4.7, 'Firm green florets with a fresh, clean finish.', mealdb('Broccoli')],
    ['Rainbow Carrots', 'FreshCart Farms', 69, '500 g', 4.6, 'Colourful carrots, naturally crisp and earthy.', mealdb('Carrots')],
    ['French Beans', 'FreshCart Farms', 59, '250 g', 4.5, 'Tender beans perfect for a quick, bright side.', mealdb('Green Beans')],
    ['Button Mushrooms', 'FreshCart Farms', 79, '200 g', 4.7, 'Smooth, hearty mushrooms picked for easy meals.', mealdb('Mushrooms')],
    ['Baby Potatoes', 'FreshCart Farms', 69, '750 g', 4.6, 'Creamy little potatoes for roasting and curries.', mealdb('Potatoes')],
    ['Purple Cabbage', 'FreshCart Farms', 59, '1 pc', 4.5, 'Crisp, vivid cabbage for slaws and colourful bowls.', mealdb('Red Cabbage')],
  ],
  'dairy-eggs': [
    ['Farm Fresh Whole Milk', 'DairyPure', 72, '1 L', 4.8, 'Creamy, wholesome milk from carefully tended farms.', mealdb('Whole Milk')],
    ['Greek Yogurt Natural', 'Light & Fit', 115, '400 g', 4.8, 'Thick, protein-rich yogurt with a clean, tangy finish.', mealdb('Greek Yogurt')],
    ['Free Range Eggs', 'FreshCart Farms', 149, '12 pcs', 4.9, 'Golden-yolk eggs from free-roaming hens.', mealdb('Eggs'), 169, '12% off'],
    ['Salted Butter', 'Anchor', 125, '200 g', 4.7, 'Rich churned butter with just the right touch of salt.', mealdb('Salted Butter')],
    ['Paneer Cubes', 'Govind', 110, '200 g', 4.7, 'Soft, fresh cottage cheese for curries and grills.', mealdb('Paneer')],
    ['Cheddar Cheese Slices', 'Organic Valley', 145, '200 g', 4.6, 'Creamy cheddar slices for easy sandwiches.', mealdb('Cheddar Cheese')],
    ['Fresh Cream', 'Elmlea', 79, '200 ml', 4.5, 'Velvety fresh cream to finish your favourite dishes.', mealdb('Double Cream')],
    ['Buttermilk Classic', 'FreshCart Dairy', 42, '500 ml', 4.6, 'Cooling, lightly seasoned traditional chaas.', mealdb('Buttermilk')],
    ['Mozzarella Cheese', 'Galbani', 165, '200 g', 4.7, 'Mild, stretchy mozzarella for pizza nights.', mealdb('Mozzarella')],
    ['Vanilla Yogurt', 'Lala', 68, '100 g', 4.5, 'Smooth cultured yogurt with a gentle vanilla note.', mealdb('Yogurt')],
  ],
  bakery: [
    ['Sourdough Country Loaf', 'FreshCart Bakery', 159, '450 g', 4.9, 'Slow-fermented loaf with a caramelised crust and open crumb.', spoon('sourdough-bread.jpg'), 189, '16% off'],
    ['Butter Croissants', 'FreshCart Bakery', 139, '4 pcs', 4.8, 'Buttery, flaky croissants baked fresh each morning.', spoon('croissants.jpg')],
    ['Multigrain Sandwich Bread', 'Brennans', 95, '400 g', 4.7, 'Soft sliced bread packed with hearty grains and seeds.', mealdb('Wholegrain Bread')],
    ['Chocolate Chip Cookies', 'FreshCart Bakery', 119, '180 g', 4.7, 'Crisp-edged cookies with generous dark chocolate chips.', 'https://upload.wikimedia.org/wikipedia/commons/b/b4/Choco_chip_cookie.png'],
    ['Cinnamon Rolls', 'FreshCart Bakery', 149, '4 pcs', 4.8, 'Soft swirls with warm cinnamon and vanilla icing.', spoon('cinnamon-roll.jpg')],
    ['Garlic Focaccia', 'FreshCart Bakery', 129, '250 g', 4.6, 'Olive-oil rich focaccia with roasted garlic and herbs.', spoon('focaccia.jpg')],
    ['Blueberry Muffins', 'FreshCart Bakery', 129, '4 pcs', 4.6, 'Tender muffins dotted with bright berry pockets.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/Muffin_NIH.jpg/960px-Muffin_NIH.jpg'],
    ['Whole Wheat Pita', 'FreshCart Bakery', 89, '6 pcs', 4.5, 'Soft whole-wheat pita, perfect for quick pockets.', mealdb('Pita Bread')],
    ['Brioche Burger Buns', 'FreshCart Bakery', 109, '4 pcs', 4.7, 'Pillowy buttery buns for your best home burgers.', mealdb('Sesame Seed Burger Buns')],
    ['Classic Banana Bread', 'FreshCart Bakery', 149, '300 g', 4.8, 'Moist, fragrant banana loaf made in small batches.', spoon('banana-bread.jpg')],
  ],
  meat: [
    ['Boneless Chicken Breast', 'Foster Farms', 289, '500 g', 4.8, 'Lean, tender chicken breast trimmed by expert butchers.', mealdb('Chicken Breasts')],
    ['Chicken Thigh Fillet', 'FreshCart Butchery', 249, '500 g', 4.7, 'Juicy boneless thigh fillets for quick, flavourful meals.', mealdb('Chicken Thighs')],
    ['Mutton Curry Cut', 'FreshCart Butchery', 549, '500 g', 4.8, 'Carefully cut goat meat with balanced bone-in pieces.', mealdb('Goat Meat')],
    ['Chicken Mince', 'Perdue', 259, '500 g', 4.6, 'Freshly ground chicken, ideal for kebabs and sauces.', 'https://images.openfoodfacts.org/images/products/007/274/506/3282/front_en.45.400.jpg'],
    ['Lamb Chops', 'FreshCart Butchery', 699, '400 g', 4.8, 'Tender, richly flavoured lamb chops for a special dinner.', mealdb('Lamb Loin Chops')],
    ['Smoked Chicken Sausage', 'FreshCart Butchery', 299, '400 g', 4.5, 'Gently smoked chicken sausages with balanced seasoning.', spoon('smoked-sausage.jpg')],
    ['Chicken Drumsticks', 'FreshCart Butchery', 219, '500 g', 4.7, 'Meaty, juicy drumsticks ready for roast or curry.', mealdb('Chicken drumsticks')],
    ['Premium Beef Mince', 'FreshCart Butchery', 459, '500 g', 4.6, 'Freshly ground premium beef for comforting classics.', mealdb('Minced Beef')],
    ['Turkey Breast Slices', 'FreshCart Deli', 389, '250 g', 4.5, 'Lean, delicately seasoned turkey breast slices.', spoon('deli-turkey.jpg')],
    ['Chicken Wings', 'FreshCart Butchery', 199, '500 g', 4.7, 'Plump chicken wings for your favourite marinades.', mealdb('Chicken Wings')],
  ],
  seafood: [
    ['Atlantic Salmon Fillet', 'FreshCart Catch', 799, '300 g', 4.9, 'Rich, buttery salmon fillet, pin-bone removed.', mealdb('Salmon'), 899, '11% off'],
    ['Jumbo Prawns', 'FreshCart Catch', 599, '400 g', 4.8, 'Large cleaned prawns with sweet, firm flesh.', mealdb('Raw King Prawns')],
    ['Basa Fillet', 'FreshCart Catch', 329, '500 g', 4.6, 'Mild, flaky basa fillets for effortless weekday meals.', mealdb('White Fish Fillets')],
    ['Indian Mackerel', 'FreshCart Catch', 249, '500 g', 4.7, 'Freshly cleaned mackerel, richly flavoured and versatile.', mealdb('Mackerel')],
    ['Tuna Steaks', 'FreshCart Catch', 489, '300 g', 4.6, 'Firm tuna steaks for searing, grilling or bowls.', mealdb('Tuna')],
    ['Crab Meat', 'FreshCart Catch', 379, '250 g', 4.5, 'Sweet, ready-picked crab meat for fast coastal cooking.', spoon('crabmeat.jpg')],
    ['Seer Fish Steaks', 'FreshCart Catch', 649, '500 g', 4.8, 'Premium king fish steaks, thick cut and cleaned.', spoon('swordfish.jpg')],
    ['Squid Rings', 'FreshCart Catch', 359, '300 g', 4.5, 'Tender cleaned squid rings, ready to fry or grill.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/62/Frozen_squid_rings.jpg/960px-Frozen_squid_rings.jpg'],
    ['Sardines', 'FreshCart Catch', 189, '500 g', 4.6, 'Fresh ocean sardines, cleaned and packed with care.', mealdb('Sardines')],
    ['Tilapia Fillet', 'FreshCart Catch', 319, '400 g', 4.6, 'Delicate freshwater fillets with a clean, mild taste.', spoon('tilapia-fillet.jpg')],
  ],
  snacks: [
    ['Sea Salt Kettle Chips', 'FreshCart Pantry', 99, '150 g', 4.7, 'Thick-cut potato chips with simple sea salt crunch.', spoon('potato-chips.jpg')],
    ['Roasted Almonds', 'FreshCart Pantry', 249, '200 g', 4.8, 'Slow-roasted whole almonds with a naturally buttery bite.', mealdb('Almonds'), 299, '17% off'],
    ['Dark Chocolate Bites', 'Cadbury', 179, '150 g', 4.7, 'Smooth 70% dark chocolate in snackable little squares.', mealdb('Dark Chocolate')],
    ['Masala Makhana', 'FreshCart Pantry', 129, '100 g', 4.6, 'Air-roasted fox nuts tossed in a bright masala blend.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/Fresh_Lotus_Seed-4049.jpg/960px-Fresh_Lotus_Seed-4049.jpg'],
    ['Trail Mix Berry', 'FreshCart Pantry', 219, '200 g', 4.7, 'Nuts, seeds and tangy dried berries in every handful.', spoon('trail-mix.jpg')],
    ['Classic Hummus', 'Deli Dip', 159, '200 g', 4.7, 'Silky chickpea hummus with extra virgin olive oil.', mealdb('Hummus')],
    ['Cheese Crackers', 'FreshCart Pantry', 89, '150 g', 4.5, 'Oven-baked bite-size crackers with a cheesy finish.', spoon('cheese-crackers.jpg')],
    ['Peanut Butter Granola', 'FreshCart Pantry', 199, '300 g', 4.6, 'Crunchy oats, peanuts and a touch of wildflower honey.', spoon('granola.jpg')],
    ['Wasabi Peas', 'FreshCart Pantry', 119, '120 g', 4.5, 'Crisp green peas with a punchy wasabi kick.', spoon('wasabi-peas.jpg')],
    ['Oat Energy Bars', 'Nature Valley', 149, '6 bars', 4.6, 'Chewy oats and dates for wholesome on-the-go energy.', 'https://images.openfoodfacts.org/images/products/001/600/048/7598/front_en.27.400.jpg'],
  ],
  beverages: [
    ['Cold Brew Coffee', 'FreshCart Roasters', 149, '250 ml', 4.8, 'Slow-steeped single-origin coffee, smooth and bold.', spoon('brewed-coffee.jpg'), 179, '17% off'],
    ['Pressed Orange Juice', 'Simply Orange', 169, '1 L', 4.7, 'No-added-sugar orange juice with sunny citrus flavour.', mealdb('Orange Juice')],
    ['Sparkling Water Lime', 'Franklin & Sons', 69, '330 ml', 4.6, 'Crisp sparkling water lifted with natural lime.', mealdb('Soda Water')],
    ['Kombucha Ginger Lemon', 'Clearly Kombucha', 149, '330 ml', 4.7, 'Bright, lively kombucha with warming ginger notes.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/31/Clearly_Kombucha_Lineup.jpg/960px-Clearly_Kombucha_Lineup.jpg'],
    ['Coconut Water', 'FreshCart Tropics', 89, '500 ml', 4.6, 'Pure tender coconut water, naturally refreshing.', spoon('coconut-water.jpg')],
    ['Masala Chai Blend', 'FreshCart Roasters', 229, '250 g', 4.8, 'Aromatic loose leaf tea with warming Indian spices.', spoon('black-tea-leaves.jpg')],
    ['Oat Milk Barista', 'FreshCart Dairy', 199, '1 L', 4.6, 'Velvety plant-based oat milk made for coffee.', spoon('oat-milk.jpg')],
    ['Mango Smoothie', 'FreshCart Tropics', 129, '300 ml', 4.5, 'Creamy mango smoothie made with real fruit purée.', spoon('mango-nectar.jpg')],
    ['Hibiscus Iced Tea', 'Fuze Tea', 119, '330 ml', 4.5, 'Floral, tart chilled tea with a ruby-red hue.', 'https://images.openfoodfacts.org/images/products/544/900/023/7972/front_fr.30.400.jpg'],
    ['Mineral Water', 'Dasani', 39, '1 L', 4.5, 'Naturally sourced mineral water for every table.', mealdb('Water')],
  ],
};

function buildVariants(unit, price, originalPrice) {
  const match = String(unit).match(/^(\d+(?:\.\d+)?)\s*(g|kg|ml|l|pcs|pc|bars|dozen)$/i);
  if (!match) {
    return [{ label: unit, unit, price, originalPrice: originalPrice || null }];
  }
  const amount = Number(match[1]);
  const suffix = match[2];
  const lower = suffix.toLowerCase();

  if (lower === 'kg' && amount === 1) {
    return [
      { label: '500 g', unit: '500 g', price: Math.round(price * 0.54), originalPrice: originalPrice ? Math.round(originalPrice * 0.54) : null },
      { label: '1 kg', unit: '1 kg', price, originalPrice: originalPrice || null },
      { label: '2 kg', unit: '2 kg', price: Math.round(price * 1.9), originalPrice: originalPrice ? Math.round(originalPrice * 1.9) : null },
    ];
  }
  if ((lower === 'g' || lower === 'ml') && amount >= 200) {
    const doubleUnit = amount * 2 >= 1000 ? `${(amount * 2) / 1000} ${lower === 'g' ? 'kg' : 'L'}` : `${amount * 2} ${suffix}`;
    return [
      { label: unit, unit, price, originalPrice: originalPrice || null },
      { label: doubleUnit, unit: doubleUnit, price: Math.round(price * 1.88), originalPrice: originalPrice ? Math.round(originalPrice * 1.88) : null },
    ];
  }
  if (lower === 'l' && amount === 1) {
    return [
      { label: '500 ml', unit: '500 ml', price: Math.round(price * 0.55), originalPrice: originalPrice ? Math.round(originalPrice * 0.55) : null },
      { label: '1 L', unit: '1 L', price, originalPrice: originalPrice || null },
      { label: '2 × 1 L', unit: '2 × 1 L', price: Math.round(price * 1.9), originalPrice: originalPrice ? Math.round(originalPrice * 1.9) : null },
    ];
  }
  return [
    { label: unit, unit, price, originalPrice: originalPrice || null },
    { label: `2 × ${unit}`, unit: `2 × ${unit}`, price: Math.round(price * 1.9), originalPrice: originalPrice ? Math.round(originalPrice * 1.9) : null },
  ];
}

const storageByCategory = {
  fruits: { shelfLife: '4–6 days', storage: 'Cool dry place or crisper drawer', origin: 'Partner Indian orchards' },
  vegetables: { shelfLife: '3–5 days', storage: 'Refrigerated at 4°C', origin: 'Local sustainable farms' },
  'dairy-eggs': { shelfLife: '5–10 days', storage: 'Keep refrigerated at 2–4°C', origin: 'Certified dairy cooperatives' },
  bakery: { shelfLife: '2–4 days', storage: 'Airtight pack at room temperature', origin: 'FreshCart craft bakery' },
  meat: { shelfLife: '2–3 days chilled', storage: 'Keep chilled at 0–4°C', origin: 'Antibiotic-free farms' },
  seafood: { shelfLife: '1–2 days chilled', storage: 'Keep chilled on ice at 0–2°C', origin: 'Responsibly sourced coastal catch' },
  snacks: { shelfLife: '3–6 months', storage: 'Cool, dry pantry', origin: 'Small-batch pantry makers' },
  beverages: { shelfLife: '3–9 months', storage: 'Serve chilled; refrigerate after opening', origin: 'Crafted beverage partners' },
};

export const categories = rawCategories.map((cat, idx) => ({
  ...cat,
  slug: cat.id,
  status: 'active',
  displayOrder: idx + 1,
  productCount: (data[cat.id] || []).length,
}));

export const products = Object.entries(data)
  .flatMap(([category, entries]) =>
    entries.map(([name, brand, price, unit, rating, description, image, originalPrice, badge], index) => {
      const id = `${category}-${String(index + 1).padStart(2, '0')}`;
      const brandId = slugify(brand);
      const discount = originalPrice ? Math.round((1 - price / originalPrice) * 100) : 0;
      const stock = index === 8 && category === 'seafood' ? 6 : 24 + ((index * 7) % 45);
      const availability = stock <= 0 ? 'Out of stock' : stock <= 8 ? 'Low stock' : 'In stock';
      const reviewCount = 18 + ((index * 17) % 176);
      const variants = buildVariants(unit, price, originalPrice);
      const meta = storageByCategory[category] || {};

      return {
        id,
        slug: slugify(name),
        sku: `FC-${category.slice(0, 3).toUpperCase()}-${String(index + 1).padStart(3, '0')}`,
        name,
        brand,
        brandId,
        category,
        categoryId: category,
        price,
        originalPrice: originalPrice || null,
        discount,
        badge: badge || (discount > 0 ? `${discount}% off` : undefined),
        unit,
        variants,
        rating,
        reviews: reviewCount,
        reviewCount,
        description,
        image,
        images: [image],
        stock,
        availability,
        featured: index < 3,
        bestseller: index === 0 || index === 3 || index === 5,
        isNew: index === 4 || index === 7,
        trending: index === 1 || index === 6 || index === 9,
        specs: {
          brand,
          netWeight: unit,
          shelfLife: meta.shelfLife,
          storage: meta.storage,
          origin: meta.origin,
        },
        status: 'active',
        createdAt: new Date(Date.UTC(2026, 10, 28 - index)).toISOString(),
      };
    }),
  );

export const brands = Array.from(
  products.reduce((map, product) => {
    if (!map.has(product.brandId)) {
      map.set(product.brandId, {
        id: product.brandId,
        name: product.brand,
        slug: product.brandId,
        status: 'active',
        productCount: 0,
      });
    }
    map.get(product.brandId).productCount += 1;
    return map;
  }, new Map()).values(),
).sort((a, b) => a.name.localeCompare(b.name));

export const getProduct = (idOrSlug) =>
  products.find((product) => product.id === idOrSlug || product.slug === idOrSlug);

export const byCategory = (category) =>
  products.filter((product) => product.category === category);

export const formatINR = (value) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
