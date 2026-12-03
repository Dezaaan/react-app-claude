/**
 * Hands a URL to the browser to download. The server sends the file as an
 * attachment, so the page stays where it is and the browser shows the
 * download's own progress. An object so tests can replace `start`.
 */
export const browserDownload = {
  start: (url: string) => {
    const link = document.createElement("a");
    link.href = url;
    link.rel = "noopener";
    document.body.append(link);
    link.click();
    link.remove();
  },
};
