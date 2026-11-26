export function openCsvPreview(csv: string): void {
  document.getElementById('csv-overlay')?.remove()
  const root = document.createElement('div')
  root.id = 'csv-overlay'
  root.innerHTML = `
    <div class="csv-card">
      <h2>Wave stats</h2>
      <p>kill_time_s is seconds from the wave start to the latest kill. Blank if nothing died.</p>
      <pre></pre>
      <div class="csv-actions">
        <button type="button" data-act="download">Download CSV</button>
        <button type="button" data-act="close">Close</button>
      </div>
    </div>
  `
  const pre = root.querySelector('pre')
  if (pre) pre.textContent = csv
  root.addEventListener('pointerdown', (event) => event.stopPropagation())
  root.querySelector('[data-act="close"]')?.addEventListener('click', () => root.remove())
  root.querySelector('[data-act="download"]')?.addEventListener('click', () => {
    const blob = new Blob([csv], { type: 'text/csv' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'tapkeep-wave-stats.csv'
    link.click()
    URL.revokeObjectURL(link.href)
  })
  document.body.appendChild(root)
}
