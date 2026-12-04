globalThis.setShowroomTabZoom = async (factor) => {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  if (tab?.id === undefined || !tab.url?.startsWith('http://127.0.0.1:')) {
    throw new Error('Zoom fixture requires the local preview tab')
  }
  await chrome.tabs.setZoom(tab.id, factor)
  return chrome.tabs.getZoom(tab.id)
}
