export const banners = [
  {
    id: 'hero-main',
    placement: 'hero',
    eyebrow: 'A thoughtfully fresh way to shop',
    title: 'Good food.',
    italicTitle: 'Good mood.',
    copy: 'Farm-fresh favourites, everyday essentials, and little moments of joy—delivered on your schedule.',
    ctaLabel: 'Shop fresh groceries',
    ctaTo: '/shop',
    promoCode: 'FRESH150',
    promoDiscountText: '₹150 off',
    promoSubtext: 'on your first order',
    active: true,
  },
  {
    id: 'weekly-promo',
    placement: 'promo_strip',
    eyebrow: 'Your weekly little win',
    title: 'Bring home a',
    italicTitle: 'better basket.',
    copy: 'Save more on the things you reach for most. New member prices, every Wednesday.',
    ctaLabel: 'See weekly offers',
    ctaTo: '/shop?sort=discount',
    badgeTop: 'up to',
    badgeValue: '30',
    badgeUnit: '%',
    badgeBottom: 'off',
    active: true,
  },
  {
    id: 'fresh-deals',
    placement: 'fresh_deals',
    eyebrow: 'A good deal is always in season',
    title: 'Fresh deals,',
    italicTitle: 'no fuss.',
    copy: 'Meet the bright, just-arrived groceries that make everyday cooking a little more exciting.',
    ctaLabel: 'Discover fresh finds',
    ctaTo: '/shop?sort=newest',
    active: true,
  },
];

export const coupons = [
  {
    code: 'FRESH150',
    type: 'flat',
    value: 150,
    minOrder: 499,
    description: '₹150 off on orders ₹499 and above',
    active: true,
  },
  {
    code: 'SAVE10',
    type: 'percent',
    value: 10,
    maxDiscount: 200,
    minOrder: 299,
    description: '10% off (up to ₹200) on orders ₹299+',
    active: true,
  },
];

export const seedReviews = {
  'fruits-01': [
    { id: 'rev-1', author: 'Ananya R.', rating: 5, date: '2026-11-18', comment: 'Super crisp and sweet, packed neatly with zero bruising.' },
    { id: 'rev-2', author: 'Karthik M.', rating: 5, date: '2026-11-10', comment: 'Fresh harvest quality. Great for morning snacking.' },
  ],
  'dairy-eggs-01': [
    { id: 'rev-3', author: 'Meera S.', rating: 5, date: '2026-11-20', comment: 'Delivered cold right on time and tastes very fresh.' },
  ],
  'seafood-01': [
    { id: 'rev-4', author: 'Rohan V.', rating: 5, date: '2026-11-15', comment: 'Cleanly trimmed fillet, packed chilled with zero odour.' },
  ],
  'bakery-01': [
    { id: 'rev-5', author: 'Divya N.', rating: 5, date: '2026-11-21', comment: 'Crisp crust and soft open crumb—toasts wonderfully.' },
  ],
};

