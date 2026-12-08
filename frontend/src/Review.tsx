import { useEffect, useRef, useState } from 'react';
import {
  base,
  date,
  imageUrl,
  message,
  request,
  type Page,
  type Submission,
} from './api';
type Draft = {
  value: string;
  revision: number;
  dirty: boolean;
  saving: boolean;
  issue: string;
  timer?: number;
};
const labels = {
  queued: 'Đang chờ',
  processing: 'Đang đọc',
  completed: 'Đã đọc',
  failed: 'Lỗi OCR',
};
export function Review({ id }: { id: string }) {
  const url = base + '/' + id;
  const [data, setData] = useState<Submission>(),
    [index, choose] = useState(0),
    [zoom, setZoom] = useState(100);
  const [issue, setIssue] = useState(''),
    [retrying, retryingPage] = useState(''),
    [, render] = useState(0);
  const drafts = useRef(new Map<string, Draft>()),
    seq = useRef(0);
  const change = () => render((v) => v + 1);
  async function load() {
    const n = ++seq.current;
    try {
      const next = await request<Submission>(url);
      if (n !== seq.current) return;
      for (const p of next.pages) {
        const d = drafts.current.get(p.id);
        if (d && !d.dirty && !d.saving && p.revision >= d.revision)
          drafts.current.delete(p.id);
      }
      setData(next);
      setIssue('');
    } catch (e) {
      if (n === seq.current) setIssue(message(e));
    }
  }
  useEffect(() => {
    void load();
    const es = new EventSource(url + '/events');
    es.addEventListener('changed', load);
    function before(e: BeforeUnloadEvent) {
      if ([...drafts.current.values()].some((d) => d.dirty || d.saving)) {
        e.preventDefault();
        e.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', before);
    return () => {
      es.close();
      window.removeEventListener('beforeunload', before);
    };
  }, [url]);
  async function save(page: string) {
    const d = drafts.current.get(page);
    if (!d || d.saving || !d.dirty) return;
    window.clearTimeout(d.timer);
    d.saving = true;
    d.issue = '';
    change();
    const value = d.value;
    try {
      const result = await request<{ revision: number }>(
        url + '/pages/' + page,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: value, revision: d.revision }),
        },
      );
      d.revision = result.revision;
      d.dirty = d.value !== value;
      setData(
        (prev) =>
          prev && {
            ...prev,
            pages: prev.pages.map((p) =>
              p.id === page
                ? { ...p, edited_text: value, revision: result.revision }
                : p,
            ),
          },
      );
    } catch (e) {
      d.issue = message(e);
    } finally {
      d.saving = false;
      change();
    }
    if (d.dirty && !d.issue) void save(page);
  }
  function edit(p: Page, value: string) {
    let d = drafts.current.get(p.id);
    if (!d) {
      d = {
        value,
        revision: p.revision,
        dirty: true,
        saving: false,
        issue: '',
      };
      drafts.current.set(p.id, d);
    }
    d.value = value;
    d.dirty = true;
    window.clearTimeout(d.timer);
    d.timer = window.setTimeout(() => void save(p.id), 450);
    change();
  }
  async function retry(p: Page) {
    retryingPage(p.id);
    try {
      await request(url + '/pages/' + p.id + '/retry', { method: 'POST' });
      await load();
    } catch (e) {
      setIssue(message(e));
    } finally {
      retryingPage('');
    }
  }
  const p = data?.pages[index],
    d = p && drafts.current.get(p.id);
  const value = (page: Page) =>
    drafts.current.get(page.id)?.value ??
    page.edited_text ??
    page.ocr_text ??
    '';
  const missing =
    data?.pages
      .filter((page) => !value(page).trim())
      .map((page) => page.page_number) ?? [];
  const pending = [...drafts.current.values()].some((v) => v.dirty || v.saving);
  function leave(e: React.MouseEvent) {
    if (pending) {
      e.preventDefault();
      setIssue('Hãy chờ lưu các chỉnh sửa hoặc thử lưu lại trước khi rời bài.');
    }
  }
  return (
    <main className="wrap review">
      <a href="#/" onClick={leave}>
        ← Bài làm
      </a>
      <div className="review-head">
        <div>
          <h1>Đối chiếu bài làm</h1>
          {data && (
            <p>
              {date(data.created_at)} · {data.pages.length} trang
            </p>
          )}
        </div>
        <div className="export">
          <button
            className="primary"
            disabled={!data || !!missing.length || pending}
            onClick={() => {
              window.location.href = url + '/export';
            }}
          >
            Tải văn bản cả bài ↓
          </button>
          {data && (
            <small>
              {missing.length
                ? 'Còn thiếu trang ' + missing.join(', ')
                : pending
                  ? 'Đang lưu chỉnh sửa'
                  : 'Văn bản UTF-8 (.txt)'}
            </small>
          )}
        </div>
      </div>
      {issue && (
        <p role="alert" className="error">
          {issue} <button onClick={load}>Tải lại</button>
        </p>
      )}
      {!data && !issue && <p>Đang mở bài…</p>}
      {data && p && (
        <>
          <nav className="tabs" aria-label="Các trang của bài">
            {data.pages.map((page, i) => (
              <button
                key={page.id}
                className={index === i ? 'active' : ''}
                aria-current={i === index ? 'page' : undefined}
                onClick={() => {
                  choose(i);
                  setZoom(100);
                }}
              >
                <strong>Trang {i + 1}</strong>
                <small>
                  {labels[page.status]}
                  {drafts.current.get(page.id)?.issue ? ' · Chưa lưu' : ''}
                </small>
              </button>
            ))}
          </nav>
          <div className="compare">
            <section className="original">
              <div className="pane-head">
                <h2>Ảnh gốc</h2>
                <label>
                  Thu phóng{' '}
                  <select
                    value={zoom}
                    onChange={(e) => setZoom(+e.target.value)}
                  >
                    {[100, 150, 200, 300].map((z) => (
                      <option key={z} value={z}>
                        {z}%
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="photo">
                <img
                  style={{ width: zoom + '%' }}
                  src={imageUrl(id, p.id)}
                  alt={'Bài viết tay, trang ' + p.page_number}
                />
              </div>
            </section>
            <section className="editor">
              <div className="pane-head">
                <h2>Văn bản nhận dạng</h2>
                <small role="status">
                  {d?.issue
                    ? 'Chưa lưu'
                    : d?.dirty || d?.saving
                      ? 'Đang lưu…'
                      : p.edited_text !== null
                        ? 'Đã lưu'
                        : ''}
                </small>
              </div>
              {p.status === 'failed' && (
                <div className="error">
                  {p.error_message} Bạn có thể nhập tay.{' '}
                  <button onClick={() => retry(p)} disabled={retrying === p.id}>
                    Thử lại trang này
                  </button>
                </div>
              )}
              <textarea
                aria-label={'Văn bản trang ' + p.page_number}
                spellCheck={false}
                disabled={
                  ['queued', 'processing'].includes(p.status) &&
                  p.edited_text === null &&
                  !d
                }
                placeholder={
                  p.status === 'queued'
                    ? 'Trang này đang chờ đến lượt.'
                    : p.status === 'processing'
                      ? 'Đang đọc ảnh bài làm…'
                      : 'Nhập nội dung theo ảnh gốc…'
                }
                value={value(p)}
                onChange={(e) => edit(p, e.target.value)}
                onBlur={() => void save(p.id)}
              />
              {d?.issue && (
                <div className="error" role="alert">
                  {d.issue}{' '}
                  <button onClick={() => save(p.id)}>Thử lưu lại</button>
                </div>
              )}
              <small className="foot">
                Sửa theo nét viết trong ảnh, kể cả khi học sinh giải sai.
              </small>
            </section>
          </div>
        </>
      )}
    </main>
  );
}
