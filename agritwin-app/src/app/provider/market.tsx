import { MarketScreen } from '@/app/app/market';

/**
 * The market of a provider: every product on sale, including the products of
 * other providers, without a buy button or basket.
 */
export default function ProviderMarketScreen() {
  return <MarketScreen canBuy={false} />;
}
