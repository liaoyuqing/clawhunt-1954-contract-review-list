/** 核对详情承接路由：本单只做列表页，这里给「开始核对」一个可跳转的目标。 */

import { useParams } from 'react-router-dom';
import { Button } from 'tdesign-react';

export default function ContractReviewPage() {
  const { id } = useParams();
  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1 className="page__title">合同核对</h1>
          <p className="page__subtitle">合同编号：{id} · 核对工作区由 DOC-026 工单提供</p>
        </div>
        <Button variant="outline" onClick={() => window.history.back()}>
          返回列表
        </Button>
      </header>
      <div className="stub-panel">
        <p>核对画布、字段红框定位与逐字段确认由 DOC-026 实现，本页仅承接列表页的跳转。</p>
      </div>
    </div>
  );
}
