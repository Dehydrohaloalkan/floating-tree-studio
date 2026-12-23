// Only IDs issued for manual in-content banners go here.
// The autoplacement page ID is separate and belongs in index.html.
const blocks = {
  editor: '',
  download: '',
};

const editor = document.getElementById('editor');
function mount(name) {
  const blockId = blocks[name];
  const renderTo = 'podves-banner-' + name;
  if (!blockId || editor.hidden || document.getElementById(renderTo)) return;

  const slot = document.createElement('aside');
  slot.id = renderTo;
  slot.setAttribute('aria-label', 'Реклама');
  if (name === 'editor') editor.append(slot);
  else editor.querySelector('.intro').after(slot);

  // The download has already started. Neither flow waits for the network.
  (window.yaContextCb ||= []).push(() => {
    if (editor.hidden || !slot.isConnected) {
      slot.remove();
      return;
    }
    const remove = () => slot.remove();
    try {
      window.Ya.Context.AdvManager.render({
        blockId, renderTo,
        onError: remove,
        onRender: () => { slot.style.marginBlock = '32px'; },
      }, remove);
    } catch {
      remove();
    }
  });
}

if (blocks.editor) {
  const update = () => mount('editor');
  new MutationObserver(update).observe(editor, {attributes:true, attributeFilter:['hidden']});
  update();
}
if (blocks.download) editor.addEventListener('kit-downloaded', () => mount('download'));
