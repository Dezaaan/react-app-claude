/**
 * Operating-system notifications, for when the export finishes while the
 * user is in another tab. Optional: without permission (or support) the
 * in-app notification is all there is. An object so tests can replace it.
 */
export const systemNotification = {
  /** Asks once, from a click: browsers ignore requests made without one. */
  requestPermission: () => {
    if ("Notification" in window && Notification.permission === "default") {
      void Notification.requestPermission();
    }
  },

  /** Only while the page is hidden; otherwise the toast says it already. */
  show: (title: string, body: string) => {
    if (
      !("Notification" in window) ||
      Notification.permission !== "granted" ||
      document.visibilityState !== "hidden"
    ) {
      return;
    }

    const notification = new Notification(title, { body });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  },
};
