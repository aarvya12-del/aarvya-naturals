export interface Review {
  id: string;
  productSlug: string;
  userId: string;
  userName: string;
  rating: number; // 1-5
  comment: string;
  createdAt: number | null; // ms epoch, null while the server timestamp resolves
}

export interface RatingSummary {
  average: number;
  count: number;
}
