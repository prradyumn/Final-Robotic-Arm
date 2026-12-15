// Save a generated file. Inside a Claude artifact the page asks the viewer through the `downloads`
// capability; anywhere else (the offline HTML file) it falls back to a normal browser download.
let dl;
const inArtifact = () => typeof window.claude?.use === 'function';
export async function saveFile(filename, data) {
  if (inArtifact()) {
    if (dl === undefined) dl = await window.claude.use('downloads');
    if (dl) {
      try { await dl.save({ filename, data }); return 'saved'; } catch (e) { return e?.code || 'unavailable'; }
    }
  }
  const blob = data instanceof Blob ? data : new Blob([data]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'saved';
}
