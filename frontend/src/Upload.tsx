import { useEffect, useRef, useState } from 'react';
import { base, date, imageUrl, message, request, type Recent } from './api';
type Pick = { key: string; file: File; preview: string };
export function Upload() {
  const [items, setItems] = useState<Pick[]>([]),
    [recent, setRecent] = useState<Recent[]>([]);
  const [err, error] = useState(''),
    [recentError, setRecentError] = useState(''),
    [busy, setBusy] = useState(false);
  const [drag, dragging] = useState(false);
  const select = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>()),
    dragged = useRef<string | null>(null);
  function refresh() {
    setRecentError('');
    request<Recent[]>(base)
      .then(setRecent)
      .catch((e) => setRecentError(message(e)));
  }
  useEffect(() => {
    refresh();
    const active = urls.current;
    return () => active.forEach((u) => URL.revokeObjectURL(u));
  }, []);
  function add(files: FileList | null) {
    if (!files || busy) return;
    const list = Array.from(files),
      accepted: Pick[] = [];
    let issue = '';
    for (const file of list) {
      if (
        !/image\/(jpeg|png)/i.test(file.type) &&
        !/\.(jpg|jpeg|png)$/i.test(file.name)
      ) {
        issue = 'Chỉ nhận ảnh JPG hoặc PNG.';
        continue;
      }
      if (file.size > 20 * 1024 * 1024) {
        issue = 'Mỗi ảnh tối đa 20 MB.';
        continue;
      }
      const preview = URL.createObjectURL(file);
      urls.current.add(preview);
      accepted.push({ key: crypto.randomUUID?.() || preview, file, preview });
    }
    error(issue);
    setItems((prev) => [...prev, ...accepted]);
  }
  function move(key: string, index: number) {
    setItems((prev) => {
      if (index < 0 || index >= prev.length) return prev;
      const arr = [...prev],
        from = arr.findIndex((i) => i.key === key);
      if (from < 0) return prev;
      arr.splice(index, 0, arr.splice(from, 1)[0]);
      return arr;
    });
  }
  function remove(i: Pick) {
    setItems((prev) => prev.filter((x) => x.key !== i.key));
    URL.revokeObjectURL(i.preview);
    urls.current.delete(i.preview);
  }
  async function submit() {
    if (!items.length || busy) return;
    setBusy(true);
    error('');
    try {
      const body = new FormData();
      items.forEach((i) => body.append('images', i.file));
      const result = await request<{ id: string }>(base, {
        method: 'POST',
        body,
      });
      location.hash = '/bai/' + result.id;
    } catch (e) {
      error(message(e));
      setBusy(false);
    }
  }
  return (
    <main className="wrap">
      <div className="heading">
        <h1>Gửi bài làm</h1>
        <p>
          Gom các trang của một học sinh thành một bài, theo đúng thứ tự đọc.
        </p>
      </div>
      <div className="upload-layout">
        <section className="compose">
          <div
            className={'drop ' + (drag ? 'over' : '')}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                dragging(true);
              }
            }}
            onDragLeave={() => dragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              dragging(false);
              add(e.dataTransfer.files);
            }}
          >
            <div className="paper-art" aria-hidden="true">
              <i />
              <b>
                ƒ<span>2(x − 3) = 8</span>
              </b>
            </div>
            <h2>Thêm ảnh bài làm</h2>
            <p>Kéo ảnh vào đây hoặc chọn từ thiết bị.</p>
            <div className="actions">
              <button
                className="primary"
                disabled={busy}
                onClick={() => select.current?.click()}
              >
                ＋ Chọn ảnh
              </button>
              <button disabled={busy} onClick={() => camera.current?.click()}>
                Chụp thêm trang
              </button>
            </div>
            <small>JPG, PNG · Tối đa 20 MB mỗi ảnh</small>
            <input
              ref={select}
              hidden
              type="file"
              multiple
              accept="image/jpeg,image/png"
              onChange={(e) => {
                add(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={camera}
              hidden
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                add(e.target.files);
                e.target.value = '';
              }}
            />
          </div>
          <div className="section-head">
            <h2>Thứ tự trang</h2>
            <span>{items.length} trang</span>
          </div>
          {items.length === 0 ? (
            <p className="empty">Các ảnh bạn chọn sẽ xuất hiện tại đây.</p>
          ) : (
            <ol className="picks">
              {items.map((it, index) => (
                <li
                  key={it.key}
                  draggable={!busy}
                  onDragStart={() => (dragged.current = it.key)}
                  onDragEnd={() => (dragged.current = null)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragged.current && !busy) move(dragged.current, index);
                  }}
                >
                  <img src={it.preview} alt={'Trang ' + (index + 1)} />
                  <div className="file">
                    <strong>Trang {index + 1}</strong>
                    <small>{it.file.name}</small>
                  </div>
                  <button
                    disabled={busy || index === 0}
                    aria-label={'Đưa trang ' + (index + 1) + ' lên'}
                    onClick={() => move(it.key, index - 1)}
                  >
                    ↑
                  </button>
                  <button
                    disabled={busy || index === items.length - 1}
                    aria-label={'Đưa trang ' + (index + 1) + ' xuống'}
                    onClick={() => move(it.key, index + 1)}
                  >
                    ↓
                  </button>
                  <button
                    disabled={busy}
                    aria-label={'Bỏ trang ' + (index + 1)}
                    onClick={() => remove(it)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ol>
          )}
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <div className="submit">
            <button
              className="primary"
              disabled={!items.length || busy}
              onClick={submit}
            >
              {busy
                ? 'Đang gửi…'
                : 'Gửi bài' +
                  (items.length ? ' (' + items.length + ' trang)' : '')}
            </button>
          </div>
        </section>
        <aside className="recent">
          <h2>Bài gần đây</h2>
          {recentError ? (
            <div className="error">
              {recentError} <button onClick={refresh}>Tải lại</button>
            </div>
          ) : recent.length === 0 ? (
            <p>Những bài đã gửi sẽ được lưu ở đây để bạn mở lại và sửa tiếp.</p>
          ) : (
            <ul>
              {recent.map((item) => (
                <li key={item.id}>
                  <a href={'#/bai/' + item.id}>
                    <img src={imageUrl(item.id, item.cover_id)} alt="" />
                    <span>
                      <strong>{item.title}</strong>
                      <small>
                        {item.page_count} trang · {date(item.created_at)}
                      </small>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </main>
  );
}
