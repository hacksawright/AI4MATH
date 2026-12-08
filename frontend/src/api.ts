export type Page = {
  id: string;
  page_number: number;
  filename: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  ocr_text: string | null;
  edited_text: string | null;
  revision: number;
  error_message: string | null;
};
export type Submission = { id: string; created_at: number; pages: Page[] };
export type Recent = {
  id: string;
  title: string;
  created_at: number;
  page_count: number;
  cover_id: string;
};
export const base = '/api/submissions';
export const imageUrl = (batch: string, page: string) =>
  base + '/' + batch + '/pages/' + page + '/image';
export const date = (s: number) =>
  new Date(s).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
export async function request<T>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(
      response.status === 413
        ? 'Ảnh quá lớn. Tối đa 20 MB mỗi ảnh và 160 MB mỗi lượt.'
        : body.message ||
          'Không kết nối được với máy chủ (' + response.status + ').',
    );
  }
  const text = await response.text();
  return text ? (JSON.parse(text) as T) : (undefined as T);
}
export const message = (err: unknown) =>
  err instanceof Error ? err.message : 'Có lỗi khi xử lý. Hãy thử lại.';
