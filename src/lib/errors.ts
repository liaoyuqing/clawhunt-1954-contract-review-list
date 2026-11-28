/** 上传错误码与文案的唯一映射点（README 的「错误码文案映射」一节与之逐字一致）。 */

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const ALLOWED_EXTENSIONS: readonly string[] = ['pdf', 'docx', 'jpg', 'png'];

export const UPLOAD_ERROR_TEXT = {
  413: '文件超过 50MB，请压缩或拆分后重试',
  415: '不支持的文件格式，仅支持 PDF、Word、JPG、PNG',
  409: '同名文件已存在，如需重新识别请先在列表中删除旧记录',
} as const;

export function uploadErrorText(status: number): string {
  if (status === 413) return UPLOAD_ERROR_TEXT[413];
  if (status === 415) return UPLOAD_ERROR_TEXT[415];
  if (status === 409) return UPLOAD_ERROR_TEXT[409];
  return '上传失败（状态码 ' + status + '），请稍后重试';
}

export function fileExtension(name: string): string {
  const index = name.lastIndexOf('.');
  return index < 0 ? '' : name.slice(index + 1).toLowerCase();
}

/** 提交前本地校验：仅用于即时提示，服务端返回的 413 / 415 / 409 仍按映射兜底。 */
export function preflightFile(file: { name: string; size: number }): { status: number; text: string } | null {
  if (!ALLOWED_EXTENSIONS.includes(fileExtension(file.name))) {
    return { status: 415, text: UPLOAD_ERROR_TEXT[415] };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { status: 413, text: UPLOAD_ERROR_TEXT[413] };
  }
  return null;
}
