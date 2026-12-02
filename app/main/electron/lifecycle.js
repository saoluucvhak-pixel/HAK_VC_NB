'use strict';

function fromMainFrame(event, window) {
  if (!window || window.isDestroyed()) return false;
  const contents = window.webContents;
  return event.sender === contents && !!event.senderFrame && event.senderFrame === contents.mainFrame;
}

class TaskDrain {
  constructor() {
    this.active = new Set();
    this.draining = false;
  }

  track(action, run) {
    const task = Promise.resolve().then(run);
    const entry = { action, task };
    this.active.add(entry);
    const cleanup = () => this.active.delete(entry);
    task.then(cleanup, cleanup);
    return task;
  }

  async drain(timeoutMs = 30000) {
    this.draining = true;
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const actions = [...new Set([...this.active].map(({ action }) => action))];
        reject(new Error(`Đang chờ tác vụ hoàn tất: ${actions.join(', ')}`));
      }, timeoutMs);
    });
    try {
      while (this.active.size) {
        await Promise.race([Promise.allSettled([...this.active].map(({ task }) => task)), timeout]);
      }
    } catch (error) {
      this.draining = false;
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}

module.exports = { fromMainFrame, TaskDrain };
