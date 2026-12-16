(() => {
  if (typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) return;

  const imageFile = /\.(?:avif|gif|jpe?g|png|webp)$/i;
  for (const image of document.querySelectorAll("main img")) {
    if (image.closest("a, button")) continue;
    const link = document.createElement("a");
    link.href = image.src;
    link.className = "image-preview";
    image.replaceWith(link);
    link.append(image);
  }

  const dialog = document.createElement("dialog");
  dialog.className = "media-dialog";
  dialog.setAttribute("aria-labelledby", "media-dialog-title");
  dialog.innerHTML = `
    <form method="dialog">
      <h2 id="media-dialog-title"></h2>
      <button autofocus>Закрыть</button>
    </form>
    <img alt="" hidden>
    <video controls playsinline preload="metadata" aria-labelledby="media-dialog-title" hidden></video>
    <p hidden role="status">Не удалось загрузить файл. <a>Открыть оригинал</a></p>
  `;
  document.body.append(dialog);

  const title = dialog.querySelector("h2");
  const image = dialog.querySelector("img");
  const video = dialog.querySelector("video");
  const message = dialog.querySelector("p");
  const directLink = message.querySelector("a");
  let trigger;

  for (const link of document.querySelectorAll("main a[href]")) {
    const viewingVideo = link.hasAttribute("data-case-video");
    if (!viewingVideo && !imageFile.test(new URL(link.href).pathname)) continue;
    link.setAttribute("aria-haspopup", "dialog");
    if (!viewingVideo && link.querySelector("img")) link.classList.add("image-preview");

    link.addEventListener("click", (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      trigger = link;

      const preview = link.querySelector("img");
      const caption = link.closest("figure")?.querySelector("figcaption:not(:has(button))")?.textContent.trim();
      title.textContent = viewingVideo ? link.dataset.caseVideo : (caption || preview?.alt || link.textContent.trim() || "Изображение");
      image.alt = preview?.alt || title.textContent;
      directLink.href = link.href;
      message.hidden = true;
      video.hidden = !viewingVideo;
      image.hidden = viewingVideo;
      dialog.showModal();
      (viewingVideo ? video : image).src = link.href;
    });
  }

  for (const media of [image, video]) {
    media.addEventListener("error", () => {
      if (dialog.open && !media.hidden) message.hidden = false;
    });
  }

  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });

  dialog.addEventListener("close", () => {
    image.removeAttribute("src");
    video.pause();
    video.removeAttribute("src");
    video.load();
    trigger?.focus();
  });
})();
