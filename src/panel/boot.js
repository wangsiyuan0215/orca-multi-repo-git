// Runs last: event wiring and the first refresh, once every other panel script has loaded.
orca.plugin.on('scm.changed', () => void refresh(true))
orca.on('workspace.changed', () => void refresh(true))
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) wake()
  else schedulePoll()
})
window.addEventListener('focus', wake)
document.documentElement.addEventListener('mouseenter', wake)
window.addEventListener('blur', schedulePoll)
for (const type of ['click', 'contextmenu']) {
  document.addEventListener(type, (event) => {
    const pane = event.target.closest?.('.pane')
    if (pane) actionPane = pane.classList[1]
  }, true)
}
void refresh(true)
schedulePoll()
