/** 工作台首页：本单只提供入口链接，便于从根路径进入合同核对列表。 */

import { Link } from 'react-router-dom';

export default function WorkbenchPage() {
  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1 className="page__title">工作台</h1>
          <p className="page__subtitle">会员空间平台 · 文档自动化</p>
        </div>
      </header>
      <ul className="entry-list">
        <li>
          <Link to="/doc/contracts">合同核对任务</Link>
        </li>
      </ul>
    </div>
  );
}
