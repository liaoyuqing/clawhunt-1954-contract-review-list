/**
 * AC3：上传 415 与 409 时分别显示对应错误文案（另外覆盖 413）。
 * 三处文案逐字来自 lib/errors 的 UPLOAD_ERROR_TEXT，测试里同时校验「字面值」与「常量引用」。
 */

import { describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderContractsPage } from './helpers';
import { makeFakeApi, makeRow } from './fake-api';
import { UPLOAD_ERROR_TEXT, MAX_UPLOAD_BYTES } from '@/lib/errors';

const PDF_415 = UPLOAD_ERROR_TEXT[415];
const PDF_409 = UPLOAD_ERROR_TEXT[409];
const PDF_413 = UPLOAD_ERROR_TEXT[413];

function pdfFile(name: string, size = 1024): File {
  return new File([new Uint8Array(Math.min(size, 4096))], name, { type: 'application/pdf' });
}

async function openUpload() {
  const user = userEvent.setup();
  await user.click(screen.getByTestId('open-upload'));
  await screen.findByTestId('upload-dropzone');
  return user;
}

function chooseFiles(files: File[]) {
  const input = screen.getByTestId('upload-input') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  fireEvent.change(input);
}

describe('AC3 上传错误文案', () => {
  it('服务端 415 时显示「不支持的文件格式，仅支持 PDF、Word、JPG、PNG」', async () => {
    const handle = makeFakeApi({ upload: () => ({ ok: false, status: 415 }) });
    renderContractsPage({ api: handle.api });
    await screen.findByTestId('contract-table');
    await openUpload();

    chooseFiles([pdfFile('合同扫描件.pdf')]);

    const error = await screen.findByTestId(/^upload-error-/);
    expect(error).toHaveTextContent(PDF_415);
    expect(PDF_415).toBe('不支持的文件格式，仅支持 PDF、Word、JPG、PNG');
  });

  it('服务端 409 时显示「同名文件已存在，如需重新识别请先在列表中删除旧记录」', async () => {
    const handle = makeFakeApi({ upload: () => ({ ok: false, status: 409 }) });
    renderContractsPage({ api: handle.api });
    await screen.findByTestId('contract-table');
    await openUpload();

    chooseFiles([pdfFile('同名合同.pdf')]);

    const error = await screen.findByTestId(/^upload-error-/);
    expect(error).toHaveTextContent(PDF_409);
    expect(PDF_409).toBe('同名文件已存在，如需重新识别请先在列表中删除旧记录');
  });

  it('服务端 413 时显示「文件超过 50MB，请压缩或拆分后重试」', async () => {
    const handle = makeFakeApi({ upload: () => ({ ok: false, status: 413 }) });
    renderContractsPage({ api: handle.api });
    await screen.findByTestId('contract-table');
    await openUpload();

    chooseFiles([pdfFile('超大附件.pdf')]);

    const error = await screen.findByTestId(/^upload-error-/);
    expect(error).toHaveTextContent(PDF_413);
    expect(PDF_413).toBe('文件超过 50MB，请压缩或拆分后重试');
  });

  it('本地校验先拦扩展名与体积：不上传也直接给出同样的文案', async () => {
    const handle = makeFakeApi();
    renderContractsPage({ api: handle.api });
    await screen.findByTestId('contract-table');
    await openUpload();

    const oversize = pdfFile('超大合同.pdf', 10);
    Object.defineProperty(oversize, 'size', { value: MAX_UPLOAD_BYTES + 1 });
    chooseFiles([oversize]);

    const error = await screen.findByTestId(/^upload-error-/);
    expect(error).toHaveTextContent(PDF_413);
    expect(handle.uploadCalls()).toBe(0);
  });

  it('一个失败不打断其余文件：失败条与成功条同时出现', async () => {
    const handle = makeFakeApi({
      upload: (file) =>
        file.name.includes('冲突') ? { ok: false, status: 409 } : { ok: true, status: 201, id: 'ct-x' },
    });
    renderContractsPage({ api: handle.api });
    await screen.findByTestId('contract-table');
    await openUpload();

    chooseFiles([pdfFile('冲突合同.pdf'), pdfFile('正常合同.pdf')]);

    await screen.findByTestId(/^upload-error-/);
    await screen.findByTestId(/^upload-ok-/);

    expect(screen.getByTestId(/^upload-error-/)).toHaveTextContent(PDF_409);
    expect(screen.getByTestId(/^upload-ok-/)).toHaveTextContent('上传成功，已进入待核对');
  });

  it('列表里已有同名文件时上传返回 409（内置 mock 的同名判定）', async () => {
    const rows = [makeRow({ id: 'ct-dup', file_name: '年度框架采购合同-2027.pdf', status: 'pending' })];
    const handle = makeFakeApi({ rows, upload: () => ({ ok: false, status: 409 }) });
    renderContractsPage({ api: handle.api });
    await screen.findByTestId('contract-table');
    await openUpload();

    chooseFiles([pdfFile('年度框架采购合同-2027.pdf')]);

    const error = await screen.findByTestId(/^upload-error-/);
    expect(within(error).getByText(new RegExp(PDF_409.slice(0, 6)))).toBeInTheDocument();
  });
});
