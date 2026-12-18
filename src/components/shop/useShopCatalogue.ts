import { useEffect, useState } from 'react';
import { useAppSelector } from '../../hooks/redux';
import { selectAuthToken } from '../../redux/features/auth/authSlice';
import { fetchMySellerProfile, getHoppiSession } from '../../services/hoppiService';
import { getShopCatalogue, type ShopProduct } from '../../services/v2/shopChat';

/** Seller's own Hoppi catalogue (real), sample products only when mocks are on. */
export function useShopCatalogue(): { products: ShopProduct[]; loading: boolean } {
  const token = useAppSelector(selectAuthToken);
  const [state, setState] = useState<{ products: ShopProduct[]; loading: boolean }>({ products: [], loading: true });
  useEffect(() => {
    let live = true;
    (async () => {
      const s = token ? await getHoppiSession(token) : null;
      const seller = s ? await fetchMySellerProfile(s.hoppiToken) : null;
      const products = await getShopCatalogue(s?.hoppiToken ?? null, seller?._id ?? null, seller?.shopName ?? seller?.name ?? 'Your shop');
      if (live) setState({ products, loading: false });
    })();
    return () => { live = false; };
  }, [token]);
  return state;
}
