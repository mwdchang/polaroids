// Clipboard paste helper
export const onPasteProxy = (callbackFn) => {
  return (e) => {
    const items = e.clipboardData?.items;
    if (!items || items.length <= 0) return;

    const imageItem = Array.from(items).find((item) => item.type.startsWith('image/'));
    if (!imageItem) return;

    const file = imageItem.getAsFile();
    if (!file) return;
    loadImage(file, callbackFn);
  };
};


// File input helper
export const onFileProxy = (callbackfn) => {
  return (evt) => {
    const file = evt.target.files?.[0];
    if (!file) return;
    loadImage(file, callbackfn);
  };
};


function loadImage(file, callbackFn) {
  const reader = new FileReader();
  reader.onload = function(e) {
    const data = e.target.result;
    callbackFn(data);
  }
  reader.readAsDataURL(file);
}
