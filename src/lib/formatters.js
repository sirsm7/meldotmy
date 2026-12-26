export const EMAIL_DOMAIN = "@melaka.my";

const numberFormatter = new Intl.NumberFormat("ms-MY");
const timestampFormatter = new Intl.DateTimeFormat("ms-MY", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kuala_Lumpur"
});

export function formatNumber(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) {
    return "0";
  }
  return numberFormatter.format(num);
}

export function formatTimestamp(isoString, emptyFallback = "-") {
  if (!isoString) {
    return emptyFallback;
  }
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return String(isoString);
  }
  return timestampFormatter.format(parsed);
}

export function sanitizeNoKp(rawValue) {
  return String(rawValue || "").replace(/[^0-9]/g, "");
}

export function normalizeSchoolName(rawValue) {
  return String(rawValue || "").trim().replace(/\s+/g, " ");
}

export function normalizeSchoolArray(rawList) {
  if (!Array.isArray(rawList)) {
    return [];
  }
  const uniqueSet = new Set();
  for (let i = 0; i < rawList.length; i += 1) {
    const item = rawList[i];
    const name = typeof item === "string"
      ? item.trim()
      : item && typeof item.nama_sekolah === "string"
        ? item.nama_sekolah.trim()
        : "";
    if (name) {
      uniqueSet.add(name);
    }
  }
  return Array.from(uniqueSet).sort((a, b) => a.localeCompare(b, "ms"));
}

export function filterMatchingSchools(schools, rawQuery) {
  if (!Array.isArray(schools)) {
    return [];
  }
  const query = String(rawQuery || "").trim().toUpperCase();
  if (!query) {
    return schools.slice();
  }
  const tokens = query.split(/\s+/).filter(Boolean);
  const prefixMatches = [];
  const substringMatches = [];
  const tokenMatches = [];

  for (let i = 0; i < schools.length; i += 1) {
    const schoolName = schools[i];
    const upperSchool = String(schoolName || "").toUpperCase();
    if (upperSchool.startsWith(query)) {
      prefixMatches.push(schoolName);
    } else if (upperSchool.includes(query)) {
      substringMatches.push(schoolName);
    } else if (tokens.length > 1) {
      let allTokensFound = true;
      for (let t = 0; t < tokens.length; t += 1) {
        if (!upperSchool.includes(tokens[t])) {
          allTokensFound = false;
          break;
        }
      }
      if (allTokensFound) {
        tokenMatches.push(schoolName);
      }
    }
  }

  return prefixMatches.concat(substringMatches, tokenMatches);
}

export function buildFullEmail(record, emptyFallback = "") {
  if (record && typeof record.emel === "string" && record.emel.includes("@")) {
    return record.emel.trim().toLowerCase();
  }
  const uname = record && record.username ? String(record.username).trim().toLowerCase() : "";
  return uname ? uname + EMAIL_DOMAIN : emptyFallback;
}

export function buildDelimaEmail(record) {
  if (record && typeof record.emel_delima === "string" && record.emel_delima.includes("@")) {
    return record.emel_delima.trim().toLowerCase();
  }
  return "";
}

export function maskEmail(rawEmail) {
  const emailStr = String(rawEmail || "").trim().toLowerCase();
  if (!emailStr || !emailStr.includes("@")) {
    return "-";
  }
  const parts = emailStr.split("@");
  const localPart = parts[0] || "";
  const domainPart = parts[1] || "melaka.my";
  if (localPart.includes("*")) {
    return localPart + "@" + domainPart;
  }
  if (localPart.length <= 1) {
    return "*@" + domainPart;
  }
  return localPart.slice(0, 1) + "***@" + domainPart;
}

export function maskNoKp(rawValue) {
  const rawStr = String(rawValue || "").trim();
  if (!rawStr || rawStr === "-") {
    return "-";
  }
  if (rawStr.includes("*")) {
    return rawStr;
  }
  const digits = sanitizeNoKp(rawStr);
  if (digits.length >= 6) {
    return digits.slice(0, 6) + "******";
  }
  return "******";
}

export async function writeTextToClipboard(textValue) {
  const value = String(textValue || "");
  if (!value) {
    return false;
  }
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch (_) {}
  }
  let textarea = null;
  try {
    textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.setAttribute("aria-hidden", "true");
    textarea.className = "pointer-events-none fixed top-0 left-0 h-px w-px opacity-0";
    document.body.appendChild(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    if (typeof textarea.setSelectionRange === "function") {
      textarea.setSelectionRange(0, value.length);
    }
    return Boolean(document.execCommand("copy"));
  } catch (_) {
    return false;
  } finally {
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

export function escapeCsvCell(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  const str = String(value === null || value === undefined ? "" : value);
  const safeStr = /^[=+\-@\t\r]/.test(str) || /^\s+[=+\-@]/.test(str)
    ? "'" + str
    : str;
  if (
    safeStr.includes("\"") ||
    safeStr.includes(",") ||
    safeStr.includes("\n") ||
    safeStr.includes("\r")
  ) {
    return "\"" + safeStr.replace(/"/g, "\"\"") + "\"";
  }
  return safeStr;
}

export function triggerFileDownload(blob, filename) {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.className = "hidden";
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1500);
  }
}

export function triggerCsvDownload(csvText, filename) {
  const blob = new Blob(["\uFEFF" + csvText], { type: "text/csv;charset=utf-8;" });
  triggerFileDownload(blob, filename);
}