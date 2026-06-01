/** Category tree (L1 → L2 → L3) used for filtering, seeding, and classification. */

export const CATEGORY_TREE = {
  Footwear: {
    Sneakers: ['Running', 'Casual', 'Training'],
    'Formal Shoes': ['Oxford', 'Derby'],
    Sandals: ['Slides', 'Flip Flops'],
  },
  Electronics: {
    Mobiles: ['Smartphones', 'Feature Phones'],
    Audio: ['Earbuds', 'Headphones'],
    Wearables: ['Smartwatches', 'Fitness Bands'],
    Accessories: ['Chargers', 'Cables'],
  },
  Clothing: {
    Topwear: ['T-Shirts', 'Shirts', 'Jackets'],
    Bottomwear: ['Jeans', 'Trousers'],
  },
  Beauty: {
    Makeup: ['Lipstick', 'Foundation'],
    Skincare: ['Moisturiser', 'Serum'],
  },
} as const;

export type CategoryL1 = keyof typeof CATEGORY_TREE;

export const CATEGORY_L1: readonly CategoryL1[] = Object.keys(CATEGORY_TREE) as CategoryL1[];
