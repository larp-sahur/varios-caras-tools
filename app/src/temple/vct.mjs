// Vários Caras Tools: recebe do app a captura do jogo e a entrega ao planejador como um print colado.
// O app só manda a imagem; a leitura, a conferência e o que muda no templo continuam sendo do Temple Solver.
const $ = (s) => document.querySelector(s)
addEventListener('message', (event) => {
  if (event.source !== parent || parent === window || event.data?.vct !== 'shot') return
  const button = $('[data-act="capture"]')
  const modal = $('#modal')
  // nas etapas em que ele não aceita prints, ou com outra janela dele aberta, colar não faria nada: o app avisa
  const ok = !!button && !button.hidden && !$('#app').hidden && (!modal.open || !!modal.querySelector('.capture'))
  if (ok) {
    const data = new DataTransfer()
    data.items.add(new File([event.data.png], 'temple.png', { type: 'image/png' }))
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  }
  parent.postMessage({ vct: ok ? 'read' : 'busy' }, '*')
})
