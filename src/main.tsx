import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import 'tdesign-react/es/style/index.css';
import './styles/global.css';
import { ContractsApiProvider } from '@/app/api-context';
import { router } from '@/app/router';
import { pinClock } from '@/lib/clock';

// 截图与演示可通过查询参数固定时钟，保证 SLA 三档画面可复现。
const pinned = new URLSearchParams(window.location.search).get('now');
pinClock(pinned);

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ContractsApiProvider>
      <RouterProvider router={router} />
    </ContractsApiProvider>
  </React.StrictMode>,
);
