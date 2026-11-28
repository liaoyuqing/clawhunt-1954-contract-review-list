/** 测试工具：把列表页挂到 MemoryRouter 上，并注入测试用的接口替身。 */

import type { ReactElement } from 'react';
import { render, type RenderResult } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ContractsApiProvider } from '@/app/api-context';
import ContractListPage from '@/pages/doc/contracts';
import type { ContractsApi } from '@/lib/types';

export interface RenderOptions {
  api: ContractsApi;
  route?: string;
}

export function renderContractsPage({ api, route = '/doc/contracts' }: RenderOptions): RenderResult {
  return render(
    <ContractsApiProvider api={api}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path="/doc/contracts" element={<ContractListPage />} />
          <Route
            path="/doc/contracts/:id/review"
            element={<div data-testid="review-page">核对工作区</div>}
          />
        </Routes>
      </MemoryRouter>
    </ContractsApiProvider>,
  );
}

export function wrap(element: ReactElement): ReactElement {
  return element;
}
