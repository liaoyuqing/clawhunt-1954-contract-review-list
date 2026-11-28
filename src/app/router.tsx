import { createBrowserRouter, Navigate } from 'react-router-dom';
import ContractListPage from '@/pages/doc/contracts';
import ContractReviewPage from '@/pages/doc/contracts/[id]/review';
import WorkbenchPage from '@/pages/workbench';

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/doc/contracts" replace /> },
  { path: '/workbench', element: <WorkbenchPage /> },
  { path: '/doc/contracts', element: <ContractListPage /> },
  { path: '/doc/contracts/:id/review', element: <ContractReviewPage /> },
  { path: '*', element: <Navigate to="/doc/contracts" replace /> },
]);
