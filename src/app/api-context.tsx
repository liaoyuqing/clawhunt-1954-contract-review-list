/**
 * 依赖注入点：页面只依赖 ContractsApi 接口。
 * 运行态用内置 mock（不接后端、不需要密钥）；接后端时换成 createHttpApi()。
 */

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { createMockApi } from '@/mocks/api';
import type { ContractsApi } from '@/lib/types';

const ApiContext = createContext<ContractsApi | null>(null);

export interface ContractsApiProviderProps {
  children: ReactNode;
  /** 测试或接入真实后端时传入；不传则按 URL 参数创建内置 mock。 */
  api?: ContractsApi;
}

function apiFromLocation(): ContractsApi {
  const params = new URLSearchParams(window.location.search);
  const caps = params.get('caps');
  const capabilityCodes =
    caps === 'noassign'
      ? ['doc.contract.claim', 'doc.contract.retry']
      : caps === 'readonly'
        ? []
        : undefined;
  return createMockApi({
    capabilityCodes,
    uploadStepMs: 90,
    // 每轮只 +1%，60 轮上限内不会提前结束，便于观察「轮询用尽」的停止提示。
    jobStepPercent: 1,
  });
}

export function ContractsApiProvider({ children, api }: ContractsApiProviderProps) {
  const value = useMemo(() => api ?? apiFromLocation(), [api]);
  return <ApiContext.Provider value={value}>{children}</ApiContext.Provider>;
}

export function useContractsApi(): ContractsApi {
  const value = useContext(ApiContext);
  if (!value) throw new Error('ContractsApiProvider 缺失');
  return value;
}
