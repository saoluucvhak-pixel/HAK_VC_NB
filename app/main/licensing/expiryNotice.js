'use strict';

const DAY_MS = 86400000;
const MILESTONES = [30, 15, 7, 3, 1];
const calendar = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' });

function expiryNotice(license, now, previous) {
  if (!license?.ok || !license.config?.mstKey) return null;
  const remaining = license.expiresAt * 1000 - now;
  if (!Number.isFinite(remaining) || remaining <= 0) return null;
  const days = Math.ceil(remaining / DAY_MS);
  const milestone = MILESTONES.findLast((limit) => days <= limit);
  if (!milestone) return null;
  const day = calendar.format(now);
  if (previous?.day === day || (previous?.expiresAt === license.expiresAt && previous.milestone <= milestone)) return null;
  return { day, milestone, days, expiresAt: license.expiresAt };
}

module.exports = { expiryNotice };
