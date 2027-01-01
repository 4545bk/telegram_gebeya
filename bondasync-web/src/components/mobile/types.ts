export type CardProduct = {
  id: string;
  href: string;
  title: string;
  price: number | null;
  shop: string;
  image: string | null;
};

export type CardShop = {
  handle: string;
  href: string;
  available: number;
  priceRange?: string;
};
