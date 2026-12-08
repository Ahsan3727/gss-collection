export interface CollectionFilterState {
  stone: string;
  sort: string;
  price: string;
  inStock: boolean;
}

export function buildCollectionHref(
  handle: string,
  state: Partial<CollectionFilterState> & { page?: number }
): string {
  const params = new URLSearchParams();
  if (state.stone) params.set('stone', state.stone);
  if (state.sort && state.sort !== 'newest') params.set('sort', state.sort);
  if (state.price) params.set('price', state.price);
  if (state.inStock) params.set('inStock', '1');
  if (state.page && state.page > 1) params.set('page', String(state.page));
  const qs = params.toString();
  return qs ? `/collections/${handle}?${qs}` : `/collections/${handle}`;
}
