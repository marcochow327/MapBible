import Papa from 'papaparse';

self.addEventListener('message', ({ data: { csv, trimHeaders } }) => {
  const parsed = Papa.parse(csv, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: trimHeaders ? header => header.trim() : undefined,
  });
  self.postMessage(parsed);
});
