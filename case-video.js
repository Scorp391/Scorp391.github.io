(() => {
  const links = document.querySelectorAll("a[data-case-video]");
  if (!links.length || typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) return;

  const dialog = document.createElement("dialog");
  dialog.className = "case-video-dialog";
  dialog.setAttribute("aria-labelledby", "case-video-title");
  dialog.innerHTML = `
    <form method="dialog">
      <h2 id="case-video-title"></h2>
      <button autofocus>Закрыть</button>
    </form>
    <video controls playsinline preload="metadata" aria-labelledby="case-video-title"></video>
    <p hidden role="status">Не удалось загрузить видео. <a>Открыть файл отдельно</a></p>
  `;
  document.body.append(dialog);

  const title = dialog.querySelector("h2");
  const video = dialog.querySelector("video");
  const message = dialog.querySelector("p");
  const directLink = message.querySelector("a");
  let trigger;

  for (const link of links) {
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      trigger = link;
      title.textContent = link.dataset.caseVideo;
      directLink.href = link.href;
      message.hidden = true;
      dialog.showModal();
      video.src = link.href;
    });
  }

  video.addEventListener("error", () => {
    if (dialog.open) message.hidden = false;
  });

  dialog.addEventListener("close", () => {
    video.pause();
    video.removeAttribute("src");
    video.load();
    trigger?.focus();
  });
})();
