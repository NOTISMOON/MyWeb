// 放大时复用页面上的画布和控件，关闭后保留阅读位置与原来的观察角度。
export function initModelPreview(scene, frame, article) {
  const open = document.getElementById('expand-model')
  const stage = document.querySelector('.webgl-stage')
  const figure = frame.parentElement
  const dialog = document.createElement('dialog')
  dialog.className = 'model-preview'
  dialog.setAttribute('aria-label', article.title)
  dialog.innerHTML = `
    <div class="model-toolbar">
      <span class="doc-number"></span>
      <button type="button" class="model-close" aria-label="关闭模型" autofocus>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg>
      </button>
    </div>
    <section class="model-caption">
      <p></p>
      <div class="model-controls">
        <button class="model-play" type="button"></button>
        <input aria-label="模型演示进度" type="range" min="0" max="100" />
        <button class="model-reset" type="button">复位</button>
      </div>
    </section>`
  const caption = dialog.querySelector('.model-caption')
  const play = dialog.querySelector('.model-play')
  const slider = dialog.querySelector('input')
  const syncPlay = () => { play.textContent = scene.paused ? '播放' : '暂停' }
  dialog.querySelector('.doc-number').textContent = article.visual.label
  caption.querySelector('p').textContent = article.visual.caption
  document.body.append(dialog)
  open.hidden = false

  open.addEventListener('click', () => {
    dialog.prepend(stage)
    caption.before(frame)
    document.body.classList.add('modal-open')
    slider.value = Math.round(scene.progress * 100)
    dialog.showModal()
    scene.setExpanded(true)
    syncPlay()
  })
  slider.addEventListener('input', () => {
    scene.previewProgress = slider.valueAsNumber / 100
    scene.dirty = true
  })
  play.addEventListener('click', () => {
    scene.paused = !scene.paused
    syncPlay()
  })
  dialog.querySelector('.model-reset').addEventListener('click', () => {
    scene.controls.reset()
    slider.value = Math.round(scene.progress * 100)
    scene.previewProgress = scene.progress
    scene.dirty = true
  })
  dialog.querySelector('.model-close').addEventListener('click', () => dialog.close())
  dialog.addEventListener('close', () => {
    document.body.prepend(stage)
    figure.prepend(frame)
    document.body.classList.remove('modal-open')
    scene.setExpanded(false)
    open.focus({ preventScroll: true })
  })
}
