import { useState, useEffect } from "react";
import { useI18n } from "../hooks/useI18n";

/**
 * RelativeDate - Displays dates in human-readable relative format
 *
 * Shows "2 hours ago", "Yesterday", "3 days ago", etc.
 * Falls back to absolute date for older dates.
 * Updates automatically every minute for recent dates.
 */

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

function formatRelative(date, t = (key, vars) => {
  // Fallback for non-React callers of the exported helper
  const fallback = {
    "messages.time.justNow": "just now",
    "messages.time.minutesAgo": "{n}m ago",
    "messages.time.hoursAgo": "{n}h ago",
    "messages.time.daysAgo": "{n}d ago",
    "messages.time.weeksAgo": "{n}w ago",
    "messages.time.monthsAgo": "{n}mo ago",
    "messages.time.yesterday": "Yesterday",
    "messages.time.inMoment": "in a moment",
    "messages.time.inMinutes": "in {n}m",
    "messages.time.inHours": "in {n}h",
    "messages.time.inDays": "in {n}d",
  };
  let text = fallback[key] || key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}) {
  const now = new Date();
  const then = new Date(date);

  // Validate date before formatting
  if (isNaN(then.getTime())) {
    return "";
  }

  const diff = now - then;

  // Future dates
  if (diff < 0) {
    const absDiff = Math.abs(diff);
    if (absDiff < MINUTE) return t("messages.time.inMoment");
    if (absDiff < HOUR) {
      const mins = Math.round(absDiff / MINUTE);
      return t("messages.time.inMinutes", { n: mins });
    }
    if (absDiff < DAY) {
      const hours = Math.round(absDiff / HOUR);
      return t("messages.time.inHours", { n: hours });
    }
    if (absDiff < WEEK) {
      const days = Math.round(absDiff / DAY);
      return t("messages.time.inDays", { n: days });
    }
    // For far future, show absolute date
    return then.toLocaleDateString();
  }

  // Past dates
  if (diff < MINUTE) return t("messages.time.justNow");
  if (diff < HOUR) {
    const mins = Math.round(diff / MINUTE);
    return t("messages.time.minutesAgo", { n: mins });
  }
  if (diff < DAY) {
    const hours = Math.round(diff / HOUR);
    return t("messages.time.hoursAgo", { n: hours });
  }
  if (diff < 2 * DAY) return t("messages.time.yesterday");
  if (diff < WEEK) {
    const days = Math.round(diff / DAY);
    return t("messages.time.daysAgo", { n: days });
  }
  if (diff < MONTH) {
    const weeks = Math.round(diff / WEEK);
    return t("messages.time.weeksAgo", { n: weeks });
  }
  if (diff < YEAR) {
    const months = Math.round(diff / MONTH);
    return t("messages.time.monthsAgo", { n: months });
  }

  // Over a year - show date
  return then.toLocaleDateString();
}

function formatAbsolute(date, options = {}) {
  const then = new Date(date);

  // Validate date before formatting
  if (isNaN(then.getTime())) {
    return "";
  }

  const { includeTime = true, short = false } = options;

  if (short) {
    return then.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  }

  if (includeTime) {
    return then.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }

  return then.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function RelativeDate({
  date,
  className = "",
  showAbsolute = false, // Always show absolute date instead of relative
  showTooltip = true, // Show absolute date on hover
  includeTime = true, // Include time in tooltip/absolute display
  updateInterval = 60000, // Update interval in ms (0 to disable)
}) {
  const { t } = useI18n();
  const [, setTick] = useState(0);

  // Auto-update for recent dates
  useEffect(() => {
    if (updateInterval <= 0 || showAbsolute) return;

    const timer = setInterval(() => {
      setTick((tick) => tick + 1);
    }, updateInterval);

    return () => clearInterval(timer);
  }, [updateInterval, showAbsolute]);

  if (!date) {
    return <span className={`text-gray-500 ${className}`}>—</span>;
  }

  const relativeText = formatRelative(date, t);
  const absoluteText = formatAbsolute(date, { includeTime });

  if (showAbsolute) {
    return <span className={className}>{absoluteText}</span>;
  }

  if (showTooltip) {
    return (
      <span className={`cursor-default ${className}`} title={absoluteText}>
        {relativeText}
      </span>
    );
  }

  return <span className={className}>{relativeText}</span>;
}

// Export helper functions for custom formatting
// eslint-disable-next-line react-refresh/only-export-components
export { formatRelative, formatAbsolute };
