'use client';

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { StoreStatusDto } from '@/lib/types/domain';

interface StoreStatusContextValue {
  storeStatus: StoreStatusDto | null;
  setStoreStatus: (status: StoreStatusDto | null) => void;
}

const StoreStatusContext = createContext<StoreStatusContextValue>({
  storeStatus: null,
  setStoreStatus: () => {},
});

export function StoreStatusProvider({
  initialStoreStatus,
  children,
}: {
  initialStoreStatus: StoreStatusDto | null;
  children: ReactNode;
}) {
  const [storeStatus, setStoreStatus] = useState<StoreStatusDto | null>(
    initialStoreStatus,
  );

  const value = useMemo(
    () => ({ storeStatus, setStoreStatus }),
    [storeStatus],
  );

  return (
    <StoreStatusContext.Provider value={value}>
      {children}
    </StoreStatusContext.Provider>
  );
}

export function useStoreStatus() {
  return useContext(StoreStatusContext);
}
