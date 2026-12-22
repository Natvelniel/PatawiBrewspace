import { BrewSpaceCustomerApp } from '@/components/brewspace/BrewSpaceCustomerApp';
import { getServerEnv } from '@/lib/config/env';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const env = getServerEnv();
  return <BrewSpaceCustomerApp turnstileEnabled={env.TURNSTILE_ENABLED} />;
}
