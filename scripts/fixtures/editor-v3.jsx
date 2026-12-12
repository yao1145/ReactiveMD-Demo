import React, { createRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ReactiveMarkdownEditor } from 'reactive-md-editor';
import 'reactive-md-editor/styles.css';

const control = createRef();
const root = createRoot(document.getElementById('root'));
function Editor() {
  const [source, setSource] = useState('# Analysis\n\n<slider bind="n" label="Value" initial="2">\n\nTotal {{ n }}');
  const [backend, setBackend] = useState('v3');
  const [key, setKey] = useState('a');
  window.fixture = {
    setBackend, switchDocument(key, value) { setKey(key); setSource(value); },
    get editor() { return control.current; },
    dispose() { root.unmount(); },
  };
  return <ReactiveMarkdownEditor documentKey={key} ref={control} id="standalone-editor"
    value={source} onChange={setSource} analysisBackend={backend} />;
}
root.render(<Editor />);
