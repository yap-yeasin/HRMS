import { useEffect, useState } from 'react';
import { apiClient, type ApiEnvelope } from '../api/client';

export interface OptionItem {
  id: string;
  code: string;
  name: string;
}

/** Fetches a master-data list endpoint once and exposes it as {id, label} options. */
export function useOptions(endpoint: string, params?: Record<string, string>) {
  const [options, setOptions] = useState<OptionItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .get<ApiEnvelope<OptionItem[]>>(endpoint, { params: { page_size: 100, ...params } })
      .then((res) => {
        if (!cancelled) setOptions(res.data.data);
      })
      .catch(() => {
        if (!cancelled) setOptions([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, JSON.stringify(params)]);

  return { options, loading };
}
