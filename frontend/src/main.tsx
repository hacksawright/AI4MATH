import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Upload } from './Upload';
import { Review } from './Review';
import './styles.css';
function App() {
  const [hash, route] = useState(location.hash);
  useEffect(() => {
    const changed = () => route(location.hash);
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  const id = hash.match(/^#\/bai\/([a-f\d-]{36})$/i)?.[1];
  return (
    <>
      <header>
        <div className="bar">
          <a className="brand" href="#/">
            <b>∑</b>AI4Math
          </a>
          <span className="rule" />
          <span>Không gian giáo viên</span>
        </div>
      </header>
      {id ? <Review key={id} id={id} /> : <Upload />}
    </>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
