const state = { rows: [], churnColumn: null, churned: 275, total: 600, charts: {} };
const $ = (id) => document.getElementById(id);
const churnCanvas = $('churnChart');
const categoryCanvas = $('categoryChart');

function makeDoughnut(churned, total) {
  if (state.charts.churn) state.charts.churn.destroy();
  const retained = Math.max(0, total - churned);
  state.charts.churn = new Chart(churnCanvas, {
    type: 'doughnut',
    data: { labels: ['Churned', 'Retained'], datasets: [{ data: [churned, retained], backgroundColor: ['#f07870', '#5275e8'], borderWidth: 0, hoverOffset: 5 }] },
    options: { responsive: true, maintainAspectRatio: false, cutout: '76%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${c.label}: ${c.raw}` } } } }
  });
}
function updateKpis(total, churned, missingLabel) {
  $('totalKpi').textContent = total.toLocaleString();
  $('churnKpi').textContent = churned.toLocaleString();
  $('rateKpi').textContent = total ? (churned / total * 100).toFixed(2) + '%' : '—';
  $('chartTotal').textContent = total.toLocaleString();
  $('churnLegend').textContent = churned.toLocaleString();
  $('retainedLegend').textContent = Math.max(0,total-churned).toLocaleString();
  if (missingLabel !== undefined) $('missingKpi').textContent = missingLabel;
  makeDoughnut(churned, total);
}
function norm(v) { return String(v ?? '').trim().toLowerCase().replace(/[\s_-]/g, ''); }
function isChurn(v) {
  const s = norm(v);
  return ['yes','true','1','churned','churn','left','exited'].includes(s);
}
function isRetained(v) {
  const s = norm(v);
  return ['no','false','0','retained','stayed','active'].includes(s);
}
function guessChurnColumn(fields) {
  return fields.find(f => ['churn','churnstatus','customerchurn','exited','left'].includes(norm(f))) ||
         fields.find(f => norm(f).includes('churn'));
}
function showError(msg) { $('errorMessage').textContent = msg; }
function fillCategoryOptions(fields) {
  const select = $('categorySelect');
  select.innerHTML = '<option value="">Choose column</option>';
  fields.filter(f => f !== state.churnColumn).forEach(f => {
    const o = document.createElement('option'); o.value = f; o.textContent = f; select.appendChild(o);
  });
  select.disabled = false;
  const preferred = fields.find(f => ['contract','internetservice','paymentmethod','tenuregroup'].includes(norm(f)) && f !== state.churnColumn);
  if (preferred) select.value = preferred;
  renderCategory();
}
function renderCategory() {
  const col = $('categorySelect').value;
  if (state.charts.category) state.charts.category.destroy();
  if (!col || !state.rows.length) {
    $('categoryEmpty').style.display = 'block';
    $('categoryCaption').textContent = 'Upload a CSV to explore a category';
    return;
  }
  const groups = {};
  state.rows.forEach(row => {
    const key = String(row[col] ?? '').trim() || '(blank)';
    if (!groups[key]) groups[key] = { total: 0, churn: 0 };
    groups[key].total++;
    if (isChurn(row[state.churnColumn])) groups[key].churn++;
  });
  const entries = Object.entries(groups).sort((a,b)=>b[1].total-a[1].total).slice(0,9);
  $('categoryEmpty').style.display = 'none';
  $('categoryCaption').textContent = `Churn rate by ${col}`;
  state.charts.category = new Chart(categoryCanvas, {
    type: 'bar',
    data: { labels: entries.map(e=>e[0]), datasets: [{ label: 'Churn rate', data: entries.map(e=>e[1].total ? +(e[1].churn/e[1].total*100).toFixed(1) : 0), backgroundColor: '#6b86ed', borderRadius: 5, maxBarThickness: 34 }] },
    options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${c.raw}% churn` } } }, scales: { x: { beginAtZero: true, max: 100, ticks: { callback: v=>v+'%', font:{size:9}, color:'#8792a5' }, grid:{color:'#edf0f5'} }, y: { ticks:{font:{size:9},color:'#68758d'}, grid:{display:false} } } }
  });
}
$('csvInput').addEventListener('change', (event) => {
  const file = event.target.files[0];
  if (!file) return;
  showError('');
  if (!window.Papa) { showError('CSV parser did not load. Check your internet connection and refresh.'); return; }
  Papa.parse(file, { header: true, skipEmptyLines: true, dynamicTyping: false,
    complete: (result) => {
      const rows = result.data.filter(r => Object.values(r).some(v => String(v ?? '').trim() !== ''));
      const fields = result.meta.fields || [];
      const churnCol = guessChurnColumn(fields);
      if (!rows.length || !fields.length) { showError('This CSV appears to be empty or unreadable.'); return; }
      if (!churnCol) { showError('Could not find a churn column. Rename your status column to “Churn” and upload again.'); return; }
      const recognized = rows.filter(r => isChurn(r[churnCol]) || isRetained(r[churnCol]));
      if (!recognized.length) { showError(`Found “${churnCol}”, but its values were not recognized. Use Yes/No, True/False, 1/0, Churned/Retained.`); return; }
      state.rows = rows; state.churnColumn = churnCol;
      const churned = rows.filter(r=>isChurn(r[churnCol])).length;
      updateKpis(rows.length, churned, 'CSV loaded');
      $('sourceTag').textContent = 'Uploaded CSV';
      $('dataNotice').querySelector('b').textContent = 'Your CSV is loaded';
      $('dataNotice').querySelector('p').textContent = `Metrics and category charts now use ${file.name}. Data is processed locally in your browser.`;
      $('uploadMeta').textContent = `${file.name} · ${rows.length.toLocaleString()} rows · churn column: ${churnCol}`;
      fillCategoryOptions(fields);
    },
    error: () => showError('Could not read this file. Please upload a valid CSV.')
  });
});
$('categorySelect').addEventListener('change', renderCategory);
$('resetBtn').addEventListener('click', () => {
  state.rows=[]; state.churnColumn=null; $('csvInput').value=''; $('sourceTag').textContent='README summary';
  $('dataNotice').querySelector('b').textContent='Project summary loaded';
  $('dataNotice').querySelector('p').textContent='Headline figures below come from the project README. Upload your customer CSV to explore category-level patterns and refresh the charts.';
  $('uploadMeta').innerHTML='Expected: one row per customer and a churn/status column (for example, <code>Churn</code>).';
  $('categorySelect').innerHTML='<option value="">Choose column</option>'; $('categorySelect').disabled=true;
  $('categoryEmpty').style.display='block'; $('categoryCaption').textContent='Upload a CSV to explore a category'; showError('');
  updateKpis(600,275,67);
  if (state.charts.category) { state.charts.category.destroy(); state.charts.category=null; }
});
updateKpis(600,275,67);
