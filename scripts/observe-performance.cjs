module.exports = function observePerformance() {
  window.metrics = { shifts: 0, blocking: 0, longest: 0 };
  for (const type of ['largest-contentful-paint', 'layout-shift', 'longtask']) {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) {
        const m = window.metrics;
        if (type === 'largest-contentful-paint') {
          m.lcp = e.startTime;
          m.element = e.element?.tagName + '.' + e.element?.className;
        } else if (type === 'layout-shift') {
          if (!e.hadRecentInput) m.shifts += e.value;
        } else {
          m.blocking += Math.max(0, e.duration - 50);
          m.longest = Math.max(m.longest, e.duration);
        }
      }
    }).observe({ type, buffered: true });
  }
};
